import {prefersReducedMotion} from './animationQueue.js';

// Minimal FLIP (First, Last, Invert, Play). Mark movable elements with data-flip-key="<card id>".
//   const before = captureRects(root);   // before the DOM change
//   ...change state, then await flush() or a microtask so the DOM has updated...
//   playFlip(root, before);              // animates each surviving key from its old rect to its new one
// Only transform and opacity are animated. The reduced-motion check is per call, so the toggle takes effect at once.

export const FLIP_ATTR = 'data-flip-key';

/** Map of key -> DOMRect for every keyed element under `root`. */
export function captureRects(root, attr = FLIP_ATTR) {
    const rects = new Map();
    if (!root) return rects;
    for (const el of root.querySelectorAll(`[${attr}]`)) rects.set(el.getAttribute(attr), el.getBoundingClientRect());
    return rects;
}

/**
 * Animate keyed elements that moved. `from` may hold rects captured under a different root (hand -> trick).
 * Returns the started animations, empty when motion is reduced or the Web Animations API is missing.
 */
export function playFlip(root, from, {duration = 220, easing = 'cubic-bezier(.2,.8,.2,1)', attr = FLIP_ATTR, isReduced = prefersReducedMotion, tilt = 0} = {}) {
    if (!root || !from?.size || isReduced()) return [];
    const animations = [];
    for (const el of root.querySelectorAll(`[${attr}]`)) {
        const first = from.get(el.getAttribute(attr));
        if (!first || typeof el.animate !== 'function') continue;
        const last = el.getBoundingClientRect();
        const dx = first.left - last.left;
        const dy = first.top - last.top;
        const sx = last.width ? first.width / last.width : 1;
        // A zero or non-finite delta would produce NaN transforms (a known bug in the old CardSVG code): skip it.
        if (![dx, dy, sx].every(Number.isFinite) || (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.01)) continue;
        animations.push(el.animate(
            [
                {transform: `translate(${dx}px, ${dy}px) scale(${sx}) rotate(${tilt}deg)`},
                {transform: 'none'},
            ],
            {duration, easing},
        ));
    }
    return animations;
}

/** Resolves when all animations finish or are cancelled. Handy inside an animationQueue step. */
export function finished(animations) {
    return Promise.all(animations.map(a => a.finished.catch(() => {})));
}
