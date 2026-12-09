import {createSignal} from 'solid-js';

/**
 * Toast store. `showToast` can be called from anywhere, including socket callbacks.
 *   showToast({message, kind = 'info' | 'error' | 'success', timeoutMs = 5000}) -> id
 *   dismissToast(id), clearToasts(), toasts() -> [{id, kind, message}]
 * A timeoutMs of 0 keeps the toast until it is dismissed.
 */
const [toasts, setToasts] = createSignal([]);
const timers = new Map();
let nextId = 1;

export {toasts};

export function dismissToast(id) {
    clearTimeout(timers.get(id));
    timers.delete(id);
    setToasts(list => list.filter(t => t.id !== id));
}

export function showToast({message, kind = 'info', timeoutMs = 5000}) {
    const id = nextId++;
    setToasts(list => [...list, {id, kind, message}]);
    if (timeoutMs > 0) timers.set(id, setTimeout(() => dismissToast(id), timeoutMs));
    return id;
}

export function clearToasts() {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
    setToasts([]);
}
