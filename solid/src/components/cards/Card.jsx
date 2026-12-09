import {For, Match, Show, Switch, createMemo} from 'solid-js';
import {CARD_H, CARD_W, JOKER_STAR_ID, emblemId} from './deckArt.js';
import {cardLabel, faceModel, normalizeState, sizeToWidth} from './cardFace.js';
import styles from './Card.module.css';


/**
 * One card, face up or down. An inert graphic: Hand and Pile own interaction.
 * Props:
 *   card        Card from lib (or null with faceDown)
 *   size        'hand' | 'trick' | 'mini' | 'thumb' | number (px) | any CSS length. Default 'hand' (inherits --card-w)
 *   state       'normal' | 'selected' | 'legal' | 'illegal' | 'disabled' | 'revealed' | 'winning' | 'lastPlayed'
 *               | 'dragging' | 'focused'; or an array of these, or {selected: true}
 *   faceDown    show the back
 *   jokerAs     suit symbol chosen for a played joker (draws the "as X" chip)
 *   decorative  hide from assistive tech (a wrapper such as Hand supplies the label)
 *   label       overrides the spoken name
 *   children    overlay slot, drawn above the face
 */
export default function Card(props) {
    const states = createMemo(() => normalizeState(props.state));
    const faceDown = () => props.faceDown || !props.card;
    const model = createMemo(() => (faceDown() ? null : faceModel(props.card)));
    const width = () => sizeToWidth(props.size);
    const label = () => props.label ?? (faceDown() ? 'face-down card' : cardLabel(props.card, props.card.config, props.jokerAs));
    const has = s => (states().has(s) ? '' : undefined);
    const jokerSuit = () => (props.jokerAs && props.card ? props.card.config.suits.getSuit(props.jokerAs) : null);

    return (
        <div
            class={styles.card}
            style={{'--w': width()}}
            role={props.decorative ? undefined : 'img'}
            aria-label={props.decorative ? undefined : label()}
            aria-hidden={props.decorative ? 'true' : undefined}
            data-face={faceDown() ? 'down' : 'up'}
            data-kind={model()?.kind}
            data-selected={has('selected')}
            data-legal={has('legal')}
            data-illegal={has('illegal')}
            data-disabled={has('disabled')}
            data-revealed={has('revealed')}
            data-winning={has('winning')}
            data-last-played={has('lastPlayed')}
            data-dragging={has('dragging')}
            data-focused={has('focused')}
        >
            <Show when={!faceDown()} fallback={<Back/>}>
                <svg class={styles.face} viewBox={`0 0 ${CARD_W} ${CARD_H}`} aria-hidden="true" style={{'--ink': model().ink, '--tint': model().tint}}>
                    <rect class={styles.rail} x="0" y="0" width="84" height={CARD_H}/>
                    <Switch>
                        <Match when={model().kind === 'joker'}><JokerFace model={model()} as={jokerSuit()}/></Match>
                        <Match when={true}><SuitedFace model={model()}/></Match>
                    </Switch>
                </svg>
                <Show when={states().has('illegal') || states().has('disabled')}><span class={styles.hatch}/></Show>
            </Show>
            <Show when={states().has('legal')}><span class={styles.legalBar}/></Show>
            <Show when={states().has('selected')}><span class={styles.badgeSel} aria-hidden="true">✓</span></Show>
            <Show when={states().has('winning')}><span class={styles.badgeWin} aria-hidden="true">✓</span></Show>
            <Show when={states().has('revealed')}><span class={styles.tag} aria-hidden="true">revealed</span></Show>
            {props.children}
        </div>
    );
}

function Back() {
    return (
        <div class={styles.back} aria-hidden="true">
            <span class={styles.badge}>500</span>
        </div>
    );
}

function Index(props) {
    const m = () => props.model;
    return (
        <>
            <text class={styles.rank} x="10" y="68" textLength={m().rank.length > 1 ? 72 : undefined} lengthAdjust="spacingAndGlyphs">{m().rank}</text>
            <Show when={m().suit}>
                <use class={styles.suit} href={`#${m().suit.symbol}`} x="10" y="78" width="65" height="65"/>
            </Show>
        </>
    );
}

function SuitedFace(props) {
    const m = () => props.model;
    const symbol = () => m().suit?.symbol;
    return (
        <>
            <Index model={m()}/>
            <Switch>
                <Match when={m().kind === 'number'}>
                    <For each={m().pips.points}>
                        {p => (
                            <use
                                class={styles.suit}
                                href={`#${symbol()}`}
                                x={p.x - m().pips.size / 2}
                                y={p.y - m().pips.size / 2}
                                width={m().pips.size}
                                height={m().pips.size}
                            />
                        )}
                    </For>
                </Match>
                <Match when={m().kind === 'ace'}>
                    <use class={styles.suit} href={`#${symbol()}`} x={167 - 55} y={175 - 55} width="110" height="110"/>
                </Match>
                <Match when={m().kind === 'picture'}>
                    <rect class={styles.hatchField} x="100" y="40" width="134" height="270" rx="6"/>
                    <rect class={styles.frame} x="100" y="40" width="134" height="270" rx="6"/>
                    <use class={styles.suit} href={`#${symbol()}`} x={234 - 34 - 6} y="46" width="34" height="34"/>
                    <use class={styles.suit} href={`#${symbol()}`} x="106" y={310 - 34 - 6} width="34" height="34"/>
                    <Show
                        when={m().emblem}
                        fallback={<text class={styles.emblemText} x="167" y="205" text-anchor="middle">{m().rank}</text>}
                    >
                        <use class={styles.suit} href={`#${emblemId(m().emblem)}`} x={167 - 45} y={175 - 45} width="90" height="90"/>
                    </Show>
                </Match>
            </Switch>
        </>
    );
}

function JokerFace(props) {
    return (
        <>
            <use class={styles.suit} href={`#${JOKER_STAR_ID}`} x="14" y="12" width="56" height="56"/>
            <text class={styles.jokerWord} transform="translate(56 82) rotate(90)">{props.model.name}</text>
            <use class={styles.suit} href={`#${JOKER_STAR_ID}`} x={167 - 55} y={175 - 55} width="110" height="110"/>
            <Show when={props.as}>
                <g class={styles.asChip}>
                    <rect x="6" y="300" width="72" height="40" rx="8"/>
                    <text x="14" y="327">as</text>
                    <use class={styles.chipSuit} href={`#${props.as.symbol}`} x="44" y="305" width="28" height="30"/>
                </g>
            </Show>
        </>
    );
}
