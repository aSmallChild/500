import {For, Show, createMemo} from 'solid-js';
import {MAX_PLAYERS, MIN_PLAYERS, positionOf, seatsRelativeToMe} from './seats.js';
import styles from './TrickArea.module.css';

/**
 * Positions each play at its seat's spot, pulled toward the centre. It holds no card logic:
 * the caller renders the card through `renderPlay`.
 * Props:
 *   players     [{id, name}] in turn order (2 to 6)
 *   meId        id of the local player (spectators: the viewpoint id, or nothing)
 *   plays       [{playerId, ...anything}] in play order
 *   renderPlay  (play) => JSX, the card; the owner name label is added here
 *   leaderId    id of the player to lead, shown in the empty state
 *   winnerId    id of the player whose play gets the win ring
 *   children    overlay slot (e.g. a revealed card or a popover)
 */
export default function TrickArea(props) {
    const spots = createMemo(() => {
        const players = props.players ?? [];
        const me = Math.max(positionOf(players, props.meId), 0);
        const byId = new Map();
        if (players.length >= MIN_PLAYERS && players.length <= MAX_PLAYERS) seatsRelativeToMe(players.length, me).forEach(seat => byId.set(players[seat.position].id, seat));
        return byId;
    });
    const nameOf = id => (props.players ?? []).find(p => p.id === id)?.name ?? '';
    const leaderName = () => nameOf(props.leaderId);

    return (
        <div class={styles.area} role="group" aria-label="Current trick">
            <Show when={(props.plays ?? []).length === 0}>
                <p class={styles.empty}>{leaderName() ? `Waiting for ${leaderName()} to lead` : ''}</p>
            </Show>
            <For each={props.plays ?? []} keyed={p => p.playerId}>
                {play => (
                    <div
                        class={styles.play}
                        data-win={play().playerId === props.winnerId ? '' : undefined}
                        style={{
                            left: `${(spots().get(play().playerId)?.trick.x ?? 0.5) * 100}%`,
                            top: `${(spots().get(play().playerId)?.trick.y ?? 0.5) * 100}%`,
                        }}
                    >
                        {props.renderPlay?.(play())}
                        <span class={styles.owner}>{nameOf(play().playerId)}</span>
                    </div>
                )}
            </For>
            {props.children}
        </div>
    );
}
