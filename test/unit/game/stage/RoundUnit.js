import assert from 'assert';
import {buildDeck, deal, cardsToString} from '../../../../lib/game/Deck.js';
import DeckConfig from '../../../../lib/game/model/DeckConfig.js';
import OrdinaryNormalDeck from '../../../../lib/game/model/OrdinaryNormalDeck.js';
import Round from '../../../../lib/game/stage/Round.js';
import {GameEvents, GameEventsMessage} from '../../../../lib/game/GameEvents.js';
import isFollowingSuit from '../../../../lib/game/rules/followSuit.js';
import {getPlayers, getStage} from '../../../util/stage.js';

const deckConfig = new DeckConfig(OrdinaryNormalDeck.config);

function getStartData(stage) {
    deckConfig.kittySize = 3;
    deckConfig.cardsPerHand = 10;
    deckConfig.totalHands = stage.players.length;
    const cards = buildDeck(deckConfig);
    const kitty = deal(cards, deckConfig.kittySize);
    const hands = stage.players.map(() => deal(cards, deckConfig.cardsPerHand));
    return JSON.parse(JSON.stringify({
        deckConfig,
        winningBidderPosition: 3,
        winningBid: '7S:140',
        kitty,
        hands,
        playerScores: stage.players.map(() => 0),
    }));
}

// records every message as [target, event, actionName, actionData]
function createRecorder(target, log) {
    return {
        emit(event, data) {
            log.push([target, event, data?.actionName, data?.actionData]);
        },
        onClose() {},
    };
}

function stageMessages(log, target) {
    return log.filter(([t, event]) => (!target || t === target) && event === 'stage:action');
}

function findCard(stage, position, serializedCard) {
    return stage.hands[position].find(card => card.toString() === serializedCard);
}

function playCard(stage, player, socket, card) {
    return stage.onStageAction(player, socket, GameEvents.PLAY_CARD, {card: card.toString(), from: 'hand'});
}

// first card in the current player's hand that follows suit
function firstLegalCard(stage) {
    const hand = stage.hands[stage.currentPlayer.position];
    return hand.find(card => isFollowingSuit(card, hand, stage.currentTrick, stage.pastTricks, stage.winningBid.trumps));
}

describe('Round Stage Unit', () => {
    let stage, players;

    beforeEach(() => {
        players = getPlayers(4);
        stage = getStage(players, Round);
    });

    describe(`start()`, () => {
        it(`should deserialize all the things`, () => {
            stage.start(getStartData(stage));
            assert.equal(stage.hands.length, 4);
            assert.equal(stage.currentPlayer, players[3]);
            assert.equal(stage.winningBid.trumps.symbol, 'S');
            assert.equal(stage.winningBid.tricks, 7);
            assert.equal(stage.hands.map(hand => cardsToString(hand, deckConfig)).join(':'), 'C7-5SAKQJ10-8:D6-4CAKQJ10-8:H5,4DAKQJ10-7:$HAKQJ10-6');
        });
    });

    describe('onPlayerConnect()', () => {
        it('sends player their hand', () => {
        });
        it('shows player what has been played so far', () => {
        });
    });

    describe('onStageAction()', () => {
        let log, offenderSocket;

        beforeEach(() => {
            log = [];
            stage.setServer(createRecorder('everyone', log));
            stage.start(getStartData(stage));
            offenderSocket = createRecorder('offender', log);
        });

        it('can play card', () => {
        });
        it('can identify winning card', () => {
        });
        it('winner leads next round', () => {
        });

        it('reveals cards played out of turn, errors to the offender only, and keeps the card and the turn', () => {
            const offender = players[0];
            assert.equal(stage.currentPlayer, players[3]);
            const card = findCard(stage, 0, 'C7');
            const handBefore = [...stage.hands[0]];

            playCard(stage, offender, offenderSocket, card);

            assert.deepEqual(stageMessages(log).map(([target, , actionName]) => [target, actionName]), [
                ['everyone', 'reveal_card'],
                ['offender', 'error'],
            ]);
            const [, , , reveal] = stageMessages(log, 'everyone')[0];
            assert.equal(reveal.card, card);
            assert.equal(reveal.player, offender);
            assert.match(reveal.message, /wasn't their turn/);
            assert.equal(stageMessages(log, 'offender')[0][3], GameEventsMessage.OUT_OF_TURN);

            assert.deepEqual(stage.hands[0], handBefore);
            assert.equal(stage.currentPlayer, players[3]);
            assert.equal(stage.currentTrick.length, 0);
        });

        it('reveals cards played without following suit, errors to the offender only, and keeps the card and the turn', () => {
            // player 3 leads the joker (a trump), player 0 holds spades (trumps) but tries a club
            playCard(stage, players[3], createRecorder('leader', log), findCard(stage, 3, '$'));
            assert.equal(stage.currentPlayer, players[0]);
            log.length = 0;

            const offender = players[0];
            const card = findCard(stage, 0, 'C7');
            const handBefore = [...stage.hands[0]];

            playCard(stage, offender, offenderSocket, card);

            assert.deepEqual(stageMessages(log).map(([target, , actionName]) => [target, actionName]), [
                ['everyone', 'reveal_card'],
                ['offender', 'error'],
            ]);
            const [, , , reveal] = stageMessages(log, 'everyone')[0];
            assert.equal(reveal.card, card);
            assert.equal(reveal.player, offender);
            assert.match(reveal.message, /didn't follow suit/);
            assert.equal(stageMessages(log, 'offender')[0][3], 'Must follow suit.');

            assert.deepEqual(stage.hands[0], handBefore);
            assert.equal(stage.currentPlayer, offender);
            assert.equal(stage.currentTrick.length, 1);

            // the same player can still make a legal play afterwards
            log.length = 0;
            playCard(stage, offender, offenderSocket, findCard(stage, 0, 'SA'));
            assert.equal(stage.currentTrick.length, 2);
            assert.equal(stage.currentPlayer, players[1]);
            assert(!stageMessages(log).some(([, , actionName]) => actionName === 'error' || actionName === 'reveal_card'));
        });
    });

    describe('onStageComplete()', () => {
        it('can complete stage', () => {
        });
        it('adds the scores correctly', () => {
        });

        it('emits the complete past tricks and final scores before completing', () => {
            const log = [];
            stage.setServer(createRecorder('everyone', log));
            stage.start(getStartData(stage));
            const config = stage.config;
            let completedWith = null;
            stage.onStageComplete(data => {
                log.push(['complete']);
                completedWith = data;
            });

            for (let i = 0; i < config.cardsPerHand * players.length; i++) {
                const player = stage.currentPlayer;
                playCard(stage, player, createRecorder('player', log), firstLegalCard(stage));
            }

            assert(completedWith, 'stage should have completed');
            const completeIndex = log.findIndex(([event]) => event === 'complete');
            assert.equal(completeIndex, log.length - 1, 'nothing is emitted after completing');

            const lastTrickIndex = log.map(([, , actionName]) => actionName).lastIndexOf('past_tricks');
            const tail = log.slice(lastTrickIndex).map(([target, , actionName]) => actionName ?? target);
            assert.deepEqual(tail, ['past_tricks', 'player_scores', 'round_scores', 'complete']);

            const [pastTricks, playerScores, roundScores] = log.slice(lastTrickIndex, lastTrickIndex + 3).map(([, , , data]) => data);
            assert.equal(pastTricks.length, config.cardsPerHand);
            for (const trick of pastTricks) {
                assert.equal(trick.cardsPlayed.length, players.length);
                for (const [card, position] of trick.cardsPlayed) {
                    assert.equal(typeof card.toString(), 'string');
                    assert(position >= 0 && position < players.length);
                }
                assert(trick.winnerPosition >= 0 && trick.winnerPosition < players.length);
                assert(trick.winningCard);
            }
            assert.deepEqual(roundScores, completedWith.roundScores);
            assert.deepEqual(playerScores, completedWith.playerScores);

            // past_tricks is emitted once per trick, including the last one
            assert.equal(stageMessages(log, 'everyone').filter(([, , actionName]) => actionName === 'past_tricks').length, config.cardsPerHand);
        });
    });
});
