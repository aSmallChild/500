import {Show} from 'solid-js';
import styles from './PlayerChip.module.css';

const TEAM_SHAPE = {A: '●', B: '■', C: '▲'};

export function initials(name) {
    const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '?';
    if (words.length === 1) return Array.from(words[0]).slice(0, 2).join('').toUpperCase();
    return (Array.from(words[0])[0] + Array.from(words[words.length - 1])[0]).toUpperCase();
}

/** Accessible name, e.g. "Cy, declarer, team A, offline, bid 7 hearts". */
export function chipLabel(props) {
    const parts = [props.name];
    if (props.isDeclarer) parts.push('declarer');
    if (props.team) parts.push(`team ${props.team}`);
    if (props.isAdmin) parts.push('host');
    if (props.isReady) parts.push('ready');
    parts.push((props.connections ?? 1) > 0 ? 'online' : 'offline');
    if (props.trailing) parts.push(props.trailing);
    return parts.join(', ');
}

/**
 * Props: name, team ('A'|'B'|'C'|null), isDeclarer, connections (number, 0 = offline, default 1),
 * isTurn, isReady, isAdmin, compact, trailing (short text such as "Pass" or "7♥ 200").
 */
export default function PlayerChip(props) {
    const online = () => (props.connections ?? 1) > 0;
    const name = () => {
        const n = props.name ?? '';
        return props.compact && Array.from(n).length > 6 ? Array.from(n).slice(0, 6).join('') + '…' : n;
    };
    return (
        <div
            class={styles.chip}
            data-compact={props.compact ? '' : undefined}
            data-turn={props.isTurn ? '' : undefined}
            data-offline={online() ? undefined : ''}
            role="group"
            aria-label={chipLabel(props)}
        >
            <span class={styles.avatar} aria-hidden="true">{initials(props.name)}</span>
            <span class={styles.text} aria-hidden="true">
                <span class={styles.name} title={props.name}>{name()}</span>
                <span class={styles.badges}>
                    <Show when={props.team}>
                        <span class={styles.team} data-team={props.team}>{TEAM_SHAPE[props.team] ?? ''}{props.team}</span>
                    </Show>
                    <Show when={props.isDeclarer}><span class={styles.declarer}>▲</span></Show>
                    <span class={styles.presence} data-online={online() ? '' : undefined}>
                        {online() ? '●' : '○'}
                        <Show when={!props.compact}>{online() ? ' online' : ' offline'}</Show>
                    </span>
                    <Show when={(props.connections ?? 1) > 1}><span>×{props.connections}</span></Show>
                    <Show when={props.isAdmin && !props.compact}><span>host</span></Show>
                    <Show when={props.isReady}><span class={styles.ready}>✓ Ready</span></Show>
                </span>
                <Show when={props.trailing}>
                    <span class={styles.trailing}>{props.trailing}</span>
                </Show>
            </span>
        </div>
    );
}
