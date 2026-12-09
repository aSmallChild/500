import {createStore, markRaw} from 'solid-js';
import Card from 'lib/game/model/Card.js';
import Bid from 'lib/game/model/Bid.js';
import DeckConfig from 'lib/game/model/DeckConfig.js';

// Solid 2 stores wrap class instances too, not only plain objects, and a Proxy cannot read
// Card's #private fields. markRaw(Class) keeps every instance out of store wrapping.
markRaw(Card);
markRaw(Bid);
markRaw(DeckConfig);

/**
 * All server-derived state for one game connection. Card, Bid and DeckConfig values are class
 * instances from lib. They are immutable once deserialized and stored raw (see markRaw above).
 * Players are plain JSON. Everything refers to players by `position` or `id`, never by object,
 * because the players array is replaced on every `game:players` event.
 */

// Reset whenever `game:stage` changes. The server re-sends it after `stage:mounted`.
export const initialStageState = () => ({
    deckConfig: null,
    // lobby
    config: {cardsPerHand: 10, kittySize: 3},
    partners: {},
    readyPlayerIds: [],
    winner: null,
    // bidding
    bids: [],
    currentBidderPosition: null,
    highestBid: null,
    highestBidderPosition: -1,
    seenHandPositions: [],
    bidError: '',
    kittyError: '',
    // kitty and round
    hand: null,
    kitty: null,
    winningBid: null,
    winningBidderPosition: null,
    // round
    currentTrick: [],
    pastTricks: [],
    playerTurn: null,
    roundScores: null,
    // shared
    scores: null,
    error: '',
    reveal: null,
});

export const initialState = (overrides = {}) => ({
    connection: 'idle', // idle | open | closed
    closeCode: null,
    fatal: null, // {code, message, redirect: 'home' | 'join'} after close codes 4001 and 4004
    internalError: null,
    gameCode: null,
    userId: null,
    players: [],
    stage: null,
    // These survive stage changes. See snapshotRound in messages.js.
    roundSummary: null, // null | {id, round, gameOver, declarerPosition, bid, target, pegLimit, scores, roundScores, pastTricks}
    roundHistory: [], // [{round, deltas}] for this game, oldest first. Only rounds this client saw.
    summaryCount: 0,
    ...initialStageState(),
    ...overrides,
});

export function createGameStore(overrides) {
    return createStore(initialState(overrides));
}
