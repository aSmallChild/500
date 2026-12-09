import {For, Show, createMemo} from 'solid-js';
import Seat from './Seat.jsx';
import {MAX_PLAYERS, MIN_PLAYERS, positionOf, seatsRelativeToMe} from './seats.js';
import styles from './Table.module.css';

/**
 * Table shell: the playing surface with opponents on the rim, a centre slot and a dock for the local player.
 * Props:
 *   players          [{id, name, team?, connections?, isReady?, isAdmin?}] in turn order (2 to 6)
 *   meId             id of the local player; spectators pass nothing (or a viewpoint id)
 *   currentPlayerId  id of the player to act
 *   declarerId       id of the declarer, or null
 *   seatTrailing     (player) => text, optional, shown in the chip (a bid, "Pass")
 *   seatSubtitle     (player) => JSX, optional, shown under the chip (card count, tricks)
 *   dock             JSX for the local player's area (hand, action bar)
 *   children         JSX for the centre (TrickArea, BidPanel, summary)
 * Opponents are placed with seatsRelativeToMe(). The local seat is not on the rim; it is the dock.
 */
export default function Table(props) {
    const seats = createMemo(() => {
        const players = props.players ?? [];
        if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) return [];
        const me = Math.max(positionOf(players, props.meId), 0);
        return seatsRelativeToMe(players.length, me).map(seat => ({...seat, player: players[seat.position]}));
    });
    const opponents = () => seats().filter(s => s.rel > 0);
    const me = () => seats()[0];

    return (
        <section class={styles.table} aria-label="Table">
            <div class={styles.center}>
                <ul class={styles.rim} aria-label="Players">
                <For each={opponents()} keyed={s => s.player.id}>
                    {seat => (
                        <Seat
                            player={seat().player}
                            slot={seat().slot}
                            style={{left: `clamp(74px, ${seat().x * 100}%, calc(100% - 74px))`, top: seat().y < 0.45 ? `max(34px, ${(seat().y - 0.2) * 100}%)` : `${seat().y * 100}%`}}
                            isTurn={seat().player.id === props.currentPlayerId}
                            isDeclarer={seat().player.id === props.declarerId}
                            trailing={props.seatTrailing?.(seat().player)}
                        >
                            {props.seatSubtitle?.(seat().player)}
                        </Seat>
                    )}
                </For>
            </ul>
                {props.children}
            </div>
            <div class={styles.dock}>
                <Show when={me()}>
                <ul class={styles.local} aria-label="You">
                    <Seat
                        player={me().player}
                        slot="B"
                        variant="local"
                        isTurn={me().player.id === props.currentPlayerId}
                        isDeclarer={me().player.id === props.declarerId}
                        trailing={props.seatTrailing?.(me().player)}
                    >
                        {props.seatSubtitle?.(me().player)}
                    </Seat>
                </ul>
                </Show>
                {props.dock}
            </div>
        </section>
    );
}
