import Card from 'lib/game/model/Card.js';
import Bid from 'lib/game/model/Bid.js';
import DeckConfig from 'lib/game/model/DeckConfig.js';
import {GameAction} from 'lib/game/GameAction.js';
import {initialStageState} from './gameStore.js';

/**
 * Pure reducer from server events to store updates.
 *
 *   reduce(draft, event, data)        mutates `draft` (a Solid 2 store draft, or any plain object in tests)
 *   applyMessage(setState, event, data)   one store update per message
 *
 * `event` is whatever lib/client/createSession.js hands to listeners: 'open', 'close',
 * 'game:stage', 'game:players', 'game:action', 'stage:action' with {actionName, actionData}.
 * Cards, bids and the deck config are deserialized here, once, so components only see objects.
 * `deck_config` always arrives before cards, and the draft sees earlier writes, so order is kept.
 */

export const CLOSE_INVALID_GAME = 4004;
export const CLOSE_LOGIN_FAILED = 4001;

const parseCard = (draft, serialized) => Card.fromString(serialized, draft.deckConfig);
const parseCards = (draft, serialized) => serialized.map(card => parseCard(draft, card));
const parseBid = (draft, serialized) => Object.freeze(Bid.fromString(serialized, draft.deckConfig));
const parseTrickCards = (draft, cardsPlayed) => cardsPlayed.map(([card, position]) => ({card: parseCard(draft, card), position}));

// Solid warns (IMMUTABLE_UPDATE_IN_STORE) when a store container is replaced by a copy with the same
// leaves. Server snapshots are copies, so write only the leaves that changed when the shape matches.
function mergeInto(target, source) {
    for (const key of Object.keys(target)) if (!(key in source)) delete target[key];
    Object.assign(target, source);
}

function mergePlayers(draft, players) {
    const same = draft.players.length === players.length && draft.players.every((player, i) => player.id === players[i].id);
    if (!same) {
        draft.players = players;
        return;
    }
    players.forEach((player, i) => mergeInto(draft.players[i], player));
}

/**
 * The round's final data (past_tricks, player_scores, round_scores) arrives while the stage is still 'round',
 * and the stage change that follows wipes it. Copy what the summary needs into plain data first.
 * `nextStage` is 'lobby' when the round ended the game. Returns null if the round did not complete.
 */
export function snapshotRound(draft, nextStage) {
    const {deckConfig, winningBid, scores, roundScores, pastTricks} = draft;
    if (!deckConfig || !winningBid || !scores || !roundScores) return null;
    if (pastTricks.length === 0 || pastTricks.length < deckConfig.cardsPerHand) return null;
    return {
        id: 0,
        round: draft.roundHistory.length + 1,
        gameOver: nextStage === 'lobby',
        declarerPosition: draft.winningBidderPosition,
        bid: {name: winningBid.getName(), call: winningBid.call, points: winningBid.points, tricks: winningBid.tricks, special: winningBid.special},
        target: deckConfig.targetScore,
        pegLimit: Math.floor(deckConfig.targetScore * deckConfig.pegLimitFraction),
        scores: [...scores],
        roundScores: [...roundScores],
        pastTricks: pastTricks.map(({cardsPlayed, winnerPosition, winningCard}) => ({
            cardsPlayed: cardsPlayed.map(({card, position}) => ({card, position})),
            winnerPosition,
            winningCard,
        })),
    };
}

function resetStage(draft) {
    Object.assign(draft, initialStageState());
}

export function reduce(draft, event, data) {
    switch (event) {
        case 'open':
            draft.connection = 'open';
            draft.closeCode = null;
            return;
        case 'close': {
            const code = data?.code ?? null;
            draft.connection = 'closed';
            draft.closeCode = code;
            if (code === CLOSE_INVALID_GAME) {
                draft.fatal = {code, message: 'Invalid game code.', redirect: 'home'};
            } else if (code === CLOSE_LOGIN_FAILED) {
                draft.fatal = {code, message: 'Login failed.', redirect: 'join'};
            }
            return;
        }
        case 'game:stage': {
            // The server sends the same stage twice at round end. The second one must not reset anything.
            if (draft.stage === data) return;
            const previous = draft.stage;
            const summary = previous === 'round' ? snapshotRound(draft, data) : null;
            resetStage(draft);
            draft.stage = data;
            if (summary) {
                draft.summaryCount += 1;
                summary.id = draft.summaryCount;
                draft.roundSummary = summary;
                draft.roundHistory.push({round: summary.round, deltas: [...summary.roundScores]});
            } else if (data === 'round' || (previous === 'lobby' && data === 'bidding')) {
                draft.roundSummary = null;
                if (previous === 'lobby') draft.roundHistory = [];
            }
            return;
        }
        case 'game:players':
            mergePlayers(draft, data);
            return;
        case 'game:action':
            // The Vue stages ignored these. Only grant_admin and kick_player exist, and they are client to server.
            return;
        case 'stage:action':
            return reduceStageAction(draft, data.actionName, data.actionData);
        case 'internal_error':
            draft.internalError = data;
            return;
    }
}

export function reduceStageAction(draft, actionName, data) {
    switch (actionName) {
        case 'deck_config':
            draft.deckConfig = new DeckConfig(data);
            return;

        // Lobby
        case 'config':
            mergeInto(draft.config, data);
            return;
        case 'partners':
            mergeInto(draft.partners, data);
            return;
        case 'ready_players':
            draft.readyPlayerIds = [...data];
            return;
        case 'winner':
            draft.winner = data;
            return;

        // Scores, sent by Lobby, Bidding, Kitty and Round
        case 'player_scores':
            draft.scores = [...data];
            return;
        case 'round_scores':
            draft.roundScores = [...data];
            return;

        // Bidding
        case 'bids':
            draft.bids = data.map(bids => bids.map(bid => parseBid(draft, bid)));
            return;
        case 'current_bidder':
            draft.bidError = '';
            draft.currentBidderPosition = data;
            return;
        case 'highest_bid':
            draft.highestBidderPosition = data.position ?? -1;
            draft.highestBid = data.bid ? parseBid(draft, data.bid) : null;
            return;
        case 'bid_error':
            draft.bidError = data;
            return;
        case GameAction.PLACE_BID: {
            const {player, bid} = data;
            while (draft.bids.length <= player.position) draft.bids.push([]);
            draft.bids[player.position].push(parseBid(draft, bid));
            return;
        }
        case GameAction.TAKE_HAND:
            draft.hand = parseCards(draft, data);
            return;
        case GameAction.PLAYERS_TAKEN_HANDS:
            draft.seenHandPositions = [...data];
            return;
        case 'kitty_error':
            draft.kittyError = data;
            return;

        // Kitty and Round
        case 'hand':
            draft.hand = parseCards(draft, data);
            return;
        case 'kitty':
            draft.kitty = parseCards(draft, data);
            return;
        case 'winning_bid':
            draft.winningBid = parseBid(draft, data.bid);
            draft.winningBidderPosition = data.bidderPosition;
            return;

        // Round
        case 'past_tricks':
            draft.pastTricks = data.map(({cardsPlayed, winnerPosition, winningCard}) => ({
                cardsPlayed: parseTrickCards(draft, cardsPlayed),
                winnerPosition,
                winningCard: parseCard(draft, winningCard),
            }));
            return;
        case 'current_player_position':
            draft.playerTurn = data;
            return;
        case 'current_trick':
            draft.currentTrick = parseTrickCards(draft, data);
            return;
        case 'reveal_card':
            draft.reveal = {card: parseCard(draft, data.card), playerPosition: data.player?.position ?? null, message: data.message};
            return;
        case 'error':
            draft.error = data;
            return;
        default:
            // Kitty answers failed actions with `${actionName}_error`, for example move_card_error.
            if (actionName.endsWith('_error')) draft.error = data;
    }
}

/** Apply one message as one store update. A malformed message is logged and skipped, like the Vue stages did. */
export function applyMessage(setState, event, data) {
    setState(draft => {
        try {
            reduce(draft, event, data);
        } catch (err) {
            console.error('Failed to handle message', event, data, err);
        }
    });
}
