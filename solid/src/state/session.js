import {
    addSocketListener,
    createSession,
    disconnectSession,
    removeSocketListener,
    sendMessage,
} from 'lib/client/createSession.js';

export class JoinError extends Error {
    /** @param {'invalid_game' | 'login_failed' | 'failed'} kind */
    constructor(kind, message, code = null) {
        super(message);
        this.name = 'JoinError';
        this.kind = kind;
        this.code = code;
    }
}

/**
 * lib's createSession derives the websocket scheme from `host.protocol`, which a string host does not
 * have, so a plain string always gives wss://. Passing an object with `protocol` and `toString()`
 * lets http:// hosts use ws:// without touching lib.
 */
function sessionHost(apiUrl) {
    const url = new URL(apiUrl);
    return {protocol: url.protocol, toString: () => url.origin + url.pathname.replace(/\/+$/, '')};
}

/**
 * Opens the socket for one game. `onEvent(event, data)` receives every event from lib
 * ('open', 'close', 'game:stage', ...). lib's createSession is a module singleton, so there
 * can only be one connection at a time; any previous one is dropped first.
 *
 * `ready` resolves once the server accepted the session, and rejects with a JoinError if the
 * server closes the socket first (4004 bad game, 4001 bad user) or the socket never opens.
 * lib's own promise never settles for those close codes, so `ready` listens for the events too.
 */
export function connect({apiUrl, gameCode, userId, userPassword, onEvent}) {
    disconnectSession();

    let settled = false;
    let resolveReady, rejectReady;
    const ready = new Promise((resolve, reject) => {
        resolveReady = resolve;
        rejectReady = reject;
    });
    ready.catch(() => {}); // consumers handle rejection, this keeps it from being reported as unhandled when nobody reads it

    const listener = (event, data) => {
        if (!settled) {
            if (event === 'open') {
                settled = true;
                resolveReady(true);
            } else if (event === 'close') {
                settled = true;
                if (data?.code === 4004) rejectReady(new JoinError('invalid_game', 'Invalid game code.', 4004));
                else if (data?.code === 4001) rejectReady(new JoinError('login_failed', 'Login failed.', 4001));
                else rejectReady(new JoinError('failed', 'Connection closed.', data?.code ?? null));
            }
        }
        onEvent(event, data);
    };
    addSocketListener(listener);

    createSession(sessionHost(apiUrl), gameCode, userId, userPassword, true)
        .then(ok => {
            if (!ok && !settled) {
                settled = true;
                rejectReady(new JoinError('failed', 'Could not connect to the game server.'));
            }
        })
        .catch(err => {
            if (settled) return;
            settled = true;
            rejectReady(new JoinError('failed', err?.message ?? 'Could not connect to the game server.'));
        });

    return {
        ready,
        send: (event, data) => sendMessage(event, data),
        close() {
            removeSocketListener(listener);
            disconnectSession();
        },
    };
}
