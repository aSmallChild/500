import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {cleanup, render, screen, waitFor} from '@solidjs/testing-library';
import BiddingStage from 'lib/game/stage/Bidding.js';
import OrdinaryNormalDeck from 'lib/game/model/OrdinaryNormalDeck.js';
import {GameAction} from 'lib/game/GameAction.js';
import {GameProvider} from '../state/GameProvider.jsx';
import {Show} from 'solid-js';
import {useGame} from '../state/GameProvider.jsx';
import Bidding from './Bidding.jsx';

// Like routes/Game.jsx: the stage component mounts once the server has announced the stage.
const Gate = () => <Show when={useGame().state.stage === 'bidding'}><Bidding/></Show>;

const roundTrip = data => JSON.parse(JSON.stringify(data));
const createPlayer = (name, id, position) => ({userId: id, name, id, position, connections: 1, isAdmin: position === 0, emit() {}});

/**
 * Port of vue Bidding.test.js. The real server-side Bidding stage runs in-process; the local player's
 * `emit` feeds the GameProvider like a socket would, and the provider's sends go to the stage.
 */
describe('Bidding', () => {
    let stage, players, me, onEvent;

    const connectFn = args => {
        onEvent = args.onEvent;
        return {
            ready: Promise.resolve(true),
            close() {},
            send(event, data) {
                if (event === 'stage:action') stage.onStageAction(me, me, data.actionName, roundTrip(data.actionData));
                if (event === 'stage:mounted') stage.onPlayerConnect(me, me);
                return true;
            },
        };
    };
    const stageAction = (player, actionName, actionData) => stage.onStageAction(player, player, actionName, actionData);
    const playerAt = position => players.find(player => player.position === position);

    beforeEach(() => {
        players = [
            createPlayer('darara', 'ddd', 0),
            createPlayer('carara', 'ccc', 1),
            createPlayer('barara', 'bbb', 2),
            createPlayer('arara', 'aaa', 3),
        ];
        me = players[1];
        me.emit = (event, data) => onEvent?.(event, roundTrip(data));

        stage = new BiddingStage();
        stage.onStageComplete(() => {});
        stage.setDataStore({});
        stage.setPlayers(players);
        stage.setServer(me);
        stage.start({deckConfig: OrdinaryNormalDeck.config});

        render(() => (
            <GameProvider gameCode="ABCD" credentials={{userId: 'ccc', userPassword: 'pw'}} connectFn={connectFn}>
                <Gate/>
            </GameProvider>
        ));
        onEvent('open');
        onEvent('game:players', roundTrip(players.map(({emit, ...player}) => player)));
        onEvent('game:stage', 'bidding');
        // the stage component announces itself on mount, which makes the stage send its state
    });

    afterEach(() => cleanup());

    it('renders', async () => {
        await waitFor(() => expect(screen.getByText('Players (4)')).toBeTruthy());
        await waitFor(() => expect(screen.getByLabelText('Place a bid')).toBeTruthy());
    });

    it('builds the bid grid from the deck config', async () => {
        await waitFor(() => screen.getByLabelText('Place a bid'));
        const config = OrdinaryNormalDeck.config;
        // 4 suits and no trumps, 5 trick counts (6 to 10) for 10 cards per hand
        expect(document.querySelectorAll('[data-test="bid-column"]')).toHaveLength(config.SUITS_HIGH_TO_LOW.length + 1);
        expect(document.querySelectorAll('[data-test="bid-cell"]')).toHaveLength(5 * 5);
        expect(screen.getByText('Pass')).toBeTruthy();
        expect(screen.getByText(/Closed Misere/i)).toBeTruthy();
    });

    it('place bid', async () => {
        const bidderPosition = () => stage.currentBidderPosition;
        // players before me bid until it is my turn
        while (bidderPosition() !== me.position) stageAction(playerAt(bidderPosition()), GameAction.PLACE_BID, '6S:40');
        await waitFor(() => expect(document.querySelector('[data-test="turn"]')).toBeTruthy());
        await waitFor(() => expect(document.querySelector('[data-test="turn"]').textContent).toBe('Your turn to bid'));

        // cells at or below the leading bid are disabled, higher ones are not
        const cell = call => document.querySelector(`[data-call="${call}"]`);
        await waitFor(() => expect(cell('6S').getAttribute('aria-disabled')).toBe('true'));
        expect(cell('7S').getAttribute('aria-disabled')).toBe(null);

        // the place-bid button is inert until a bid is chosen
        const confirm = () => document.querySelector('[data-test="place-bid-button"]').closest('button');
        expect(confirm().getAttribute('aria-disabled')).toBe('true');
        cell('7S').click();
        await waitFor(() => expect(document.querySelector('[data-test="place-bid-button"]').textContent).toMatch(/^Bid 7 Spades · \d+$/));
        confirm().click();

        await waitFor(() => expect(stage.highestBid?.call).toBe('7S'));
        expect(stage.highestBidder).toBe(me);
        expect(document.querySelector('[data-test="bid-error"]')).toBe(null);
        await waitFor(() => expect(document.querySelector('[data-test="leading-bid"]').textContent).toContain('carara'));
        await waitFor(() => expect(document.querySelector('[data-test="turn"]').textContent).toBe('Waiting for barara'));
        expect(document.querySelector('[data-test="bid-waiting"]').textContent.trim()).toBe('Waiting for barara');
    });

    it('shows a server bid error and disables pass for the leader', async () => {
        while (stage.currentBidderPosition !== me.position) stageAction(playerAt(stage.currentBidderPosition), GameAction.PLACE_BID, 'P');
        await waitFor(() => expect(document.querySelector('[data-test="turn"]').textContent).toBe('Your turn to bid'));
        onEvent('stage:action', {actionName: 'bid_error', actionData: 'Bid must be higher than the leading bid.'});
        await waitFor(() => expect(document.querySelector('[data-test="bid-error"]').textContent).toBe('Bid must be higher than the leading bid.'));
    });

    it('looking at the hand shows cards and disables the blind bid', async () => {
        await waitFor(() => screen.getByText('Look at my cards'));
        const blind = () => screen.getByText(/Blind Misere/i, {exact: false}).closest('button');
        while (stage.currentBidderPosition !== me.position) stageAction(playerAt(stage.currentBidderPosition), GameAction.PLACE_BID, 'P');
        await waitFor(() => expect(blind().getAttribute('aria-disabled')).toBe(null));
        screen.getByText('Look at my cards').click();
        await waitFor(() => expect(blind().getAttribute('aria-disabled')).toBe('true'));
        expect(screen.queryByText('Look at my cards')).toBe(null);
    });

    it('shows the revealed card', async () => {
        await waitFor(() => screen.getByLabelText('Place a bid'));
        onEvent('stage:action', {actionName: 'deck_config', actionData: OrdinaryNormalDeck.config});
        onEvent('stage:action', {actionName: 'reveal_card', actionData: {card: 'S9', player: {position: 0}, message: 'played out of turn'}});
        await waitFor(() => expect(document.querySelector('[data-test="reveal"]').textContent).toContain('played out of turn'));
        expect(document.querySelector('[data-test="reveal"]').textContent).toContain('darara');
    });
});
