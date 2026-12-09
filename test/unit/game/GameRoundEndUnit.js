import assert from 'assert';
import Game from '../../../lib/game/Game.js';
import Lobby from '../../../lib/game/stage/Lobby.js';
import Bidding from '../../../lib/game/stage/Bidding.js';
import Kitty from '../../../lib/game/stage/Kitty.js';
import Round from '../../../lib/game/stage/Round.js';
import User from '../../../lib/server/User.js';
import {buildDeck, deal} from '../../../lib/game/Deck.js';
import DeckConfig from '../../../lib/game/model/DeckConfig.js';
import OrdinaryNormalDeck from '../../../lib/game/model/OrdinaryNormalDeck.js';
import {GameEvents} from '../../../lib/game/GameEvents.js';
import isFollowingSuit from '../../../lib/game/rules/followSuit.js';

function createSession(log) {
    return {
        emit(event, data) {
            // serialize like a real socket would, so payloads are checked in their wire format
            log.push([event, JSON.parse(JSON.stringify(data ?? null))]);
        },
        onClose() {},
        onMessage() {},
    };
}

function getRoundStartData(playerCount) {
    const deckConfig = new DeckConfig(OrdinaryNormalDeck.config);
    deckConfig.kittySize = 3;
    deckConfig.cardsPerHand = 10;
    deckConfig.totalHands = playerCount;
    const cards = buildDeck(deckConfig);
    const kitty = deal(cards, deckConfig.kittySize);
    const hands = Array.from({length: playerCount}, () => deal(cards, deckConfig.cardsPerHand));
    return JSON.parse(JSON.stringify({
        deckConfig,
        winningBidderPosition: 3,
        winningBid: '7S:140',
        kitty,
        hands,
        playerScores: Array.from({length: playerCount}, () => 0),
    }));
}

const label = ([event, data]) => event === 'stage:action' ? data.actionName : `${event}${event === 'game:stage' ? ':' + data : ''}`;

describe('Game Round end Unit', () => {
    let game, players, sessions, observerLog;

    beforeEach(() => {
        game = new Game([Lobby, Bidding, Kitty, Round]);
        sessions = new Map();
        players = [];
        for (let i = 0; i < 4; i++) {
            const user = new User(`player${i}`, '');
            const player = game.createPlayerForUser(user);
            player.position = i;
            const session = createSession([]);
            user.add(session);
            game.users.add(session);
            sessions.set(player, session);
            players.push(player);
        }
        observerLog = [];
        game.observers.add(createSession(observerLog));

        // jump straight into a Round of a game in progress
        game.dataStore.Lobby = {gameInProgress: true};
        game.currentStageIndex = 2;
        game.nextStage(getRoundStartData(players.length));
        assert(game.currentStage instanceof Round);
        observerLog.length = 0;
    });

    function playWholeRound() {
        const cardsPerHand = game.currentStage.config.cardsPerHand;
        for (let i = 0; i < cardsPerHand * players.length; i++) {
            const stage = game.currentStage;
            const player = stage.currentPlayer;
            const hand = stage.hands[player.position];
            const card = hand.find(c => isFollowingSuit(c, hand, stage.currentTrick, stage.pastTricks, stage.winningBid.trumps));
            game.onPlayerMessage(player, sessions.get(player), 'stage:action', {
                actionName: GameEvents.PLAY_CARD,
                actionData: {card: card.toString(), from: 'hand'},
            });
        }
        // the scores the Round handed on to the next stage
        const {roundScores, playerScores} = game.currentStage.dataForNextStage;
        return {roundScores, playerScores};
    }

    it('emits the last trick and final scores before the stage changes', () => {
        const finalScores = playWholeRound();
        assert(game.currentStage instanceof Bidding);
        assert(!observerLog.some(([event]) => event === 'internal_error'));

        const labels = observerLog.map(label);
        const lastTricks = labels.lastIndexOf('past_tricks');
        const firstStageChange = labels.indexOf('game:stage:bidding');
        assert(lastTricks >= 0 && firstStageChange > lastTricks);
        assert.deepEqual(labels.slice(lastTricks - 1), [
            'current_trick',
            'past_tricks',
            'player_scores',
            'round_scores',
            'game:stage:bidding',
            'game:players',
            // Lobby completes from inside its own start(), so Game.nextStage() for the Lobby announces Bidding again
            'game:stage:bidding',
            'game:players',
        ]);

        const [pastTricks, playerScores, roundScores] = observerLog.slice(lastTricks, lastTricks + 3).map(([, data]) => data.actionData);
        assert.equal(pastTricks.length, 10);
        for (const trick of pastTricks) {
            assert.deepEqual(Object.keys(trick).sort(), ['cardsPlayed', 'winnerPosition', 'winningCard']);
            assert.equal(trick.cardsPlayed.length, 4);
            for (const [card, position] of trick.cardsPlayed) {
                assert.equal(typeof card, 'string');
                assert.equal(typeof position, 'number');
            }
            assert.equal(typeof trick.winningCard, 'string');
            assert.equal(typeof trick.winnerPosition, 'number');
        }
        assert.deepEqual(roundScores, finalScores.roundScores);
        assert.deepEqual(playerScores, finalScores.playerScores);

        // the last trick's cards are the last current_trick sent during the round
        const [, lastCurrentTrick] = observerLog[lastTricks - 1];
        assert.deepEqual(lastCurrentTrick.actionData, pastTricks[pastTricks.length - 1].cardsPlayed);

        // nothing from the Round stage arrives after the stage change
        assert(!labels.slice(firstStageChange).some(l => ['past_tricks', 'round_scores', 'current_trick'].includes(l)));
    });

    it('does not require a client mounting in the next stage to receive round messages', () => {
        const finalScores = playWholeRound();
        const lateLog = [];
        const lateObserver = createSession(lateLog);
        game.onObserverSession(lateObserver);
        game.onObserverMessage(lateObserver, 'stage:mounted');

        const labels = lateLog.map(label);
        assert(!labels.includes('past_tricks'));
        assert(!labels.includes('round_scores'));
        const scores = lateLog.find(([event, data]) => event === 'stage:action' && data.actionName === 'player_scores');
        assert.deepEqual(scores[1].actionData, finalScores.playerScores);
    });
});
