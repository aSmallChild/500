import createGame from 'lib/game/createGame.js';
import Session from 'lib/server/Session.js';
import User from 'lib/server/User.js';

/**
 * In-process game server for tests: the real createGame() with real Users and Sessions,
 * connected to fake sockets. Every message the server sends to a client is recorded in
 * `client.log` as [event, data] after a JSON round trip, which is what a browser would receive.
 */

class FakeServerSocket {
    #listeners = new Map();

    constructor(onSend) {
        this.onSend = onSend;
        this.closed = null;
    }

    addEventListener(type, listener) {
        if (!this.#listeners.has(type)) this.#listeners.set(type, []);
        this.#listeners.get(type).push(listener);
    }

    send(data) {
        this.onSend(data);
    }

    close(code = 1000, reason = '') {
        this.closed = {code, reason};
    }

    // client -> server
    receive(event, data) {
        for (const listener of this.#listeners.get('message') ?? []) listener({data: JSON.stringify([event, data])});
    }

    disconnect() {
        for (const listener of this.#listeners.get('close') ?? []) listener({code: 1006, reason: '', wasClean: false});
    }
}

export class GameHarness {
    constructor({autoMount = true} = {}) {
        this.game = createGame();
        this.autoMount = autoMount;
        this.users = new Map();
        this.clients = new Map();
        this.pendingMounts = [];
        this.depth = 0;
    }

    // A browser answers game:stage with stage:mounted later, never inside the server's own call stack.
    #run(fn) {
        this.depth++;
        try {
            return fn();
        } finally {
            this.depth--;
        }
    }

    #drain() {
        if (this.depth) return;
        while (this.pendingMounts.length) this.pendingMounts.shift()();
    }

    /** Connect (or reconnect) a user. A reconnect gets a fresh log, like a fresh page load. */
    connect(username) {
        let user = this.users.get(username);
        if (!user) {
            user = new User(username, 'pw');
            this.users.set(username, user);
        }
        const log = [];
        const client = {username, user, log};
        const socket = new FakeServerSocket(data => {
            const [event, payload] = JSON.parse(data);
            log.push([event, payload]);
            if (this.autoMount && event === 'game:stage') this.pendingMounts.push(() => send('stage:mounted', payload));
        });
        const session = new Session(socket);
        const send = (event, data) => {
            this.#run(() => socket.receive(event, data));
            this.#drain();
        };
        client.socket = socket;
        client.session = session;
        client.stageAction = (actionName, actionData = null) => send('stage:action', {actionName, actionData});
        client.gameAction = (actionName, actionData = null) => send('game:action', {actionName, actionData});
        client.disconnect = () => socket.disconnect();
        client.stageMessages = actionName => log.filter(([event, data]) => event === 'stage:action' && data.actionName === actionName).map(([, data]) => data.actionData);
        session.send(['session:accepted', null]);
        user.add(session);
        this.#run(() => this.game.onUserSession(user, session));
        this.#drain();
        this.clients.set(username, client);
        return client;
    }

    get stage() {
        return this.game.currentStage;
    }

    playerOf(username) {
        return this.game.players.find(player => player.name === username);
    }
}
