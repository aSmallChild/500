import {compareCards} from 'lib/game/rules/cardValue.js';
import {EMBLEM_SYMBOLS, LAYOUT} from './deckArt.js';

// Pure helpers behind Card and Hand. Nothing here hardcodes suits or ranks: they come from the card's DeckConfig.

const INK_BY_NAME = {spade: 'spade', club: 'club', heart: 'heart', diamond: 'diamond'};

/** CSS custom property names for a suit's ink and tint. Unknown suit names fall back to the suit colour. */
export function suitInk(suit) {
    const key = INK_BY_NAME[suit?.name?.toLowerCase()] ?? (suit?.color === 'red' ? 'heart' : 'spade');
    return {ink: `var(--suit-${key})`, tint: `var(--suit-tint-${key})`};
}

const FIELD = {x0: 110, x1: 224, y0: 47, y1: 303};
const PIP = 34;

/**
 * What to draw for one card.
 * kind: 'joker' (any special card), 'ace' (highest picture card: one big pip), 'picture', 'number'.
 */
export function faceModel(card) {
    const rank = String(card.value ?? '');
    const suit = card.suit ?? null;
    if (card.isSpecialCard()) {
        return {kind: 'joker', rank, suit: null, name: card.config.getCardName(card.value).toUpperCase(), ink: 'var(--suit-joker)', tint: 'var(--suit-tint-joker)'};
    }
    const ink = suitInk(suit);
    if (card.isPictureCard()) {
        const index = card.getPictureIndex();
        if (index === 0) return {kind: 'ace', rank, suit, ...ink};
        return {kind: 'picture', rank, suit, emblem: EMBLEM_SYMBOLS.has(rank) ? rank : null, ...ink};
    }
    return {kind: 'number', rank, suit, pips: pipLayout(card.value), ...ink};
}

/** Pip centres and size for a number card, from the deck's 0..100 grids mapped into the field. */
export function pipLayout(value) {
    const grid = LAYOUT.symbolLayouts[value - 1];
    if (!grid) return {size: 110, points: [{x: 167, y: 175}]};
    const columns = new Set(grid.map(([x]) => x)).size;
    return {
        size: columns > 3 ? Math.min(PIP, 150 / (columns + 0.6)) : PIP,
        points: grid.map(([gx, gy]) => ({
            x: FIELD.x0 + gx / 100 * (FIELD.x1 - FIELD.x0),
            y: FIELD.y0 + gy / 100 * (FIELD.y1 - FIELD.y0),
        })),
    };
}

export const CARD_STATES = ['selected', 'legal', 'illegal', 'disabled', 'revealed', 'winning', 'lastPlayed', 'dragging', 'focused'];

/** `state` may be 'selected', ['selected', 'legal'] or {selected: true}. 'normal' means none. Returns a Set. */
export function normalizeState(state) {
    if (!state) return new Set();
    if (typeof state === 'string') return new Set(state === 'normal' ? [] : state.split(/[\s,]+/).filter(Boolean));
    if (Array.isArray(state) || state instanceof Set) return new Set([...state].filter(s => s !== 'normal'));
    return new Set(Object.keys(state).filter(k => state[k]));
}

/** Spoken name: "Queen of Hearts", "Joker". `jokerAs` is a suit symbol chosen for the joker. */
export function cardLabel(card, config, jokerAs = null) {
    if (!card) return 'face-down card';
    const name = card.getName();
    const as = jokerAs ? config?.suits?.getSuit?.(jokerAs) ?? card.config?.suits?.getSuit?.(jokerAs) : null;
    return as ? `${name} as ${as.name}s` : name;
}

/**
 * Display order: special cards first, then the trump suit, then the other suits alternating colour in config order.
 * Within a suit, high to low using the shared compareCards rule. Returns a new array.
 */
export function sortHand(cards, trump = null) {
    const list = [...cards];
    if (!list.length) return list;
    const config = list[0].config;
    const specials = list.filter(c => c.isSpecialCard());
    const bySuit = new Map();
    for (const c of list) if (!c.isSpecialCard()) (bySuit.get(c.suit) ?? bySuit.set(c.suit, []).get(c.suit)).push(c);
    const remaining = [...config.suits].filter(s => bySuit.has(s));
    const ordered = [];
    const take = suit => { remaining.splice(remaining.indexOf(suit), 1); ordered.push(suit); };
    if (trump && remaining.includes(trump)) take(trump);
    while (remaining.length) {
        const last = ordered[ordered.length - 1];
        take(remaining.find(s => !last || s.color !== last.color) ?? remaining[0]);
    }
    const out = [...specials.sort((a, b) => a.getSpecialIndex() - b.getSpecialIndex())];
    for (const suit of ordered) out.push(...bySuit.get(suit).sort((a, b) => compareCards(b, a, null, trump)));
    return out;
}

const SIZES = {hand: 'var(--card-w)', trick: 'var(--trick-card-w, var(--card-w))', mini: '28px', thumb: '44px'};

/** CSS width for a card `size`: a named size, a number of px, or any CSS length. */
export function sizeToWidth(size = 'hand') {
    return typeof size === 'number' ? `${size}px` : SIZES[size] ?? size;
}

/** groupStarts[i] is true when card i begins a new suit group (jokers form one group). */
export function groupStarts(cards) {
    return cards.map((c, i) => i > 0 && (c.suit ?? null) !== (cards[i - 1].suit ?? null));
}
