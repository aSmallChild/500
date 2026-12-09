import {For, Show, createMemo} from 'solid-js';
import Card from './Card.jsx';
import {sizeToWidth} from './cardFace.js';
import styles from './Pile.module.css';

const STEP = 6; // px between fanned backs

/**
 * A face-down stack: opponent hand, kitty, deal source or trick pile.
 * Props:
 *   count       number of cards (the badge always shows it)
 *   size        as Card (default 'mini' when used for opponents; pass 'hand' for a kitty)
 *   maxVisible  backs drawn before the badge takes over (default 5)
 *   label       accessible name, e.g. "Cy's hand" or "Kitty"
 *   topCard     optional Card shown face up on top of the stack (e.g. a trick pile's last card)
 *   flipKey     data-flip-key for the top element, so FLIP can follow it
 */
export default function Pile(props) {
    const visible = createMemo(() => Math.min(Math.max(props.count ?? 0, 0), props.maxVisible ?? 5));
    const slots = createMemo(() => Array.from({length: visible()}, (_, i) => i));
    const size = () => props.size ?? 'mini';
    const description = () => `${props.label ?? 'Pile'}: ${props.count ?? 0} ${props.count === 1 ? 'card' : 'cards'}`;

    return (
        <div class={styles.pile} style={{'--w': sizeToWidth(size())}} role="group" aria-label={description()} data-flip-key={props.flipKey} data-empty={visible() === 0 ? '' : undefined}>
            <div class={styles.stack} style={{'--step': `${STEP}px`, '--n': Math.max(visible() - 1, 0)}}>
                <Show when={visible() > 0} fallback={<Card faceDown decorative size={size()} state="disabled"/>}>
                    <For each={slots()} keyed={false}>
                        {i => (
                            <span class={styles.slot} style={{'--i': i()}}>
                                <Card decorative faceDown={!(props.topCard && i() === visible() - 1)} card={props.topCard} size={size()}/>
                            </span>
                        )}
                    </For>
                </Show>
            </div>
            <Show when={(props.count ?? 0) > 0}>
                <span class={styles.count} aria-hidden="true">×{props.count}</span>
            </Show>
        </div>
    );
}
