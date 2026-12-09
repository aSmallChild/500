import PlayerChip from './PlayerChip.jsx';
import styles from './Seat.module.css';

/**
 * A seat on the table rim. Renders an <li>, so put it inside a <ul>.
 * Props: player ({name, team?, connections?, isReady?, isAdmin?}), slot (name from seats.js),
 * variant ('full'|'compact'|'local'), isTurn, isDeclarer, trailing (text), style (position, e.g. from Table),
 * children (subtitle line, e.g. card count or tricks won).
 */
export default function Seat(props) {
    return (
        <li
            class={styles.seat}
            style={props.style}
            data-slot={props.slot}
            data-variant={props.variant ?? 'full'}
            data-turn={props.isTurn ? '' : undefined}
        >
            <PlayerChip
                name={props.player.name}
                team={props.player.team}
                connections={props.player.connections}
                isReady={props.player.isReady}
                isAdmin={props.player.isAdmin}
                isDeclarer={props.isDeclarer}
                isTurn={props.isTurn}
                compact={props.variant === 'compact'}
                trailing={props.trailing}
            />
            {props.children ? <div class={styles.sub}>{props.children}</div> : null}
            {props.isTurn ? <span class={styles.marker} aria-hidden="true">◀</span> : null}
        </li>
    );
}
