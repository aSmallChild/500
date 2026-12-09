// Local stand-in for the Cloudflare worker. It runs the real worker code (server/cloudflare-worker/src)
// in plain Node: the router in index.js and the Lobby durable object class, with an in-memory
// env.LOBBY and `ws` for the sockets. server/standalone is stale (it speaks the old channel protocol
// and imports files that no longer exist), and `wrangler dev` needs a Cloudflare account.
//
//   node scripts/dev-server.mjs            listens on PORT or 8787
//
// Origins are checked by the worker: only http://localhost:3000 (the vite dev server) and https://legit.nz.
// Set ORIGIN_OVERRIDE=1 to accept any origin when you load the app from another host.
import http from 'node:http';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {WebSocketServer} from 'ws';

const workerSrc = path.resolve(import.meta.dirname, '../../server/cloudflare-worker/src');

// Node's Response rejects status 101, which the worker uses for websocket upgrades.
const NodeResponse = globalThis.Response;
globalThis.Response = class extends NodeResponse {
    constructor(body, init) {
        if (init?.status === 101) {
            super(null, {...init, status: 200});
            this.webSocket = init.webSocket;
        } else {
            super(body, init);
        }
    }
};

// The worker creates one WebSocketPair per session. The server half is a shim that buffers until
// the real `ws` socket exists, then forwards in both directions.
let latestShim = null;
class ServerShim {
    #listeners = new Map();
    #queue = [];
    #ws = null;
    accept() {}
    addEventListener(type, listener) {
        if (!this.#listeners.has(type)) this.#listeners.set(type, []);
        this.#listeners.get(type).push(listener);
    }
    send(data) {
        if (this.#ws) this.#ws.send(data);
        else this.#queue.push(['send', data]);
    }
    close(code = 1000, reason = '') {
        if (this.#ws) this.#ws.close(code, reason);
        else this.#queue.push(['close', code, reason]);
        this.#emit('close', {code, reason, wasClean: code === 1000});
    }
    #emit(type, event) {
        for (const listener of this.#listeners.get(type) ?? []) listener(event);
    }
    attach(ws) {
        this.#ws = ws;
        ws.on('message', data => this.#emit('message', {data: data.toString()}));
        ws.on('close', (code, reason) => this.#emit('close', {code, reason: reason.toString(), wasClean: code === 1000}));
        ws.on('error', () => this.#emit('error', {}));
        for (const [op, ...args] of this.#queue.splice(0)) {
            if (op === 'send') ws.send(args[0]);
            else ws.close(args[0], args[1]);
        }
    }
}
globalThis.WebSocketPair = class {
    constructor() {
        latestShim = new ServerShim();
        this[0] = {}; // client half, unused: the real ws is the client
        this[1] = latestShim;
    }
};

const worker = (await import(pathToFileURL(path.join(workerSrc, 'index.js')))).default;
const {Lobby} = await import(pathToFileURL(path.join(workerSrc, 'Lobby.js')));

const lobbies = new Map();
const env = {
    LOBBY: {
        idFromName: name => name,
        get: id => ({
            fetch(request) {
                if (!lobbies.has(id)) lobbies.set(id, new Lobby({id}, env));
                return lobbies.get(id).fetch(request);
            },
        }),
    },
};

const anyOrigin = !!process.env.ORIGIN_OVERRIDE;
function toRequest(req, body) {
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) headers.set(key, Array.isArray(value) ? value.join(',') : value);
    if (anyOrigin) headers.set('origin', 'http://localhost:3000');
    const init = {method: req.method, headers};
    if (body?.length) init.body = body;
    return new Request(`http://${req.headers.host}${req.url}`, init);
}

const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    try {
        const response = await worker.fetch(toRequest(req, Buffer.concat(chunks)), env);
        res.writeHead(response.status, Object.fromEntries(response.headers));
        res.end(Buffer.from(await response.arrayBuffer()));
    } catch (err) {
        console.error(err);
        res.writeHead(500);
        res.end();
    }
});

const wss = new WebSocketServer({noServer: true});
server.on('upgrade', async (req, socket, head) => {
    latestShim = null;
    const request = toRequest(req);
    request.headers.set('Upgrade', 'websocket');
    const response = await worker.fetch(request, env);
    const shim = latestShim;
    if (!shim) {
        socket.write(`HTTP/1.1 ${response.status} Rejected\r\nConnection: close\r\n\r\n`);
        socket.destroy();
        return;
    }
    wss.handleUpgrade(req, socket, head, ws => shim.attach(ws));
});

const port = Number(process.env.PORT || 8787);
server.listen(port, () => console.log(`Dev lobby server on http://localhost:${port}`));
