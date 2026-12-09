import {GameAction} from 'lib/game/GameAction.js';
import {GameEvents} from 'lib/game/GameEvents.js';
import {GameHarness} from './harness.js';

/** Scripted games driven through the real server stages. */

export function startLobby(names = ['ann', 'bob', 'cat']) {
    const harness = new GameHarness();
    const clients = names.map(name => harness.connect(name));
    return {harness, clients};
}

export function startBidding(names) {
    const lobby = startLobby(names);
    for (const client of lobby.clients) client.stageAction('ready', true);
    return lobby; // the last ready starts the game
}

/** ann opens with 7S, everyone else passes, ann takes the kitty. Leaves the game in the Kitty stage. */
export function bidAndTakeKitty(lobby) {
    const {harness, clients} = lobby;
    const byPosition = [...clients].sort((a, b) => harness.playerOf(a.username).position - harness.playerOf(b.username).position);
    for (const client of clients) client.stageAction(GameAction.TAKE_HAND);
    const [bidder, ...others] = byPosition;
    bidder.stageAction(GameAction.PLACE_BID, '7S');
    for (const other of others) other.stageAction(GameAction.PLACE_BID, 'P');
    bidder.stageAction(GameAction.TAKE_KITTY);
    return {...lobby, byPosition, bidder};
}

/** The bidder swaps the 3 kitty cards for 3 of their own and finishes. Leaves the game in the Round stage. */
export function finishKitty(state) {
    const {bidder} = state;
    const kitty = bidder.stageMessages('kitty').at(-1);
    const hand = bidder.stageMessages('hand').at(-1);
    for (const card of kitty) bidder.stageAction('move_card', {card, from: 'kitty'});
    for (const card of hand.slice(0, kitty.length)) bidder.stageAction('move_card', {card, from: 'hand'});
    bidder.stageAction('done');
    return state;
}

/** Plays one full trick. Each player tries their cards in order until the server accepts one. */
export function playTrick(state) {
    const {harness, byPosition} = state;
    const round = harness.stage;
    const count = byPosition.length;
    for (let i = 0; i < count; i++) {
        const current = byPosition[round.currentPlayer.position];
        const before = round.currentTrick.length + round.pastTricks.length * count;
        for (const card of [...round.hands[round.currentPlayer.position]]) {
            current.stageAction(GameEvents.PLAY_CARD, {card: card.toString(), from: 'hand'});
            if (round.currentTrick.length + round.pastTricks.length * count > before) break;
        }
    }
}
