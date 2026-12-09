import {For, createMemo, createSignal} from 'solid-js';
import Card from '../components/cards/Card.jsx';
import Hand from '../components/cards/Hand.jsx';
import Pile from '../components/cards/Pile.jsx';
import {captureRects, playFlip} from '../components/cards/flip.js';
import {createAnimationQueue} from '../components/cards/animationQueue.js';
import Button from '../components/ui/Button.jsx';
import Card_ from 'lib/game/model/Card.js';
import DeckConfig from 'lib/game/model/DeckConfig.js';
import OrdinaryNormalDeck from 'lib/game/model/OrdinaryNormalDeck.js';
import {buildDeck} from 'lib/game/Deck.js';
import styles from './DevCards.module.css';

// Gallery for the card components. Everything is derived from the deck config: no suit or rank is hardcoded here.
const config = new DeckConfig(OrdinaryNormalDeck.config);
const deck = buildDeck(config);
const byId = id => deck.find(c => c.id === id) ?? Card_.fromString(id, config);
const pick = (n, from = 0) => deck.filter((_, i) => i % 3 === 0).slice(from, from + n);

const STATES = ['normal', 'selected', 'legal', 'illegal', 'disabled', 'revealed', 'winning', 'lastPlayed', 'dragging', 'focused'];
const FRAMES = [
    {name: 'Phone 360x640 (hand zone 360x200, 13 cards, touch)', w: 360, h: 200, n: 13, coarse: true, cwMax: 96},
    {name: 'Phone 360x640 (10 cards, touch)', w: 360, h: 200, n: 10, coarse: true, cwMax: 96},
    {name: 'Tablet 768x1024 (hand zone 768x260, touch)', w: 768, h: 260, n: 10, coarse: true, cwMax: 128},
    {name: 'Desktop 1440x900 (hand zone 1000x220, mouse)', w: 1000, h: 220, n: 10, coarse: false, cwMax: 156},
    {name: 'Too narrow: horizontal scroll (200x100)', w: 200, h: 100, n: 13, coarse: true, cwMax: 96},
];

export default function DevCards() {
    const faces = createMemo(() => [...deck].sort((a, b) => (a.suit?.symbol ?? '').localeCompare(b.suit?.symbol ?? '')));
    const [selected, setSelected] = createSignal(null);
    const [log, setLog] = createSignal([]);
    const [motion, setMotion] = createSignal(document.documentElement.dataset.motion === 'reduce');
    const [dark, setDark] = createSignal(document.documentElement.dataset.theme === 'dark');
    const say = text => setLog(l => [text, ...l].slice(0, 6));

    const myHand = pick(10);
    const [hand, setHand] = createSignal(myHand);
    const [trick, setTrick] = createSignal([]);
    const leadSuit = myHand.find(c => c.suit)?.suit;
    const legal = () => new Set(hand().filter(c => c.suit === leadSuit || c.isSpecialCard()).map(c => c.id));
    const queue = createAnimationQueue();
    let stage;

    const play = card => {
        say(`onPlay ${card.getName()}${legal().has(card.id) ? '' : ' (illegal: the server would penalise)'}`);
        setSelected(null);
        const before = captureRects(stage);
        // Illegal plays are never blocked here; the card moves like any other.
        queue.enqueue(async () => {
            setHand(h => h.filter(c => c.id !== card.id));
            setTrick(t => [...t, card]);
            await Promise.resolve();
            playFlip(stage, before, {tilt: 4});
        }, {hold: 300});
    };
    const reset = () => {
        setHand(myHand);
        setTrick([]);
        setSelected(null);
    };
    const toggleMotion = () => {
        const next = !motion();
        setMotion(next);
        document.documentElement.dataset.motion = next ? 'reduce' : '';
    };
    const toggleTheme = () => {
        const next = !dark();
        setDark(next);
        document.documentElement.dataset.theme = next ? 'dark' : 'light';
    };

    return (
        <div class={`page ${styles.page}`}>
            <h1>Cards</h1>
            <div class={styles.toolbar}>
                <Button size="md" pressed={motion()} onClick={toggleMotion}>Reduce motion</Button>
                <Button size="md" pressed={dark()} onClick={toggleTheme}>Dark theme</Button>
            </div>

            <section aria-labelledby="h-faces">
                <h2 id="h-faces">Every card in the deck ({deck.length})</h2>
                <div class={styles.wrap}>
                    <For each={faces()} keyed={c => c.id}>{c => <Card card={c()} size={72}/>}</For>
                    <Card faceDown size={72}/>
                </div>
            </section>

            <section aria-labelledby="h-states">
                <h2 id="h-states">States</h2>
                <div class={styles.wrap}>
                    <For each={STATES}>
                        {state => (
                            <figure class={styles.fig}>
                                <Card card={byId(deck.find(c => c.isPictureCard())?.id)} size={88} state={state}/>
                                <figcaption>{state}</figcaption>
                            </figure>
                        )}
                    </For>
                    <figure class={styles.fig}>
                        <Card card={deck.find(c => c.isSpecialCard())} size={88} state="selected"/>
                        <figcaption>joker selected</figcaption>
                    </figure>
                    <figure class={styles.fig}>
                        <Card card={deck.find(c => c.isSpecialCard())} size={88} jokerAs={config.suits.suits[0].symbol}/>
                        <figcaption>joker as {config.suits.suits[0].name}</figcaption>
                    </figure>
                    <figure class={styles.fig}>
                        <Card faceDown size={88}/>
                        <figcaption>face down</figcaption>
                    </figure>
                </div>
            </section>

            <section aria-labelledby="h-sizes">
                <h2 id="h-sizes">Sizes and piles</h2>
                <div class={styles.wrap}>
                    <For each={['thumb', 'mini', 'trick', 'hand']}>
                        {size => (
                            <figure class={styles.fig}>
                                <Card card={deck[3]} size={size}/>
                                <figcaption>{size}</figcaption>
                            </figure>
                        )}
                    </For>
                    <Pile count={7} label="Opponent hand"/>
                    <Pile count={3} size={64} label="Kitty"/>
                    <Pile count={1} size={64} label="Single"/>
                    <Pile count={0} size={64} label="Empty"/>
                    <Pile count={4} size={64} label="Trick pile" topCard={deck[5]}/>
                </div>
            </section>

            <section aria-labelledby="h-hands">
                <h2 id="h-hands">Hand layouts (static, legal highlighting on)</h2>
                <For each={FRAMES}>
                    {frame => {
                        const cards = deck.filter((_, i) => i % 3 === 0 || i % 5 === 0).slice(0, frame.n);
                        const [sel, setSel] = createSignal(cards[2].id);
                        return (
                            <figure class={styles.frameFig}>
                                <figcaption>{frame.name}</figcaption>
                                <div class={styles.frame} style={{width: `${frame.w}px`, height: `${frame.h}px`}}>
                                    <Hand
                                        cards={cards}
                                        selected={sel()}
                                        legal={new Set(cards.filter((_, i) => i % 2 === 0).map(c => c.id))}
                                        availableSize={{w: frame.w, h: frame.h}}
                                        coarse={frame.coarse}
                                        cwMax={frame.cwMax}
                                        onSelect={c => setSel(c.id)}
                                        onDeselect={() => setSel(null)}
                                        onPlay={c => setSel(c.id)}
                                    />
                                </div>
                            </figure>
                        );
                    }}
                </For>
            </section>

            <section aria-labelledby="h-play">
                <h2 id="h-play">Play (tap or click twice, drag up to the table, or arrow keys + Enter)</h2>
                <div class={styles.table} ref={el => (stage = el)}>
                    <div class={styles.trick} data-drop-zone="">
                        <span class={styles.dropHint}>Drop to play</span>
                        <For each={trick()} keyed={c => c.id}>
                            {c => <span data-flip-key={c().id}><Card card={c()} size={72}/></span>}
                        </For>
                    </div>
                    <div class={styles.handZone}>
                        <Hand
                            cards={hand()}
                            selected={selected()}
                            legal={legal()}
                            isMyTurn
                            onSelect={c => { setSelected(c.id); say(`onSelect ${c.getName()}`); }}
                            onDeselect={() => { setSelected(null); say('onDeselect'); }}
                            onPlay={play}
                            illegalReason={() => `must follow ${leadSuit?.name}s`}
                        />
                    </div>
                </div>
                <div class={styles.toolbar}>
                    <Button onClick={reset}>Reset</Button>
                </div>
                <ul class={styles.log} aria-live="polite"><For each={log()}>{line => <li>{line}</li>}</For></ul>
            </section>
        </div>
    );
}
