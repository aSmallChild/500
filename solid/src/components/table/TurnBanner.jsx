import styles from './TurnBanner.module.css';

/**
 * Props: kind ('yourTurn'|'otherTurn'|'waitingOffline'|'info'), playerName, hint (e.g. "Follow ♠"),
 * stageLabel (e.g. "Bidding"), children (replaces the generated text).
 * A polite live region ("role=status").
 */
export default function TurnBanner(props) {
    const kind = () => props.kind ?? 'info';
    const text = () => {
        switch (kind()) {
            case 'yourTurn': return 'Your turn';
            case 'otherTurn': return `${props.playerName}'s turn`;
            case 'waitingOffline': return `Waiting for ${props.playerName} (offline)`;
            default: return '';
        }
    };
    return (
        <div class={styles.banner} data-kind={kind()} role="status">
            {props.stageLabel ? <span class={styles.stage}>{props.stageLabel}</span> : null}
            <span class={styles.text}>
                {props.children ?? text()}
                {props.hint ? ` · ${props.hint}` : ''}
            </span>
            {kind() === 'yourTurn' ? <span aria-hidden="true">◀</span> : null}
        </div>
    );
}
