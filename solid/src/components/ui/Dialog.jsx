import {Show, createEffect, createUniqueId} from 'solid-js';
import styles from './Dialog.module.css';

/**
 * Props: open, modal (default false), title, placement ('bottom'|'center'|'right', default 'center'),
 * onClose, children (body), footer (JSX).
 * Focus moves into the dialog on open and returns to the previously focused element on close.
 * Esc and a click on the scrim call onClose.
 */
export default function Dialog(props) {
    const titleId = createUniqueId();
    let panel;
    let previous = null;

    createEffect(
        () => props.open,
        open => {
            if (open) {
                previous = document.activeElement;
                queueMicrotask(() => panel?.focus());
            } else if (previous) {
                previous.focus?.();
                previous = null;
            }
        },
    );

    const onKeyDown = e => {
        if (e.key === 'Escape') {
            e.stopPropagation();
            props.onClose?.();
        }
    };

    return (
        <Show when={props.open}>
            <div class={styles.root} data-placement={props.placement ?? 'center'} data-modal={props.modal ? '' : undefined}>
                <div class={styles.scrim} data-testid="dialog-scrim" onClick={() => props.onClose?.()}/>
                <div
                    ref={el => (panel = el)}
                    class={styles.panel}
                    role="dialog"
                    aria-modal={props.modal ? 'true' : undefined}
                    aria-labelledby={props.title ? titleId : undefined}
                    tabindex="-1"
                    onKeyDown={onKeyDown}
                >
                    <Show when={props.placement === 'bottom'}>
                        <div class={styles.handle} aria-hidden="true"/>
                    </Show>
                    <Show when={props.title}>
                        <h2 id={titleId} class={styles.title}>{props.title}</h2>
                    </Show>
                    <div class={styles.body}>{props.children}</div>
                    <Show when={props.footer}>
                        <div class={styles.footer}>{props.footer}</div>
                    </Show>
                </div>
            </div>
        </Show>
    );
}
