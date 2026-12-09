// Visual event queue (DESIGN.md section 8). Server messages update the model at once; the visual layer
// plays steps one at a time so a fast sequence is never skipped.

/** True when the OS asks for reduced motion or the in-app toggle (`<html data-motion="reduce">`) is on. */
export function prefersReducedMotion() {
    if (typeof document !== 'undefined' && document.documentElement?.dataset?.motion === 'reduce') return true;
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * @param {{isReduced?: () => boolean, speedUpAbove?: number}} [options]
 * `speedUpAbove`: hold times are halved while more than this many steps wait (default 3).
 *
 * A step is `run(ctx)`; it may return a promise (the next step waits for it). ctx is
 * `{reduced, instant, speed}`: `reduced` follows prefers-reduced-motion, `instant` is true when the step is being
 * flushed (finish immediately), `speed` is 1 or 0.5 and scales durations.
 * Options per step: `hold` (ms to wait after, default 0) and `reducedHold` (used instead of `hold` when reduced).
 */
export function createAnimationQueue({isReduced = prefersReducedMotion, speedUpAbove = 3} = {}) {
    const steps = [];
    let running = false;
    let flushing = false;

    const wait = ms => (ms > 0 ? new Promise(resolve => setTimeout(resolve, ms)) : Promise.resolve());

    async function drain() {
        if (running) return;
        running = true;
        while (steps.length) {
            const step = steps.shift();
            const reduced = isReduced();
            const speed = steps.length >= speedUpAbove ? 0.5 : 1;
            const instant = flushing;
            try {
                await step.run({reduced, instant, speed});
                if (!instant) await wait(((reduced ? step.reducedHold ?? step.hold : step.hold) ?? 0) * speed);
            } catch (error) {
                console.error('animation step failed', error);
            }
            step.resolve();
        }
        running = false;
    }

    return {
        /** Queue a step. Resolves when it has finished (or was flushed). */
        enqueue(run, {hold = 0, reducedHold} = {}) {
            return new Promise(resolve => {
                steps.push({run, hold, reducedHold, resolve});
                queueMicrotask(drain);
            });
        },
        /** Finish everything still waiting without delays, e.g. when the tab regains focus. */
        async flush() {
            flushing = true;
            try {
                await drain();
                while (running) await new Promise(r => setTimeout(r, 0));
            } finally {
                flushing = false;
            }
        },
        /** Drop waiting steps without running them. Their promises resolve. */
        clear() {
            for (const step of steps.splice(0)) step.resolve();
        },
        get size() {
            return steps.length;
        },
        get busy() {
            return running;
        },
    };
}

/** Flush the queue whenever the tab becomes visible again. Returns a cleanup function. */
export function flushOnVisible(queue, doc = document) {
    const handler = () => { if (doc.visibilityState === 'visible') queue.flush(); };
    doc.addEventListener('visibilitychange', handler);
    return () => doc.removeEventListener('visibilitychange', handler);
}
