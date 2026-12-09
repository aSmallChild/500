import {afterEach, describe, expect, it, vi} from 'vitest';
import {cleanup, fireEvent, render, screen} from '@solidjs/testing-library';
import {createSignal, flush} from 'solid-js';
import DeckConfig from 'lib/game/model/DeckConfig.js';
import OrdinaryNormalDeck from 'lib/game/model/OrdinaryNormalDeck.js';
import {buildDeck} from 'lib/game/Deck.js';
import {markRaw} from 'solid-js';
import Card from 'lib/game/model/Card.js';
import CardView from './Card.jsx';
import Hand from './Hand.jsx';
import Pile from './Pile.jsx';
import SpriteSheet from './SpriteSheet.jsx';
import {faceModel, groupStarts, normalizeState, pipLayout, sortHand} from './cardFace.js';
import {createAnimationQueue} from './animationQueue.js';
import {captureRects, playFlip} from './flip.js';
import DevCards from '../../routes/DevCards.jsx';

markRaw(Card);
const config = new DeckConfig(OrdinaryNormalDeck.config);
const deck = buildDeck(config);
const get = id => deck.find(c => c.id === id);
const [hearts, diamonds, clubs, spades] = [...config.suits];

afterEach(cleanup);

describe('faceModel', () => {
    it('classifies cards from the deck config', () => {
        expect(faceModel(get('$')).kind).toBe('joker');
        expect(faceModel(get('HA')).kind).toBe('ace');
        expect(faceModel(get('HK')).kind).toBe('picture');
        expect(faceModel(get('HK')).emblem).toBe('K');
        expect(faceModel(get('H10')).kind).toBe('number');
        expect(faceModel(get('H10')).pips.points).toHaveLength(10);
    });

    it('uses the suit ink, not the colour field', () => {
        expect(faceModel(get('D7')).ink).toBe('var(--suit-diamond)');
        expect(faceModel(get('$')).ink).toBe('var(--suit-joker)');
    });

    it('shrinks pips on layouts with more than 3 columns and falls back past the layout table', () => {
        expect(pipLayout(5).size).toBe(34);
        expect(pipLayout(40).points).toHaveLength(1);
    });
});

describe('normalizeState', () => {
    it('accepts strings, arrays and objects', () => {
        expect([...normalizeState('selected')]).toEqual(['selected']);
        expect([...normalizeState('normal')]).toEqual([]);
        expect([...normalizeState(['legal', 'selected'])]).toEqual(['legal', 'selected']);
        expect([...normalizeState({selected: true, legal: false})]).toEqual(['selected']);
        expect([...normalizeState(undefined)]).toEqual([]);
    });
});

describe('sortHand', () => {
    const cards = ['S5', 'H7', '$', 'C9', 'HK', 'D5', 'S10'].map(get);

    it('puts jokers first and groups suits, high to low', () => {
        const ids = sortHand(cards).map(c => c.id);
        expect(ids[0]).toBe('$');
        expect(ids.indexOf('HK')).toBeLessThan(ids.indexOf('H7'));
        expect(ids.indexOf('S10')).toBeLessThan(ids.indexOf('S5'));
        const suits = ids.slice(1).map(id => id[0]).join('');
        expect(suits).toMatch(/^H+[DC]+[SC]*|^H+D+S+C+|^H+/); // contiguous groups
        expect(new Set(suits).size).toBe(suits.replace(/(.)\1+/g, '$1').length);
    });

    it('puts the trump suit first after jokers', () => {
        expect(sortHand(cards, spades).map(c => c.id).slice(0, 3)).toEqual(['$', 'S10', 'S5']);
    });

    it('marks suit group starts', () => {
        expect(groupStarts(sortHand(cards).filter(c => c.suit))).toContain(true);
    });
});

describe('SpriteSheet and Card', () => {
    it('defines every suit symbol from the deck once', () => {
        render(() => <SpriteSheet/>);
        for (const suit of config.suits) expect(document.querySelectorAll(`symbol[id="${suit.symbol}"]`)).toHaveLength(1);
    });

    it('labels a face-up card and a back', () => {
        render(() => <><CardView card={get('HQ')}/><CardView faceDown/></>);
        expect(screen.getByRole('img', {name: 'Queen of Hearts'})).toBeTruthy();
        expect(screen.getByRole('img', {name: 'face-down card'})).toBeTruthy();
    });

    it('exposes states as data attributes', () => {
        render(() => <CardView card={get('S5')} state={['selected', 'illegal']}/>);
        const el = screen.getByRole('img');
        expect(el.hasAttribute('data-selected')).toBe(true);
        expect(el.hasAttribute('data-illegal')).toBe(true);
        expect(el.hasAttribute('data-revealed')).toBe(false);
    });

    it('does not render the suit of a face-down card', () => {
        const {container} = render(() => <CardView card={get('S5')} faceDown/>);
        expect(container.querySelector('use')).toBeNull();
    });

    it('renders a joker as a suit chip', () => {
        render(() => <CardView card={get('$')} jokerAs="S"/>);
        expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Joker as Spades');
    });
});

describe('Pile', () => {
    it('shows a count and caps the visible backs', () => {
        const {container} = render(() => <Pile count={9} maxVisible={4} label="Kitty"/>);
        expect(screen.getByRole('group').getAttribute('aria-label')).toBe('Kitty: 9 cards');
        expect(container.textContent).toContain('×9');
        expect(container.querySelectorAll('[data-face="down"]')).toHaveLength(4);
    });
});

const hand = ['H10', 'H5', 'S9', 'CK', 'D4'].map(get);
const size = {w: 600, h: 200};
const options = () => screen.getAllByRole('option');
const optionFor = name => screen.getByRole('option', {name: new RegExp(name)});

describe('Hand', () => {
    it('renders keyed options and lays them out with a card width', () => {
        const {container} = render(() => <Hand cards={hand} availableSize={size}/>);
        expect(options()).toHaveLength(5);
        const root = container.querySelector('[role=listbox]');
        expect(root.getAttribute('aria-label')).toBe('Your hand, 5 cards');
        expect(parseInt(root.style.getPropertyValue('--card-w'))).toBeGreaterThanOrEqual(56);
        expect(root.style.getPropertyValue('--rows')).toBe('1');
    });

    it('keeps the same DOM node for a card when the hand changes', () => {
        const [cards, setCards] = createSignal(hand);
        render(() => <Hand cards={cards()} availableSize={size}/>);
        const before = optionFor('King');
        setCards(c => c.filter(x => x.id !== 'D4'));
        flush();
        expect(options()).toHaveLength(4);
        expect(optionFor('King')).toBe(before);
    });

    it('selects on first activation and plays on the second', () => {
        const onSelect = vi.fn();
        const onPlay = vi.fn();
        const [sel, setSel] = createSignal(null);
        render(() => <Hand cards={hand} availableSize={size} selected={sel()} onSelect={c => { onSelect(c); setSel(c.id); }} onPlay={onPlay}/>);
        const el = optionFor('9 of Spades');
        fireEvent.pointerDown(el, {pointerType: 'touch', clientX: 10, clientY: 10});
        fireEvent.pointerUp(el, {pointerType: 'touch', clientX: 10, clientY: 10});
        flush();
        expect(onSelect).toHaveBeenCalledOnce();
        expect(el.getAttribute('aria-selected')).toBe('true');
        fireEvent.pointerDown(el, {pointerType: 'touch', clientX: 10, clientY: 10});
        fireEvent.pointerUp(el, {pointerType: 'touch', clientX: 10, clientY: 10});
        expect(onPlay).toHaveBeenCalledOnce();
        expect(onPlay.mock.calls[0][0].id).toBe('S9');
    });

    it('never blocks an illegal or out-of-turn play', () => {
        const onPlay = vi.fn();
        render(() => <Hand cards={hand} availableSize={size} legal={new Set(['H10'])} isMyTurn={false} selected="S9" onPlay={onPlay}/>);
        const el = optionFor('9 of Spades');
        expect(el.getAttribute('aria-label')).toContain('breaks the rules');
        expect(el.getAttribute('aria-disabled')).toBeNull();
        fireEvent.keyDown(el, {key: 'Enter'});
        expect(onPlay).toHaveBeenCalledOnce();
    });

    it('marks legal and illegal cards as hints', () => {
        const {container} = render(() => <Hand cards={hand} availableSize={size} legal={['H10', 'H5']}/>);
        expect(container.querySelectorAll('[data-face][data-legal]')).toHaveLength(2);
        expect(container.querySelectorAll('[data-face][data-illegal]')).toHaveLength(3);
    });

    it('ignores input when readonly or inert', () => {
        const onSelect = vi.fn();
        render(() => <Hand cards={hand} availableSize={size} selectable={false} onSelect={onSelect}/>);
        const el = options()[0];
        fireEvent.keyDown(el, {key: 'Enter'});
        fireEvent.pointerDown(el, {pointerType: 'mouse', button: 0});
        fireEvent.pointerUp(el, {pointerType: 'mouse', button: 0});
        expect(onSelect).not.toHaveBeenCalled();
    });

    it('moves focus with the arrow keys, Home and End, and jumps to a suit by symbol', () => {
        render(() => <Hand cards={hand} availableSize={size} sortMode="manual"/>);
        const items = options();
        expect(items.map(i => i.getAttribute('tabindex'))).toEqual(['0', '-1', '-1', '-1', '-1']);
        items[0].focus();
        fireEvent.keyDown(items[0], {key: 'ArrowRight'});
        expect(document.activeElement).toBe(items[1]);
        fireEvent.keyDown(items[1], {key: 'End'});
        expect(document.activeElement).toBe(items[4]);
        fireEvent.keyDown(items[4], {key: 'Home'});
        expect(document.activeElement).toBe(items[0]);
        fireEvent.keyDown(items[0], {key: 's'});
        expect(document.activeElement).toBe(items[2]);
    });

    it('deselects with Escape and plays with P', () => {
        const onDeselect = vi.fn();
        const onPlay = vi.fn();
        render(() => <Hand cards={hand} availableSize={size} selected="H10" onDeselect={onDeselect} onPlay={onPlay}/>);
        const el = optionFor('10 of Hearts');
        fireEvent.keyDown(el, {key: 'Escape'});
        fireEvent.keyDown(el, {key: 'p'});
        expect(onDeselect).toHaveBeenCalledOnce();
        expect(onPlay).toHaveBeenCalledOnce();
    });

    it('plays a single click when clickToPlay is on for the mouse', () => {
        const onPlay = vi.fn();
        render(() => <Hand cards={hand} availableSize={size} clickToPlay onPlay={onPlay}/>);
        const el = options()[0];
        fireEvent.pointerDown(el, {pointerType: 'mouse', button: 0});
        fireEvent.pointerUp(el, {pointerType: 'mouse', button: 0});
        expect(onPlay).toHaveBeenCalledOnce();
    });

    it('drag up onto a drop zone plays the card', () => {
        const onPlay = vi.fn();
        const zone = document.createElement('div');
        zone.setAttribute('data-drop-zone', '');
        document.body.appendChild(zone);
        document.elementsFromPoint = () => [zone];
        render(() => <Hand cards={hand} availableSize={size} onPlay={onPlay}/>);
        const el = options()[0];
        fireEvent.pointerDown(el, {pointerType: 'touch', clientX: 100, clientY: 300});
        fireEvent.pointerMove(el, {pointerType: 'touch', clientX: 100, clientY: 150});
        fireEvent.pointerUp(el, {pointerType: 'touch', clientX: 100, clientY: 150});
        expect(onPlay).toHaveBeenCalledOnce();
        delete document.elementsFromPoint;
        zone.remove();
    });

    it('releasing a drag outside the drop zone does not play', () => {
        const onPlay = vi.fn();
        document.elementsFromPoint = () => [];
        render(() => <Hand cards={hand} availableSize={size} onPlay={onPlay}/>);
        const el = options()[0];
        fireEvent.pointerDown(el, {pointerType: 'touch', clientX: 100, clientY: 300});
        fireEvent.pointerMove(el, {pointerType: 'touch', clientX: 100, clientY: 150});
        fireEvent.pointerUp(el, {pointerType: 'touch', clientX: 100, clientY: 150});
        expect(onPlay).not.toHaveBeenCalled();
        delete document.elementsFromPoint;
    });

    it('wraps to two rows when the hand is too wide for one row at the minimum card size', () => {
        const thirteen = deck.filter(c => c.suit).slice(0, 13);
        const {container} = render(() => <Hand cards={thirteen} availableSize={{w: 360, h: 200}} coarse cwMax={96}/>);
        expect(container.querySelector('[role=listbox]').style.getPropertyValue('--rows')).toBe('2');
    });
});

describe('DevCards gallery', () => {
    it('renders every card and a playable hand', () => {
        const {container} = render(() => <><SpriteSheet/><DevCards/></>);
        expect(screen.getByRole('heading', {name: 'Cards'})).toBeTruthy();
        expect(container.querySelectorAll('[role=img]').length).toBeGreaterThan(deck.length);
        expect(container.querySelectorAll('[role=listbox]').length).toBeGreaterThan(5);
    });
});

describe('animationQueue', () => {
    it('runs steps in order, one at a time', async () => {
        vi.useFakeTimers();
        const q = createAnimationQueue({isReduced: () => false});
        const order = [];
        q.enqueue(async () => { order.push('a1'); await new Promise(r => setTimeout(r, 100)); order.push('a2'); }, {hold: 50});
        q.enqueue(() => order.push('b'));
        await vi.advanceTimersByTimeAsync(0);
        expect(order).toEqual(['a1']);
        await vi.advanceTimersByTimeAsync(100);
        expect(order).toEqual(['a1', 'a2']);
        await vi.advanceTimersByTimeAsync(50);
        expect(order).toEqual(['a1', 'a2', 'b']);
        vi.useRealTimers();
    });

    it('passes reduced and uses the reduced hold', async () => {
        vi.useFakeTimers();
        const q = createAnimationQueue({isReduced: () => true});
        const seen = [];
        q.enqueue(ctx => seen.push(ctx.reduced), {hold: 1100, reducedHold: 1600});
        q.enqueue(ctx => seen.push('second'));
        await vi.advanceTimersByTimeAsync(1500);
        expect(seen).toEqual([true]);
        await vi.advanceTimersByTimeAsync(100);
        expect(seen).toEqual([true, 'second']);
        vi.useRealTimers();
    });

    it('halves holds when more than 3 steps wait', async () => {
        vi.useFakeTimers();
        const q = createAnimationQueue({isReduced: () => false});
        const seen = [];
        for (let i = 0; i < 5; i++) q.enqueue(ctx => seen.push(ctx.speed), {hold: 100});
        await vi.advanceTimersByTimeAsync(1000);
        expect(seen[0]).toBe(0.5);
        expect(seen[4]).toBe(1);
        vi.useRealTimers();
    });

    it('flush finishes the remaining steps without waiting, and survives a failing step', async () => {
        const q = createAnimationQueue({isReduced: () => false});
        const err = vi.spyOn(console, 'error').mockImplementation(() => {});
        const seen = [];
        q.enqueue(() => { throw new Error('boom'); }, {hold: 100000});
        q.enqueue(ctx => seen.push(ctx.instant), {hold: 100000});
        q.enqueue(ctx => seen.push(ctx.instant), {hold: 100000});
        await q.flush();
        expect(seen).toEqual([true, true]);
        expect(err).toHaveBeenCalled();
        err.mockRestore();
    });

    it('clear drops waiting steps', async () => {
        const q = createAnimationQueue();
        const run = vi.fn();
        q.enqueue(() => new Promise(() => {}));
        await Promise.resolve();
        q.enqueue(run);
        q.clear();
        expect(q.size).toBe(0);
        expect(run).not.toHaveBeenCalled();
    });
});

describe('flip', () => {
    const makeRoot = (rect) => {
        const root = document.createElement('div');
        const el = document.createElement('span');
        el.setAttribute('data-flip-key', 'H10');
        el.getBoundingClientRect = () => rect;
        el.animate = vi.fn(() => ({finished: Promise.resolve()}));
        root.appendChild(el);
        return {root, el};
    };
    const rect = (left, top) => ({left, top, width: 50, height: 70});

    it('animates a moved element from its old rect', () => {
        const {root, el} = makeRoot(rect(100, 100));
        const from = new Map([['H10', rect(20, 300)]]);
        expect(playFlip(root, from)).toHaveLength(1);
        expect(el.animate.mock.calls[0][0][0].transform).toContain('translate(-80px, 200px)');
    });

    it('skips unmoved elements and elements with no previous rect', () => {
        const {root} = makeRoot(rect(100, 100));
        expect(playFlip(root, new Map([['H10', rect(100, 100)]]))).toHaveLength(0);
        expect(playFlip(root, new Map([['other', rect(0, 0)]]))).toHaveLength(0);
        expect(playFlip(root, new Map())).toHaveLength(0);
    });

    it('does not animate when motion is reduced', () => {
        const {root, el} = makeRoot(rect(100, 100));
        expect(playFlip(root, new Map([['H10', rect(0, 0)]]), {isReduced: () => true})).toHaveLength(0);
        expect(el.animate).not.toHaveBeenCalled();
    });

    it('captures rects by key', () => {
        const {root} = makeRoot(rect(5, 6));
        expect(captureRects(root).get('H10').left).toBe(5);
    });
});
