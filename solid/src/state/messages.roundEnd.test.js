import {describe, expect, it} from 'vitest';
import Card from 'lib/game/model/Card.js';
import {initialState} from './gameStore.js';
import {reduce} from './messages.js';
import {GameEvents} from 'lib/game/GameEvents.js';
import {bidAndTakeKitty, finishKitty, playTrick, startBidding} from '../test/flow.js';

const replay = (log, userId) => {
    const state = initialState({userId, gameCode: 'TEST'});
    for (const [event, data] of log) reduce(state, event, data);
    return state;
};

const stageAction = (actionName, actionData) => ['stage:action', {actionName, actionData}];

/** Like playTrick, but copes with the Round stage being replaced by the next stage after the last card. */
function playLastTrick({harness, byPosition}) {
    const round = harness.stage;
    for (let i = 0; i < byPosition.length; i++) {
        const current = byPosition[round.currentPlayer.position];
        for (const card of [...round.hands[round.currentPlayer.position]]) {
            const played = round.currentTrick.length;
            current.stageAction(GameEvents.PLAY_CARD, {card: card.toString(), from: 'hand'});
            if (harness.stage !== round || round.currentTrick.length > played) break;
        }
    }
}

function playWholeRound() {
    const lobby = finishKitty(bidAndTakeKitty(startBidding()));
    for (let i = 0; i < 9; i++) playTrick(lobby);
    playLastTrick(lobby);
    return lobby;
}

describe('reducer: round end summary', () => {
    it('keeps a snapshot of the round when the stage changes', () => {
        const lobby = playWholeRound();
        const {harness, bidder} = lobby;
        expect(harness.stage.constructor.name).toBe('Bidding');
        const state = replay(bidder.log, bidder.username);
        expect(state.stage).toBe('bidding');
        // stage state was reset, the snapshot was not
        expect(state.pastTricks).toEqual([]);
        expect(state.roundScores).toBe(null);
        const summary = state.roundSummary;
        expect(summary).toMatchObject({id: 1, round: 1, gameOver: false, target: 500, pegLimit: 450});
        expect(summary.pastTricks).toHaveLength(10);
        expect(summary.pastTricks[0].cardsPlayed[0].card).toBeInstanceOf(Card);
        expect(summary.declarerPosition).toBe(harness.playerOf(bidder.username).position);
        expect(summary.bid).toMatchObject({call: '7S', points: 140});
        expect(summary.roundScores).toHaveLength(3);
        expect(Math.abs(summary.roundScores[summary.declarerPosition])).toBe(140);
        expect(summary.scores).toEqual(state.scores); // Bidding re-sends the new totals on mount
        expect(state.roundHistory).toEqual([{round: 1, deltas: summary.roundScores}]);
    });

    it('a repeated game:stage does not create another summary', () => {
        const {bidder} = playWholeRound();
        const state = replay(bidder.log, bidder.username);
        reduce(state, 'game:stage', 'bidding');
        expect(state.summaryCount).toBe(1);
        expect(state.roundHistory).toHaveLength(1);
    });

    it('clears the summary when the next round starts but keeps the history', () => {
        const {bidder} = playWholeRound();
        const state = replay(bidder.log, bidder.username);
        reduce(state, 'game:stage', 'kitty');
        expect(state.roundSummary).not.toBe(null);
        reduce(state, 'game:stage', 'round');
        expect(state.roundSummary).toBe(null);
        expect(state.roundHistory).toHaveLength(1);
    });

    it('leaving a round that did not finish makes no summary', () => {
        const lobby = finishKitty(bidAndTakeKitty(startBidding()));
        playTrick(lobby);
        const state = replay(lobby.bidder.log, lobby.bidder.username);
        reduce(state, 'game:stage', 'lobby');
        expect(state.roundSummary).toBe(null);
        expect(state.roundHistory).toEqual([]);
    });

    it('flags game over when a finished round is followed by the lobby, and starts a new history with the next game', () => {
        const {bidder} = playWholeRound();
        const finished = replay(bidder.log, bidder.username);
        const tricks = finished.roundSummary.pastTricks.map(trick => ({
            cardsPlayed: trick.cardsPlayed.map(({card, position}) => [card.toString(), position]),
            winnerPosition: trick.winnerPosition,
            winningCard: trick.winningCard.toString(),
        }));
        const deckConfig = finished.deckConfig; // still set by Bidding's deck_config
        const state = initialState({gameCode: 'TEST'});
        reduce(state, 'game:stage', 'round');
        reduce(state, ...stageAction('deck_config', JSON.parse(JSON.stringify(deckConfig.config))));
        reduce(state, ...stageAction('winning_bid', {bid: '7S:140', bidderPosition: 0}));
        reduce(state, ...stageAction('past_tricks', tricks));
        reduce(state, ...stageAction('player_scores', [520, 0, 0]));
        reduce(state, ...stageAction('round_scores', [140, 0, 0]));
        reduce(state, 'game:stage', 'lobby');
        expect(state.roundSummary).toMatchObject({gameOver: true, scores: [520, 0, 0], roundScores: [140, 0, 0]});

        reduce(state, ...stageAction('winner', {id: 'x', name: 'ann', position: 0}));
        expect(state.winner.name).toBe('ann');
        reduce(state, 'game:stage', 'bidding');
        expect(state.roundSummary).toBe(null);
        expect(state.roundHistory).toEqual([]);
        expect(state.winner).toBe(null);
    });
});
