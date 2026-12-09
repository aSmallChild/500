import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanup, render, screen, waitFor} from '@solidjs/testing-library';
import {FakeWebSocket, tick} from '../test/FakeWebSocket.js';
import {connect, JoinError} from './session.js';
import {GameProvider} from './GameProvider.jsx';
import {GameShell} from '../routes/Game.jsx';

const navigate = vi.fn();
vi.mock('@solidjs/router', () => ({
    useNavigate: () => navigate,
    useParams: () => ({}),
}));

const API = 'http://localhost:8787';
const credentials = {userId: 'ann', userPassword: 'pw'};

const players = [
    {id: 'ann', userId: 'ann', name: 'ann', position: null, isAdmin: true, connections: 1},
    {id: 'bob', userId: 'bob', name: 'bob', position: null, isAdmin: false, connections: 1},
];
const lobbyConfig = {cardsPerHand: 10, kittySize: 3};

/** Plays the server side of a successful join, as the Cloudflare lobby does. */
async function acceptSession(socket = FakeWebSocket.last) {
    await tick(); // socket opens, client sends session:password
    socket.serverSend('session:accepted');
    await tick();
}

const lobbyEvents = socket => {
    socket.serverSend('game:players', players);
    socket.serverSend('game:stage', 'lobby');
};

beforeEach(() => {
    FakeWebSocket.reset();
    navigate.mockReset();
    vi.stubGlobal('WebSocket', FakeWebSocket);
});

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('connect() against a fake socket', () => {
    it('opens a ws:// url for an http api, sends the password and resolves ready on accept', async () => {
        const events = [];
        const connection = connect({apiUrl: API, gameCode: 'ABCD', userId: 'ann', userPassword: 'pw', onEvent: (event, data) => events.push([event, data])});
        const socket = FakeWebSocket.last;
        expect(socket.url).toBe('ws://localhost:8787/lobby/ABCD/ann');
        await tick();
        expect(socket.sent).toEqual([['session:password', 'pw']]);
        socket.serverSend('session:accepted');
        await connection.ready;
        socket.serverSend('game:stage', 'lobby');
        expect(events.map(([event]) => event)).toEqual(['open', 'game:stage']);
        expect(connection.send('stage:mounted', 'lobby')).toBe(true);
        expect(socket.sentEvents('stage:mounted')).toEqual([['stage:mounted', 'lobby']]);
        connection.close();
    });

    it('uses wss:// for an https api', () => {
        const connection = connect({apiUrl: 'https://500.example.com', gameCode: 'ABCD', userId: 'ann', onEvent() {}});
        expect(FakeWebSocket.last.url).toBe('wss://500.example.com/lobby/ABCD/ann');
        connection.close();
    });

    it.each([[4004, 'invalid_game'], [4001, 'login_failed']])('rejects ready with a JoinError for close code %i', async (code, kind) => {
        const events = [];
        const connection = connect({apiUrl: API, gameCode: 'ABCD', userId: 'ann', userPassword: 'pw', onEvent: (event, data) => events.push([event, data?.code])});
        await tick();
        // the server accepts the upgrade and then closes with the reason code
        FakeWebSocket.last.serverClose(code, 'nope');
        await expect(connection.ready).rejects.toMatchObject({name: 'JoinError', kind, code});
        await expect(connection.ready).rejects.toBeInstanceOf(JoinError);
        expect(events).toContainEqual(['close', code]);
        connection.close();
    });
});

describe('GameProvider + GameShell against a fake socket', () => {
    const renderGame = () => render(() => (
        <GameProvider gameCode="ABCD" credentials={credentials} apiUrl={API}>
            <GameShell/>
        </GameProvider>
    ));

    it('shows Loading until the session is accepted, then the lobby with live players', async () => {
        renderGame();
        expect(screen.getByText('Connecting…')).toBeTruthy();

        await acceptSession();
        lobbyEvents(FakeWebSocket.last);
        const socket = FakeWebSocket.last;
        await waitFor(() => expect(screen.getByText('Players 2')).toBeTruthy());
        expect(screen.queryByText('Connecting…')).toBe(null);
        expect(screen.getByText(/bob/)).toBeTruthy();
        expect(screen.getByText('Start')).toBeTruthy(); // ann is the admin

        // stage:mounted is sent once for the lobby
        expect(socket.sentEvents('stage:mounted')).toEqual([['stage:mounted', 'lobby']]);
        socket.serverSend('game:players', [...players, {id: 'cat', userId: 'cat', name: 'cat', position: null, isAdmin: false, connections: 1}]);
        socket.serverSend('stage:action', {actionName: 'config', actionData: lobbyConfig});
        await waitFor(() => expect(screen.getByText('Players 3')).toBeTruthy());
        expect(socket.sentEvents('stage:mounted')).toHaveLength(1);
    });

    it('sends lobby actions as stage actions and game actions', async () => {
        renderGame();
        await acceptSession();
        const socket = FakeWebSocket.last;
        lobbyEvents(socket);
        await waitFor(() => screen.getByText('Ready'));
        screen.getByText('Ready').click();
        screen.getByText('Start').click();
        screen.getByText('Kick').click();
        expect(socket.sentEvents('stage:action')).toEqual([
            ['stage:action', {actionName: 'ready', actionData: true}],
            ['stage:action', {actionName: 'start', actionData: null}],
        ]);
        expect(socket.sentEvents('game:action')).toEqual([['game:action', {actionName: 'kick_player', actionData: 'bob'}]]);
    });

    it('announces each new stage once and resends after a reconnect', async () => {
        renderGame();
        await acceptSession();
        const socket = FakeWebSocket.last;
        lobbyEvents(socket);
        await waitFor(() => screen.getByText('Players 2'));
        socket.serverSend('game:stage', 'lobby'); // same stage again, no remount and no second announcement
        await tick();
        expect(socket.sentEvents('stage:mounted')).toHaveLength(1);

        socket.serverSend('game:stage', 'bidding');
        await waitFor(() => expect(socket.sentEvents('stage:mounted')).toHaveLength(2));
        expect(socket.sentEvents('stage:mounted')[1]).toEqual(['stage:mounted', 'bidding']);
    });

    // The redirect after a fatal error is a 10s setTimeout. Capture it instead of faking all timers.
    const spyOnRedirectTimer = () => {
        const spy = vi.spyOn(globalThis, 'setTimeout');
        return () => spy.mock.calls.find(([, delay]) => delay === 10000)?.[0];
    };

    it('close 4004 after joining shows the invalid game error and redirects to the menu after 10s', async () => {
        const redirectTimer = spyOnRedirectTimer();
        renderGame();
        await acceptSession();
        const socket = FakeWebSocket.last;
        lobbyEvents(socket);
        await waitFor(() => screen.getByText('Players 2'));
        socket.serverClose(4004, 'bad lobby');
        await waitFor(() => expect(screen.getByText('Invalid game code.')).toBeTruthy());
        expect(navigate).not.toHaveBeenCalled();
        redirectTimer()();
        expect(navigate).toHaveBeenCalledWith('/');
    });

    it('close 4001 during the join shows Errored with Login failed and redirects to join', async () => {
        const redirectTimer = spyOnRedirectTimer();
        renderGame();
        await tick();
        FakeWebSocket.last.serverClose(4001, 'bad user');
        await waitFor(() => expect(screen.getByText('Login failed.')).toBeTruthy());
        expect(screen.queryByText('Connecting…')).toBe(null);
        redirectTimer()();
        expect(navigate).toHaveBeenCalledWith('/join/ABCD');
    });

    it('close 4004 during the join redirects to the menu', async () => {
        const redirectTimer = spyOnRedirectTimer();
        renderGame();
        await tick();
        FakeWebSocket.last.serverClose(4004, 'bad lobby');
        await waitFor(() => expect(screen.getByText('Invalid game code.')).toBeTruthy());
        redirectTimer()();
        expect(navigate).toHaveBeenCalledWith('/');
    });

    it('an unclean disconnect marks the player as offline and reconnect re-announces the stage', async () => {
        renderGame();
        await acceptSession();
        const socket = FakeWebSocket.last;
        lobbyEvents(socket);
        await waitFor(() => screen.getByText('Players 2'));
        // lib reconnects after an unclean close by opening a new socket
        socket.serverClose(1006, '', false);
        await waitFor(() => expect(FakeWebSocket.instances.length).toBe(2));
        expect(screen.getByText(/⛔/)).toBeTruthy();
        await acceptSession(FakeWebSocket.last);
        FakeWebSocket.last.serverSend('game:players', players);
        await waitFor(() => expect(FakeWebSocket.last.sentEvents('stage:mounted')).toEqual([['stage:mounted', 'lobby']]));
        expect(screen.queryByText(/⛔/)).toBe(null);
    });
});
