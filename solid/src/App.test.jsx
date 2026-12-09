import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {cleanup, render, screen, waitFor} from '@solidjs/testing-library';
import App from './App.jsx';
import {FakeWebSocket, tick} from './test/FakeWebSocket.js';

const go = path => window.history.pushState({}, '', path);

beforeEach(() => {
    window.localStorage.clear();
    FakeWebSocket.reset();
    vi.stubGlobal('WebSocket', FakeWebSocket);
    vi.stubEnv('VITE_API_URL', 'http://localhost:8787');
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
});

const jsonResponse = body => ({json: async () => body});

describe('routes', () => {
    it('home shows the menu', async () => {
        go('/');
        render(() => <App/>);
        expect(await screen.findByText('500')).toBeTruthy();
        expect(screen.getByText('New').getAttribute('href')).toBe('/new');
        expect(screen.getByText('Join').getAttribute('href')).toBe('/join');
    });

    it('unknown paths show 404', async () => {
        go('/nope/nothing');
        render(() => <App/>);
        expect(await screen.findByText('404')).toBeTruthy();
    });

    it('/join/:id? prefills the code, /new hides it', async () => {
        go('/join/abcd');
        const {unmount} = render(() => <App/>);
        const code = await screen.findByPlaceholderText('Code');
        expect(code.value).toBe('ABCD');
        unmount();
        go('/new');
        render(() => <App/>);
        await screen.findByPlaceholderText('Name');
        expect(screen.queryByPlaceholderText('Code')).toBe(null);
    });

    it('creating a game saves credentials and opens the game route, which connects', async () => {
        const fetchMock = vi.fn(async () => jsonResponse({
            success: true,
            lobby: {lobbyId: 'WXYZ', type: '500'},
            user: {userId: 'ann', username: 'ann', connectionCount: 0},
        }));
        vi.stubGlobal('fetch', fetchMock);
        go('/new');
        render(() => <App/>);
        const name = await screen.findByPlaceholderText('Name');
        name.value = 'ann';
        name.dispatchEvent(new InputEvent('input', {bubbles: true}));
        await tick();
        screen.getByText('Play').click();

        await waitFor(() => expect(window.location.pathname).toBe('/game/WXYZ'));
        expect(fetchMock).toHaveBeenCalledWith('http://localhost:8787/lobby', expect.objectContaining({method: 'POST'}));
        expect(JSON.parse(window.localStorage.getItem('last_game_credentials'))).toEqual({
            userId: 'ann', username: 'ann', userPassword: 'password123', gameCode: 'WXYZ',
        });
        expect(await screen.findByText('Connecting…')).toBeTruthy();
        expect(FakeWebSocket.last.url).toBe('ws://localhost:8787/lobby/WXYZ/ann');
        await tick();
        FakeWebSocket.last.serverSend('session:accepted');
        FakeWebSocket.last.serverSend('game:players', [{id: 'ann', userId: 'ann', name: 'ann', position: null, isAdmin: true, connections: 1}]);
        FakeWebSocket.last.serverSend('game:stage', 'lobby');
        expect(await screen.findByText('Players 1')).toBeTruthy();
        expect(screen.getByText('lobby WXYZ')).toBeTruthy();
    });

    it('joining an unknown game shows the server message and offers to create one', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({success: false, code: 'invalid_channel', message: 'bad lobby'})));
        go('/join/QQQQ');
        render(() => <App/>);
        const name = await screen.findByPlaceholderText('Name');
        name.value = 'bob';
        name.dispatchEvent(new InputEvent('input', {bubbles: true}));
        await tick();
        screen.getByText('Play').click();
        expect(await screen.findByText('Failed to join game: bad lobby')).toBeTruthy();
        expect(screen.getByText('Create new game instead')).toBeTruthy();
    });

    it('the game route without matching credentials redirects to join', async () => {
        window.localStorage.setItem('last_game_credentials', JSON.stringify({userId: 'ann', gameCode: 'OTHR'}));
        go('/game/abcd');
        render(() => <App/>);
        await waitFor(() => expect(window.location.pathname).toBe('/join/abcd'));
        expect(FakeWebSocket.instances).toHaveLength(0);
    });
});
