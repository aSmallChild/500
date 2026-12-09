/**
 * Stand-in for the browser WebSocket. Tests drive the "server" side with `serverSend` and
 * `serverClose`, and read what the client sent from `sent` as parsed [event, data] pairs.
 */
export class FakeWebSocket {
    static instances = [];

    static reset() {
        FakeWebSocket.instances = [];
    }

    static get last() {
        return FakeWebSocket.instances.at(-1);
    }

    #listeners = new Map();

    constructor(url) {
        this.url = String(url);
        this.sent = [];
        this.closed = null;
        FakeWebSocket.instances.push(this);
        // the real socket opens asynchronously, after the caller attached its listeners
        queueMicrotask(() => this.#emit('open', {}));
    }

    addEventListener(type, listener, options) {
        if (!this.#listeners.has(type)) this.#listeners.set(type, []);
        this.#listeners.get(type).push({listener, once: !!options?.once});
    }

    #emit(type, event) {
        const entries = [...(this.#listeners.get(type) ?? [])];
        this.#listeners.set(type, (this.#listeners.get(type) ?? []).filter(entry => !entry.once));
        for (const {listener} of entries) listener(event);
    }

    send(data) {
        this.sent.push(JSON.parse(data));
    }

    sentEvents(name) {
        return this.sent.filter(([event]) => event === name);
    }

    close(code = 1000, reason = '') {
        if (this.closed) return;
        this.closed = {code, reason};
        this.#emit('close', {code, reason, wasClean: true});
    }

    serverSend(event, data = null) {
        this.#emit('message', {data: JSON.stringify([event, data])});
    }

    serverClose(code, reason = '', wasClean = true) {
        if (this.closed) return;
        this.closed = {code, reason};
        this.#emit('close', {code, reason, wasClean});
    }
}

export const tick = () => new Promise(resolve => setTimeout(resolve, 0));
