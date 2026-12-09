import styles from './round.module.css';

/**
 * Shown after a card was revealed as a penalty.
 * Props: kind ('mine' | 'other'), message (server text).
 * 'mine' is a persistent banner above your hand telling you to play another card. 'other' is a compact line
 * under the revealed card. Polite live region, no timeout: the parent removes it when play moves on.
 */
export default function PenaltyBanner(props) {
    return (
        <div class={styles.penalty} data-kind={props.kind ?? 'other'} role="status">
            <span aria-hidden="true">⚠</span>
            <span>
                {props.kind === 'mine' ? <strong>Play another card. </strong> : null}
                {props.message}
            </span>
        </div>
    );
}
