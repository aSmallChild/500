import {describe, expect, it} from 'vitest';
import {createRoot, flush} from 'solid-js';
import Card from 'lib/game/model/Card.js';
import Bid from 'lib/game/model/Bid.js';
import DeckConfig from 'lib/game/model/DeckConfig.js';
import {GameAction} from 'lib/game/GameAction.js';
import {GameEvents} from 'lib/game/GameEvents.js';
import {createGameStore, initialState} from './gameStore.js';
import {applyMessage, reduce} from './messages.js';
import {bidAndTakeKitty, finishKitty, playTrick, startBidding, startLobby} from '../test/flow.js';

/** Replays what the server sent a client through the reducer. */
function replay(log, userId, setup = {}) {
    const state = initialState({userId, gameCode: 'TEST', ...setup});
    for (const [event, data] of log) reduce(state, event, data);
    return state;
}

const names = cards => cards.map(card => card.toString());
const mine = (state, client) => state.players.find(player => player.userId === client.user.id);

describe('reducer: connection events', () => {
    it('tracks open and close', () => {
        const state = initialState();
        reduce(state, 'open');
        expect(state.connection).toBe('open');
        reduce(state, 'close', {code: 1006});
        expect(state.connection).toBe('closed');
        expect(state.fatal).toBe(null);
    });

    it('close 4004 is an invalid game that redirects to the menu', () => {
        const state = initialState();
        reduce(state, 'close', {code: 4004});
        expect(state.fatal).toEqual({code: 4004, message: 'Invalid game code.', redirect: 'home'});
    });

    it('close 4001 is a failed login that redirects to join', () => {
        const state = initialState();
        reduce(state, 'close', {code: 4001});
        expect(state.fatal).toEqual({code: 4001, message: 'Login failed.', redirect: 'join'});
    });

    it('ignores unknown events and game:action', () => {
        const state = initialState();
        const before = JSON.stringify(state);
        reduce(state, 'whatever', 1);
        reduce(state, 'game:action', {actionName: 'x', actionData: 1});
        reduce(state, 'stage:action', {actionName: 'unknown', actionData: 1});
        expect(JSON.stringify(state)).toBe(before);
    });

    it('keeps stage state when the same stage is announced again, and resets it for a new stage', () => {
        const state = initialState();
        reduce(state, 'game:stage', 'lobby');
        reduce(state, 'stage:action', {actionName: 'ready_players', actionData: ['a']});
        reduce(state, 'game:stage', 'lobby');
        expect(state.readyPlayerIds).toEqual(['a']);
        reduce(state, 'game:stage', 'bidding');
        expect(state.readyPlayerIds).toEqual([]);
        expect(state.stage).toBe('bidding');
    });
});

describe('reducer: recorded lobby sequence', () => {
    it('shows players, config, ready players and admin', () => {
        const {clients} = startLobby();
        const [ann, bob] = clients;
        clients[0].stageAction('ready', true);
        bob.stageAction('partner', 'ann');
        const state = replay(bob.log, 'bob');
        expect(state.stage).toBe('lobby');
        expect(state.players.map(player => player.name)).toEqual(['ann', 'bob', 'cat']);
        expect(state.players[0].isAdmin).toBe(true);
        expect(state.config).toMatchObject({cardsPerHand: 10, kittySize: 3});
        expect(state.readyPlayerIds).toEqual(['ann']);
        expect(state.partners).toEqual({bob: 'ann'});
        expect(ann.log.length).toBeGreaterThan(0);
    });

    it('applies admin config changes', () => {
        const {clients: [ann, bob]} = startLobby();
        ann.stageAction('config', {cardsPerHand: 8, kittySize: 2});
        const state = replay(bob.log, 'bob');
        expect(state.config).toMatchObject({cardsPerHand: 8, kittySize: 2});
    });
});

describe('reducer: recorded bidding sequence', () => {
    it('deserializes the deck config, bids and hands', () => {
        const lobby = startBidding();
        const {harness, clients} = lobby;
        for (const client of clients) client.stageAction(GameAction.TAKE_HAND);
        const [ann, bob, cat] = clients;
        const annPosition = harness.playerOf('ann').position;
        const first = clients.find(client => harness.playerOf(client.username).position === annPosition);
        first.stageAction(GameAction.PLACE_BID, '7S');

        const state = replay(ann.log, 'ann');
        expect(state.stage).toBe('bidding');
        expect(state.deckConfig).toBeInstanceOf(DeckConfig);
        expect(state.hand).toHaveLength(10);
        expect(state.hand.every(card => card instanceof Card)).toBe(true);
        expect(names(state.hand)).toEqual(names(harness.stage.hands[harness.playerOf('ann').position]));
        expect(state.bids.flat()).toHaveLength(1);
        expect(state.bids.flat()[0]).toBeInstanceOf(Bid);
        expect(state.bids.flat()[0].getName()).toBe('7 Spades');
        expect(state.highestBid.points).toBe(state.bids.flat()[0].points);
        expect(state.highestBidderPosition).toBe(harness.stage.highestBidder.position);
        expect(state.currentBidderPosition).toBe(harness.stage.currentBidderPosition);
        expect(state.seenHandPositions.length).toBeGreaterThan(0);
        // everyone saw the same public state
        const other = replay(bob.log, 'bob');
        expect(other.bids.flat().map(String)).toEqual(state.bids.flat().map(String));
        expect(other.hand).toHaveLength(10);
        expect(names(other.hand)).not.toEqual(names(state.hand));
        expect(cat.log.length).toBeGreaterThan(0);
    });

    it('reports bid errors and clears them on the next current_bidder', () => {
        const {harness, clients} = startBidding();
        const notTurn = clients.find(client => harness.playerOf(client.username).position !== harness.stage.currentBidderPosition);
        notTurn.stageAction(GameAction.PLACE_BID, '7S');
        const state = replay(notTurn.log, notTurn.username);
        expect(state.bidError).toBe('It is not your turn to bid.');
        reduce(state, 'stage:action', {actionName: 'current_bidder', actionData: 1});
        expect(state.bidError).toBe('');
        expect(state.currentBidderPosition).toBe(1);
    });

    it('rejects nothing when deck_config is missing, it only logs', () => {
        const store = initialState();
        const errors = [];
        const original = console.error;
        console.error = (...args) => errors.push(args);
        try {
            applyMessage(fn => fn(store), 'stage:action', {actionName: 'hand', actionData: ['S5']});
        } finally {
            console.error = original;
        }
        expect(store.hand).toBe(null);
        expect(errors).toHaveLength(1);
    });
});

describe('reducer: recorded kitty and round sequence', () => {
    it('kitty: winning bidder sees kitty and hand, others only their hand', () => {
        const lobby = bidAndTakeKitty(startBidding());
        const {bidder, byPosition} = lobby;
        const other = byPosition[1];
        expect(lobby.harness.stage.constructor.name).toBe('Kitty');

        const bidderState = replay(bidder.log, bidder.username);
        expect(bidderState.stage).toBe('kitty');
        expect(bidderState.winningBid.getName()).toBe('7 Spades');
        expect(bidderState.winningBidderPosition).toBe(mine(bidderState, bidder).position);
        expect(bidderState.kitty).toHaveLength(3);
        expect(bidderState.hand).toHaveLength(10);

        const otherState = replay(other.log, other.username);
        expect(otherState.kitty).toBe(null);
        expect(otherState.hand).toHaveLength(10);

        bidder.stageAction('move_card', {card: bidderState.kitty[0].toString(), from: 'kitty'});
        bidder.stageAction('done');
        expect(replay(bidder.log, bidder.username).error).toMatch(/must have 10/);
        expect(replay(bidder.log, bidder.username).stage).toBe('kitty');
    });

    it('kitty moves update the hand and kitty', () => {
        const lobby = bidAndTakeKitty(startBidding());
        const {bidder} = lobby;
        const kittyCard = bidder.stageMessages('kitty').at(-1)[0];
        bidder.stageAction('move_card', {card: kittyCard, from: 'kitty'});
        const state = replay(bidder.log, bidder.username);
        expect(state.kitty).toHaveLength(2);
        expect(state.hand).toHaveLength(11);
        expect(names(state.hand)).toContain(kittyCard);
    });

    it('round: tricks, turns, scores and reveals', () => {
        const lobby = finishKitty(bidAndTakeKitty(startBidding()));
        const {harness, byPosition, bidder} = lobby;
        expect(harness.stage.constructor.name).toBe('Round');

        let state = replay(bidder.log, bidder.username);
        expect(state.stage).toBe('round');
        expect(state.hand).toHaveLength(10);
        expect(state.kitty).toBe(null); // reset on stage change
        expect(state.playerTurn).toBe(harness.stage.currentPlayer.position);
        expect(state.currentTrick).toEqual([]);
        expect(state.pastTricks).toEqual([]);
        expect(state.scores).toEqual([0, 0, 0]);

        // out of turn play: server reveals the card to everyone and errors to the offender
        const offender = byPosition.find(client => harness.playerOf(client.username).position !== harness.stage.currentPlayer.position);
        offender.stageAction(GameEvents.PLAY_CARD, {card: harness.stage.hands[harness.playerOf(offender.username).position][0].toString(), from: 'hand'});
        const offenderState = replay(offender.log, offender.username);
        expect(offenderState.error).toBe('It is not your turn to play.');
        expect(offenderState.reveal.card).toBeInstanceOf(Card);
        expect(offenderState.reveal.message).toMatch(/wasn't their turn/);
        expect(offenderState.reveal.playerPosition).toBe(harness.playerOf(offender.username).position);
        const bystander = byPosition.find(client => client !== offender);
        expect(replay(bystander.log, bystander.username).reveal.message).toMatch(/wasn't their turn/);

        playTrick(lobby);
        state = replay(bidder.log, bidder.username);
        expect(state.pastTricks).toHaveLength(1);
        const [trick] = state.pastTricks;
        expect(trick.cardsPlayed).toHaveLength(3);
        expect(trick.cardsPlayed[0].card).toBeInstanceOf(Card);
        expect(trick.winningCard).toBeInstanceOf(Card);
        expect(trick.winnerPosition).toBe(harness.stage.pastTricks[0].winner.position);
        // the server never re-sends current_trick after the trick completes, so the last trick stays until the next card
        expect(names(state.currentTrick.map(entry => entry.card))).toEqual(names(trick.cardsPlayed.map(entry => entry.card)));
        expect(state.playerTurn).toBe(trick.winnerPosition);
        expect(state.hand).toHaveLength(9);
        expect(state.roundScores).toHaveLength(3);
        expect(names(state.hand)).toEqual(names(harness.stage.hands[mine(state, bidder).position]));
    });

    it('current_trick is keyed by card id and carries the position', () => {
        const lobby = finishKitty(bidAndTakeKitty(startBidding()));
        const {harness, bidder} = lobby;
        const position = harness.stage.currentPlayer.position;
        const card = harness.stage.hands[position][0];
        lobby.byPosition[position].stageAction(GameEvents.PLAY_CARD, {card: card.toString(), from: 'hand'});
        const state = replay(bidder.log, bidder.username);
        expect(state.currentTrick).toHaveLength(1);
        expect(state.currentTrick[0].card.id).toBe(card.toString());
        expect(state.currentTrick[0].position).toBe(position);
    });

    it('a fresh connection after a reconnect rebuilds the same state', () => {
        const lobby = finishKitty(bidAndTakeKitty(startBidding()));
        const {harness, bidder} = lobby;
        playTrick(lobby);
        const before = replay(bidder.log, bidder.username);
        bidder.disconnect();
        const again = harness.connect(bidder.username);
        const after = replay(again.log, bidder.username);
        for (const key of ['stage', 'playerTurn', 'scores', 'roundScores']) expect(after[key]).toEqual(before[key]);
        expect(names(after.hand)).toEqual(names(before.hand));
        expect(after.pastTricks.map(trick => trick.winnerPosition)).toEqual(before.pastTricks.map(trick => trick.winnerPosition));
    });
});

describe('reducer on a Solid 2 store', () => {
    // Stores must be written outside owned scopes, as socket callbacks are.
    const makeStore = userId => {
        let store;
        const dispose = createRoot(dispose => {
            store = createGameStore({userId});
            return dispose;
        });
        return {state: store[0], setState: store[1], dispose};
    };

    it('applies each message in one update, keeps class instances and sees earlier writes', () => {
        const lobby = startBidding();
        const {state, setState, dispose} = makeStore('ann');
        for (const [event, data] of lobby.clients[0].log) applyMessage(setState, event, data);
        flush();
        expect(state.stage).toBe('bidding');
        expect(state.deckConfig).toBeInstanceOf(DeckConfig);
        expect(state.players).toHaveLength(3);
        expect(state.players[0]).toMatchObject({name: 'ann', isAdmin: true});
        expect(state.bids).toHaveLength(3);
        dispose();
    });

    it('deck_config and hand in one tick: the hand is deserialized', () => {
        const lobby = bidAndTakeKitty(startBidding());
        const {state, setState, dispose} = makeStore(lobby.bidder.username);
        // no flush between messages
        for (const [event, data] of lobby.bidder.log) applyMessage(setState, event, data);
        flush();
        expect(state.hand[0]).toBeInstanceOf(Card);
        expect(state.hand[0].getName()).toBeTruthy();
        expect(state.winningBid).toBeInstanceOf(Bid);
        expect(state.hand.map(card => card.id)).toEqual(names(state.hand));
        dispose();
    });
});
