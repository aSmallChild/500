import {For, Show} from 'solid-js';
import Card from '../cards/Card.jsx';
import styles from './round.module.css';

/**
 * The last completed trick, cards in play order with the owner's name, the winner highlighted.
 * Props: trick ({cardsPlayed: [{card, position}], winnerPosition} or undefined), nameOf(position).
 */
export default function LastTrick(props) {
    return (
        <Show when={props.trick} fallback={<p class={styles.muted}>No tricks yet.</p>}>
            <ol class={styles.lastTrick} aria-label="Last trick">
                <For each={props.trick.cardsPlayed} keyed={entry => entry.position}>
                    {entry => (
                        <li data-win={entry().position === props.trick.winnerPosition ? '' : undefined}>
                            <Card card={entry().card} size="thumb" state={entry().position === props.trick.winnerPosition ? 'winning' : 'normal'}/>
                            <span>{props.nameOf(entry().position)}{entry().position === props.trick.winnerPosition ? ' (won)' : ''}</span>
                        </li>
                    )}
                </For>
            </ol>
        </Show>
    );
}
