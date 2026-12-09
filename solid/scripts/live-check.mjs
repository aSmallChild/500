// Live check against a running lobby server (scripts/dev-server.mjs or the Cloudflare worker).
//   API=http://localhost:8787 node scripts/live-check.mjs
// "ann" uses the same stack as the browser: lib createLobby + createSession through src/state/session.js
// and the reducer feeding a Solid store. "bob" and "cat" are scripted bots on plain WebSockets
// feeding the same reducer into plain objects. Plays a game through to one finished trick.
import assert from 'node:assert/strict';
import {createRoot, flush} from 'solid-js';
import createLobby from 'lib/client/createLobby.js';
import createUser from 'lib/client/createUser.js';
import {GameAction} from 'lib/game/GameAction.js';
import {GameEvents} from 'lib/game/GameEvents.js';
import {connect} from '../src/state/session.js';
import {createGameStore, initialState} from '../src/state/gameStore.js';
import {applyMessage, reduce} from '../src/state/messages.js';

const API = process.env.API ?? 'http://localhost:8787';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(label, predicate, timeoutMs = 5000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        if (predicate()) return;
        await sleep(20);
    }
    throw new Error(`timed out waiting for: ${label}`);
}

// Same behaviour as the browser: answer every new game:stage with stage:mounted.
class Player {
    constructor(name) {
        this.name = name;
        this.mountedStage = null;
    }
    get stage() { return this.state.stage; }
    get position() { return this.state.players.find(player => player.userId === this.name)?.position; }
    stageAction(actionName, actionData = null) { this.send('stage:action', {actionName, actionData}); }
    gameAction(actionName, actionData = null) { this.send('game:action', {actionName, actionData}); }
    afterEvent(event, data) {
        if (event === 'game:stage' && this.mountedStage !== data) {
            this.mountedStage = data;
            this.send('stage:mounted', data);
        }
    }
}

class LibPlayer extends Player {
    async join(code, creds) {
        const [state, setState] = createRoot(() => createGameStore({userId: this.name, gameCode: code}));
        this.store = [state, setState];
        this.connection = connect({
            apiUrl: API, gameCode: code, userId: creds.userId, userPassword: creds.userPassword,
            onEvent: (event, data) => {
                applyMessage(setState, event, data);
                flush();
                this.afterEvent(event, data);
            },
        });
        await this.connection.ready;
    }
    get state() { return this.store[0]; }
    send(event, data) { assert.equal(this.connection.send(event, data), true); }
    close() { this.connection.close(); }
}

class BotPlayer extends Player {
    constructor(name) {
        super(name);
        this.state = initialState({userId: name});
    }
    join(code, creds) {
        return new Promise((resolve, reject) => {
            this.ws = new WebSocket(`${API.replace(/^http/, 'ws')}/lobby/${code}/${creds.userId}`);
            this.ws.addEventListener('open', () => this.ws.send(JSON.stringify(['session:password', creds.userPassword])));
            this.ws.addEventListener('close', event => reject(new Error(`closed ${event.code}`)));
            this.ws.addEventListener('message', message => {
                const [event, data] = JSON.parse(message.data);
                if (event === 'session:accepted') return resolve();
                reduce(this.state, event, data);
                this.afterEvent(event, data);
            });
        });
    }
    send(event, data) { this.ws.send(JSON.stringify([event, data])); }
    close() { this.ws.close(); }
}

const username = name => ({success: true, name});
const PASSWORD = 'password123';
const created = await createLobby(API, '500', '', 'ann', PASSWORD);
assert.equal(created.success, true, JSON.stringify(created));
const code = created.lobby.lobbyId;
console.log(`created game ${code} as`, created.user);

const ann = new LibPlayer('ann');
const bob = new BotPlayer('bob');
const cat = new BotPlayer('cat');
const bad = await createUser(API, 'ZZZZ', '', 'bob', PASSWORD);
assert.equal(bad.success, false, 'joining an unknown lobby must fail');
console.log('joining unknown lobby ->', bad.message);
for (const name of ['bob', 'cat']) {
    const joined = await createUser(API, code, '', name, PASSWORD);
    assert.equal(joined.success, true, JSON.stringify(joined));
    assert.deepEqual(joined.lobby, {lobbyId: code, type: '500'});
}

await ann.join(code, {userId: 'ann', userPassword: PASSWORD});
await bob.join(code, {userId: 'bob', userPassword: PASSWORD});
await cat.join(code, {userId: 'cat', userPassword: PASSWORD});
const players = [ann, bob, cat];

// Lobby
await until('lobby with 3 players', () => ann.stage === 'lobby' && ann.state.players.length === 3 && ann.state.config);
assert.deepEqual(ann.state.players.map(player => player.name), ['ann', 'bob', 'cat']);
assert.equal(ann.state.players[0].isAdmin, true);
assert.equal(ann.state.connection, 'open');
console.log('lobby store:', {stage: ann.state.stage, players: ann.state.players.map(p => p.name), config: ann.state.config, admin: ann.state.players.find(p => p.isAdmin).name});

ann.stageAction('config', {cardsPerHand: 10, kittySize: 3});
bob.stageAction('ready', true);
await until('ready_players', () => ann.state.readyPlayerIds.join() === 'bob');
ann.stageAction('ready', true);
cat.stageAction('ready', true); // everyone ready starts the game

// Bidding
await until('bidding stage', () => ann.stage === 'bidding' && ann.state.deckConfig && ann.state.currentBidderPosition !== null);
assert.equal(ann.state.bids.length, 3);
console.log('bidding store:', {stage: ann.state.stage, positions: ann.state.players.map(p => `${p.position}:${p.name}`), currentBidder: ann.state.currentBidderPosition, deckSuits: ann.state.deckConfig.suits.length});
for (const player of players) player.stageAction(GameAction.TAKE_HAND);
await until('hands', () => players.every(player => player.state.hand?.length === 10));
await until('seen hands', () => ann.state.seenHandPositions.length === 3);

const at = position => players.find(player => player.position === position);
await until('first bidder to bid', () => ann.state.currentBidderPosition !== null);
const first = at(ann.state.currentBidderPosition);
first.stageAction(GameAction.PLACE_BID, '7S');
await until('bid applied', () => ann.state.highestBid);
assert.equal(ann.state.highestBid.getName(), '7 Spades');
assert.equal(ann.state.highestBidderPosition, first.position);
console.log('leading bid:', `${first.name} ${ann.state.highestBid.getName()} (${ann.state.highestBid.points})`);
for (let i = 0; i < 2; i++) {
    await until('turn', () => at(ann.state.currentBidderPosition) !== first);
    at(ann.state.currentBidderPosition).stageAction(GameAction.PLACE_BID, 'P');
    await until('pass recorded', () => ann.state.bids.flat().length === 2 + i);
}
await until('back to bidder', () => ann.state.currentBidderPosition === first.position);
assert.deepEqual(ann.state.bids.flat().map(String), bob.state.bids.flat().map(String));
first.stageAction(GameAction.TAKE_KITTY);

// Kitty
await until('kitty stage', () => first.stage === 'kitty' && first.state.kitty?.length === 3 && first.state.hand?.length === 10);
assert.equal(first.state.winningBid.getName(), '7 Spades');
for (const card of [...first.state.kitty]) first.stageAction('move_card', {card: card.toString(), from: 'kitty'});
await until('11+ cards', () => first.state.hand.length === 13);
for (const card of first.state.hand.slice(0, 3)) first.stageAction('move_card', {card: card.toString(), from: 'hand'});
await until('back to 10 cards', () => first.state.hand.length === 10 && first.state.kitty.length === 3);
first.stageAction('done');

// Round: play one trick, trying cards until the server accepts one
await until('round stage', () => players.every(player => player.stage === 'round' && player.state.playerTurn !== null && player.state.hand?.length === 10));
console.log('round store:', {stage: ann.state.stage, turn: ann.state.playerTurn, bid: ann.state.winningBid.getName(), hand: ann.state.hand.map(String).join(' '), scores: ann.state.scores});
for (let played = 0; played < 3; played++) {
    const player = at(ann.state.playerTurn);
    const target = player.state.hand.length - 1;
    for (const card of [...player.state.hand]) {
        const before = JSON.stringify(ann.state.currentTrick.map(entry => String(entry.card)));
        player.stageAction(GameEvents.PLAY_CARD, {card: card.toString(), from: 'hand'});
        await sleep(150);
        if (player.state.hand.length === target) break;
    }
    assert.equal(player.state.hand.length, target, `${player.name} could not play a card`);
}
await until('trick complete', () => ann.state.pastTricks.length === 1);
const [trick] = ann.state.pastTricks;
assert.equal(trick.cardsPlayed.length, 3);
assert.equal(ann.state.playerTurn, trick.winnerPosition);
assert.deepEqual(trick.cardsPlayed.map(entry => String(entry.card)), bob.state.pastTricks[0].cardsPlayed.map(entry => String(entry.card)));
console.log('trick:', trick.cardsPlayed.map(entry => `${String(entry.card)} by ${ann.state.players[entry.position].name}`).join(', '), '-> winner position', trick.winnerPosition, 'with', String(trick.winningCard));
console.log('round scores:', ann.state.roundScores, 'player scores:', ann.state.scores);

for (const player of players) player.close();
await sleep(100);
console.log('LIVE CHECK OK');
process.exit(0);
