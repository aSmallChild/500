import {afterEach, describe, expect, it} from 'vitest';
import {cleanup, fireEvent, render, screen} from '@solidjs/testing-library';
import {flush} from 'solid-js';
import {GameEvents} from 'lib/game/GameEvents.js';
import isFollowingSuit from 'lib/game/rules/followSuit.js';
import {GameProvider} from '../state/GameProvider.jsx';
import {bidAndTakeKitty, finishKitty, startBidding} from '../test/flow.js';
import Kitty from './Kitty.jsx';
import Round from './Round.jsx';

const PLAY = GameEvents.PLAY_CARD;
afterEach(cleanup);

/**
 * Renders a stage for one user of a real in-process game (src/test/harness.js). Messages the server logs for that
 * user are replayed into the provider, and stage actions are forwarded to the server, so the stage sees exactly what
 * a browser would.
 */
function mountAs(lobby, username, Stage) {
    const client = lobby.harness.clients.get(username);
    const sent = [];
    let delivered = 0;
    let onEvent;
    const pump = () => {
        while (delivered < client.log.length) {
            const [event, data] = client.log[delivered++];
            if (event === 'session:accepted') continue;
            onEvent(event, data);
        }
        flush();
    };
    const connectFn = opts => {
        onEvent = opts.onEvent;
        queueMicrotask(() => {
            onEvent('open');
            pump();
        });
        return {
            ready: Promise.resolve(),
            close() {},
            send(event, data) {
                sent.push([event, data]);
                if (event === 'stage:action') {
                    client.stageAction(data.actionName, data.actionData);
                    pump();
                }
                return true;
            },
        };
    };
    const view = render(() => (
        <GameProvider gameCode="ABCD" credentials={{userId: username, userPassword: 'pw'}} connectFn={connectFn}>
            <Stage/>
        </GameProvider>
    ));
    return {view, client, sent, pump, actions: name => sent.filter(([event, data]) => event === 'stage:action' && data.actionName === name).map(([, data]) => data.actionData)};
}

const settle = async () => {
    await Promise.resolve();
    await new Promise(resolve => setTimeout(resolve, 0));
    flush();
};
const cardEls = () => [...document.querySelectorAll('[data-card-id]')];
const handCards = () => [...document.querySelectorAll('[aria-label^="Your hand"] [data-card-id]')].map(el => el.dataset.cardId);

function kittyGame() {
    return bidAndTakeKitty(startBidding(['ann', 'bob', 'cat']));
}

describe('Kitty', () => {
    it('lets the declarer take the kitty and discard back to cardsPerHand', async () => {
        const game = kittyGame();
        const ui = mountAs(game, game.bidder.username, Kitty);
        await settle();
        const done = () => screen.getByRole('button', {name: 'Done'});
        expect(handCards()).toHaveLength(10);
        expect(screen.getByLabelText(/^Kitty, 3 cards/)).toBeTruthy();
        expect(done().getAttribute('aria-disabled')).toBeNull(); // 10 = cardsPerHand: Done is allowed from the start
        fireEvent.click(screen.getByRole('button', {name: 'Take all'}));
        await settle();
        expect(ui.actions('move_card')).toHaveLength(3);
        expect(handCards()).toHaveLength(13);
        expect(screen.getByRole('status').textContent).toContain('Put back 3 cards');
        expect(done().getAttribute('aria-disabled')).toBe('true');
        expect(screen.queryByLabelText(/^Kitty, \d/)).toBeNull(); // the kitty is empty now

        // put three back: select + the "Put ... in the kitty" button
        for (let i = 0; i < 3; i++) {
            const id = handCards()[0];
            fireEvent.pointerDown(document.querySelector(`[aria-label^="Your hand"] [data-card-id="${id}"]`), {pointerType: 'mouse', button: 0});
            fireEvent.pointerUp(document.querySelector(`[aria-label^="Your hand"] [data-card-id="${id}"]`), {pointerType: 'mouse'});
            await settle();
            fireEvent.click(screen.getByRole('button', {name: /in the kitty$/}));
            await settle();
        }
        expect(handCards()).toHaveLength(10);
        expect(done().getAttribute('aria-disabled')).toBeNull();
        fireEvent.click(done());
        expect(ui.actions('done')).toHaveLength(1);
    });

    it('shows others a waiting state with a face-down kitty sized by the deck config', async () => {
        const game = kittyGame();
        const other = game.byPosition[1].username;
        mountAs(game, other, Kitty);
        await settle();
        expect(screen.getByRole('status').textContent).toContain('is choosing which cards to discard');
        expect(screen.getByLabelText('Kitty: 3 cards')).toBeTruthy();
        expect(screen.queryByRole('button', {name: 'Done'})).toBeNull();
        expect(handCards()).toHaveLength(10);
    });
});

function roundGame() {
    return finishKitty(kittyGame());
}

const hands = game => game.harness.stage.hands;

describe('Round', () => {
    it('shows contract, turn banner and hand with legal hints', async () => {
        const game = roundGame();
        const ui = mountAs(game, game.bidder.username, Round);
        await settle();
        expect(screen.getByTestId('contract').textContent).toContain('7 Spades');
        expect(screen.getByText(/Your turn/)).toBeTruthy();
        expect(handCards()).toHaveLength(10);
        expect(document.querySelectorAll('[data-legal]').length).toBeGreaterThan(0);
        expect(ui.actions(PLAY)).toEqual([]);
    });

    it('plays a legal card with select then the Play button', async () => {
        const game = roundGame();
        const ui = mountAs(game, game.bidder.username, Round);
        await settle();
        const first = document.querySelector('[aria-label^="Your hand"] [data-card-id]');
        fireEvent.pointerDown(first, {pointerType: 'mouse', button: 0});
        fireEvent.pointerUp(first, {pointerType: 'mouse'});
        await settle();
        fireEvent.click(screen.getByRole('button', {name: /^Play /}));
        await settle();
        expect(ui.actions(PLAY)).toEqual([{card: first.dataset.cardId, from: 'hand'}]);
        expect(handCards()).toHaveLength(9);
        expect(document.querySelector('[role="group"][aria-label="Current trick"] [role="img"]')).toBeTruthy();
    });

    it('asks to confirm an out-of-turn play, then shows the penalty to everyone and keeps the card', async () => {
        const game = roundGame();
        const offender = game.byPosition[1];
        const watcher = game.byPosition[2];
        const offenderUi = mountAs(game, offender.username, Round);
        await settle();
        expect(screen.getByText(/'s turn/)).toBeTruthy();
        const card = document.querySelector('[aria-label^="Your hand"] [data-card-id]');
        fireEvent.pointerDown(card, {pointerType: 'mouse', button: 0});
        fireEvent.pointerUp(card, {pointerType: 'mouse'});
        await settle();
        fireEvent.click(screen.getByRole('button', {name: /^Play /}));
        await settle();
        // not sent yet: the confirm step comes first
        expect(offenderUi.actions(PLAY)).toEqual([]);
        expect(screen.getByRole('dialog', {name: 'Break the rules?'})).toBeTruthy();
        fireEvent.click(screen.getByRole('button', {name: 'Cancel'}));
        await settle();
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(offenderUi.actions(PLAY)).toEqual([]);

        fireEvent.click(screen.getByRole('button', {name: /^Play /}));
        await settle();
        fireEvent.click(screen.getByRole('button', {name: 'Play anyway'}));
        await settle();
        expect(offenderUi.actions(PLAY)).toEqual([{card: card.dataset.cardId, from: 'hand'}]);
        // server revealed the card, it stays in the hand and the turn stays with the leader
        expect(handCards()).toHaveLength(10);
        expect(handCards()).toContain(card.dataset.cardId);
        expect(screen.getAllByRole('status').some(el => el.textContent.includes('Play another card'))).toBe(true);
        expect(screen.getByTestId('revealed')).toBeTruthy();
        expect(document.querySelectorAll('[data-revealed]').length).toBeGreaterThanOrEqual(2); // in the hand and beside the trick
        expect(hands(game)[offender.username ? game.harness.playerOf(offender.username).position : 0]).toHaveLength(10);

        // another player sees the revealed card and the message, but no "Play another card"
        cleanup();
        mountAs(game, watcher.username, Round);
        await settle();
        const revealed = screen.getByTestId('revealed');
        expect(revealed.textContent).toContain("wasn't their turn");
        expect(revealed.textContent).not.toContain('Play another card');
    });

    it('lets an illegal follow-suit play through after confirmation and clears the penalty when play moves on', async () => {
        const game = roundGame();
        const {harness, byPosition} = game;
        const round = harness.stage;
        // The leader opens with a card that makes the next player's hand contain a follow-suit trap:
        // a card of the led suit (must follow) and one of another suit (breaks the rules).
        const trump = round.winningBid.trumps;
        const leaderPos = round.currentPlayer.position;
        const leader = byPosition[leaderPos];
        const followerPos = (leaderPos + 1) % byPosition.length;
        const follower = byPosition[followerPos];
        const followerHand = round.hands[followerPos];
        const trap = card => {
            const simulated = [[card, round.currentPlayer]];
            return followerHand.find(c => !isFollowingSuit(c, followerHand, simulated, [], trump)) ?? null;
        };
        const lead = round.hands[leaderPos].find(card => trap(card));
        expect(lead, 'dealt hands allow a follow-suit trap').toBeTruthy();
        const rejected = trap(lead);
        leader.stageAction(PLAY, {card: lead.toString(), from: 'hand'});
        cleanup();
        const ui = mountAs(game, follower.username, Round);
        await settle();
        expect(screen.getByText(/Your turn/)).toBeTruthy();
        expect(screen.getByText(/Follow /)).toBeTruthy();
        const illegal = [...document.querySelectorAll('[aria-label^="Your hand"] [data-illegal]')];
        expect(illegal.length).toBeGreaterThan(0);
        const el = document.querySelector(`[aria-label^="Your hand"] [data-card-id="${rejected.id}"]`);
        fireEvent.pointerDown(el, {pointerType: 'mouse', button: 0});
        fireEvent.pointerUp(el, {pointerType: 'mouse'});
        await settle();
        fireEvent.click(screen.getByRole('button', {name: /^Play /}));
        await settle();
        expect(screen.getByRole('dialog').textContent).toContain('Must follow suit');
        fireEvent.click(screen.getByRole('button', {name: 'Play anyway'}));
        await settle();
        expect(ui.actions(PLAY)).toHaveLength(1);
        expect(screen.getByTestId('revealed').textContent).toContain("didn't follow suit");
        expect(handCards()).toContain(rejected.id);

        // the follower now plays a legal card: the penalty goes away
        const legalEl = document.querySelector('[aria-label^="Your hand"] [data-legal]');
        fireEvent.pointerDown(legalEl, {pointerType: 'mouse', button: 0});
        fireEvent.pointerUp(legalEl, {pointerType: 'mouse'});
        await settle();
        fireEvent.click(screen.getByRole('button', {name: /^Play /}));
        await settle();
        expect(screen.queryByTestId('revealed')).toBeNull();
        expect(handCards()).toHaveLength(9);
    });

    it('shows a finished trick with its winner, then hides it when the next card arrives, and keeps the last trick', async () => {
        const game = roundGame();
        const {harness, byPosition} = game;
        const round = harness.stage;
        const watcher = byPosition[0];
        const ui = mountAs(game, watcher.username, Round);
        await settle();
        for (let i = 0; i < 3; i++) {
            const current = byPosition[round.currentPlayer.position];
            for (const card of [...round.hands[round.currentPlayer.position]]) {
                const before = round.currentTrick.length + round.pastTricks.length * 3;
                current.stageAction(PLAY, {card: card.toString(), from: 'hand'});
                if (round.currentTrick.length + round.pastTricks.length * 3 > before) break;
            }
        }
        ui.pump();
        await settle();
        const trickCards = () => [...document.querySelectorAll('[role="group"][aria-label="Current trick"] [role="img"]')].filter(el => !el.closest('[data-testid="revealed"]'));
        expect(trickCards()).toHaveLength(3);
        expect(document.querySelectorAll('[data-winning]')).toHaveLength(1);
        fireEvent.click(screen.getByRole('button', {name: 'Last trick'}));
        await settle();
        expect(screen.getByRole('dialog', {name: 'Last trick'}).querySelectorAll('[data-winning]')).toHaveLength(1);
        expect(screen.getByRole('dialog').textContent).toContain('(won)');
        fireEvent.click(screen.getByRole('dialog').parentElement.querySelector('[data-testid="dialog-scrim"]'));
        await settle();

        // next trick's first card replaces the stale one
        const next = byPosition[round.currentPlayer.position];
        next.stageAction(PLAY, {card: round.hands[round.currentPlayer.position][0].toString(), from: 'hand'});
        ui.pump();
        await settle();
        expect(trickCards()).toHaveLength(1);
        expect(document.querySelectorAll('[data-winning]')).toHaveLength(0);
    });

    it('treats an empty current_trick after reconnect as no plays', async () => {
        const game = roundGame();
        const ui = mountAs(game, game.byPosition[0].username, Round);
        await settle();
        expect(document.querySelectorAll('[role="group"][aria-label="Current trick"] [role="img"]')).toHaveLength(0);
        expect(screen.getByText('Waiting for ann to lead')).toBeTruthy();
        expect(ui.client).toBeTruthy();
    });
});
