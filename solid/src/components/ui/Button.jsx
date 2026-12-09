import {createUniqueId} from 'solid-js';
import styles from './Button.module.css';

/**
 * Props: variant ('primary'|'secondary'|'danger'|'ghost'), size ('md'|'lg'), disabled,
 * disabledReason (string, exposed via aria-describedby), loading, icon (JSX), pressed (boolean),
 * type, onClick, children (label).
 */
export default function Button(props) {
    const reasonId = createUniqueId();
    const inert = () => props.disabled || props.loading;
    const onClick = e => {
        if (inert()) {
            e.preventDefault();
            return;
        }
        props.onClick?.(e);
    };
    return (
        <>
            <button
                type={props.type ?? 'button'}
                class={styles.button}
                data-variant={props.variant ?? 'secondary'}
                data-size={props.size ?? 'md'}
                data-loading={props.loading ? '' : undefined}
                aria-disabled={inert() ? 'true' : undefined}
                aria-busy={props.loading ? 'true' : undefined}
                aria-pressed={props.pressed === undefined ? undefined : String(props.pressed)}
                aria-describedby={props.disabled && props.disabledReason ? reasonId : undefined}
                onClick={onClick}
            >
                {props.icon ? <span class={styles.icon} aria-hidden="true">{props.icon}</span> : null}
                <span>{props.children}</span>
            </button>
            {props.disabled && props.disabledReason
                ? <span id={reasonId} class="visually-hidden">{props.disabledReason}</span>
                : null}
        </>
    );
}
