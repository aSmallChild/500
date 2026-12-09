import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanup, render, screen, waitFor} from '@solidjs/testing-library';
import {GameEvents} from 'lib/game/GameEvents.js';
import {FakeWebSocket, tick} from '../test/FakeWebSocket.js';
import {bidAndTakeKitty, finishKitty, playTrick, startBidding} from '../test/flow.js';
import {GameProvider} from '../state/GameProvider.jsx';
import {GameShell} from '../routes/Game.jsx';
import {buildScoreRows} from '../components/scores/scoreRows.js';
import {winnerNames} from './GameOver.jsx';
import {contractMade} from './RoundSummary.jsx';

vi.mock('@solidjs/router', () => ({useNavigate: () => vi.fn(), useParams: () => ({})}));

beforeEach(() => {
    FakeWebSocket.reset();
    vi.stubGlobal('WebSocket', FakeWebSocket);
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

/** Plays one complete round on the real server and returns the bidder's received messages up to the round end. */
function recordRound() {
    const lobby = finishKitty(bidAndTakeKitty(startBidding()));
    const {harness, byPosition, bidder} = lobby;
    for (let i = 0; i < 9; i++) playTrick(lobby);
    const round = harness.stage;
    for (let i = 0; i < byPosition.length; i++) {
        const current = byPosition[round.currentPlayer.position];
        for (const card of [...round.hands[round.currentPlayer.position]]) {
            const played = round.currentTrick.length;
            current.stageAction(GameEvents.PLAY_CARD, {card: card.toString(), from: 'hand'});
            if (harness.stage !== round || round.currentTrick.length > played) break;
        }
    }
    return {bidder, log: bidder.log};
}

async function renderReplay({bidder, log}, beforeLog = () => {}) {
    render(() => (
        <GameProvider gameCode="ABCD" credentials={{userId: bidder.user.id, userPassword: 'pw'}} apiUrl="http://localhost:8787">
            <GameShell/>
        </GameProvider>
    ));
    await tick();
    const socket = FakeWebSocket.last;
    socket.serverSend('session:accepted');
    await tick();
    beforeLog();
    for (const [event, data] of log) socket.serverSend(event, data);
    return socket;
}

describe('round summary in the game view', () => {
    it('shows after the round ends, over the next bidding stage, and closes on Continue', async () => {
        await renderReplay(recordRound());
        const dialog = await waitFor(() => screen.getByRole('dialog'));
        expect(dialog.textContent).toMatch(/Round 1 result/);
        expect(dialog.textContent).toMatch(/Contract (made|failed)/);
        expect(dialog.textContent).toMatch(/7 Spades/);
        expect(screen.getByRole('table')).toBeTruthy();

        screen.getByText('Continue').click();
        await waitFor(() => expect(screen.queryByRole('dialog')).toBe(null));
    });

    it('auto-closes after a timeout', async () => {
        try {
            await renderReplay(recordRound(), () => vi.useFakeTimers({toFake: ['setTimeout', 'clearTimeout']}));
            await vi.advanceTimersByTimeAsync(100);
            expect(screen.getByRole('dialog')).toBeTruthy();
            await vi.advanceTimersByTimeAsync(46000);
            expect(screen.queryByRole('dialog')).toBe(null);
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('game over in the game view', () => {
    it('replaces the lobby when the round ended the game, and goes back to the lobby on request', async () => {
        const {bidder, log} = recordRound();
        // Make the recorded round end the game: a lobby stage and a winner follow the last round message.
        const roundStart = log.findIndex(([event, data]) => event === 'game:stage' && data === 'round');
        const roundEnd = log.findIndex(([event, data], i) => i > roundStart && event === 'game:stage' && data === 'bidding');
        const me = bidder.user.id;
        const edited = [
            ...log.slice(0, roundEnd),
            ['stage:action', {actionName: 'player_scores', actionData: [520, 0, 0]}],
            ['game:stage', 'lobby'],
        ];
        expect(roundEnd).toBeGreaterThan(roundStart);
        const socket = await renderReplay({bidder, log: edited});
        await waitFor(() => expect(screen.getByText('Game over')).toBeTruthy());
        expect(socket.sentEvents('stage:mounted').at(-1)).toEqual(['stage:mounted', 'lobby']);
        expect(screen.queryByRole('dialog')).toBe(null); // no round summary on top of the game over screen
        expect(me).toBeTruthy();

        screen.getByText('Back to lobby').click();
        await waitFor(() => expect(screen.queryByText('Game over')).toBe(null));
    });
});

describe('score helpers', () => {
    const players = [
        {id: 'a', name: 'Ann', position: 0, partner: 2, userId: 'ua'},
        {id: 'b', name: 'Bo', position: 1, partner: 3, userId: 'ub'},
        {id: 'c', name: 'Cy', position: 2, partner: 0, userId: 'uc'},
        {id: 'd', name: 'Di', position: 3, partner: 1, userId: 'ud'},
    ];
    const tricks = [0, 0, 1, 2, 2].map(winnerPosition => ({winnerPosition}));

    it('groups partners into lettered team rows and counts tricks for both partners', () => {
        const rows = buildScoreRows({players, scores: [520, 200, 520, 200], roundScores: [140, 20, 140, 20], pastTricks: tricks, declarerPosition: 0});
        expect(rows.map(row => [row.team, row.total, row.roundDelta, row.tricksWon, row.isDeclaringSide])).toEqual([
            ['A', 520, 140, 4, true],
            ['B', 200, 20, 1, false],
        ]);
        expect(contractMade(rows)).toBe(true);
    });

    it('makes one row per player without partners and no team letters', () => {
        const solo = players.slice(0, 3).map(player => ({...player, partner: undefined}));
        const rows = buildScoreRows({players: solo, scores: [-40, 10, 30], roundScores: [-40, 10, 30], pastTricks: [], declarerPosition: 0});
        expect(rows.map(row => row.team)).toEqual([null, null, null]);
        expect(rows.map(row => row.total)).toEqual([-40, 10, 30]);
        expect(contractMade(rows)).toBe(false);
    });

    it('names the winners', () => {
        expect(winnerNames([{name: 'Cy', userId: 'uc'}, {name: 'You', userId: 'me'}], 'me')).toBe('Cy and You win');
        expect(winnerNames([{name: 'Cy', userId: 'uc'}], 'me')).toBe('Cy wins');
        expect(winnerNames([{name: 'Me', userId: 'me'}], 'me')).toBe('You win');
    });
});
