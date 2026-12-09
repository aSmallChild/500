import {onSettled} from 'solid-js';
import Dialog from '../ui/Dialog.jsx';
import Button from '../ui/Button.jsx';
import Card from '../cards/Card.jsx';
import styles from './round.module.css';

/**
 * Asks before playing a card that breaks the rules. The client never blocks the play: confirming sends it and
 * the server reveals the card to everyone as the penalty.
 * Props: card (Card), reason (string), onConfirm(), onCancel(). Mount it only while a confirmation is pending.
 * Focus starts on Cancel.
 */
export default function ConfirmPlay(props) {
    let actions;
    onSettled(() => {
        // Dialog moves focus to its panel in a microtask; take it back for the safe choice (Cancel is the first button).
        const timer = setTimeout(() => actions?.querySelector('button')?.focus(), 0);
        return () => clearTimeout(timer);
    });
    return (
        <Dialog
            open
            modal
            placement="center"
            title="Break the rules?"
            onClose={() => props.onCancel?.()}
            footer={(
                <div class={styles.actions} ref={el => (actions = el)}>
                    <Button onClick={() => props.onCancel?.()}>Cancel</Button>
                    <Button variant="danger" onClick={() => props.onConfirm?.()}>Play anyway</Button>
                </div>
            )}
        >
            <div class={styles.confirm}>
                <Card card={props.card} size="trick" state="revealed"/>
                <p>This breaks the rules: everyone will see this card.</p>
                <p class={styles.muted}>{props.reason}</p>
            </div>
        </Dialog>
    );
}
