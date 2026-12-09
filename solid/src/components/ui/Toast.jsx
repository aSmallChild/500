import {For} from 'solid-js';
import {dismissToast, toasts} from './toasts.js';
import styles from './Toast.module.css';

/** A single toast. Props: kind ('info'|'error'|'success'), message, onDismiss. */
export default function Toast(props) {
    return (
        <div class={styles.toast} data-kind={props.kind ?? 'info'} role={props.kind === 'error' ? 'alert' : 'status'}>
            <span class={styles.message}>{props.message}</span>
            {props.onDismiss
                ? <button type="button" class={styles.close} aria-label="Dismiss" onClick={() => props.onDismiss()}>×</button>
                : null}
        </div>
    );
}

/** Renders the toast store from toasts.js. Mount once near the app root. No props. */
export function ToastRegion() {
    return (
        <div class={styles.region}>
            <For each={toasts()} keyed={t => t.id}>
                {toast => (
                    <Toast
                        kind={toast().kind}
                        message={toast().message}
                        onDismiss={() => dismissToast(toast().id)}
                    />
                )}
            </For>
        </div>
    );
}
