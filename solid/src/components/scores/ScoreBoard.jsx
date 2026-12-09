import {createMemo, For, Show} from 'solid-js';
import {signed, teamNames} from './scoreRows.js';
import styles from './ScoreBoard.module.css';

const TEAM_SHAPE = {A: '●', B: '■', C: '▲'};
const clampPercent = (value, target) => (target > 0 ? Math.max(0, Math.min(100, (value / target) * 100)) : 0);
const tone = n => (n > 0 ? styles.positive : n < 0 ? styles.negative : '');

/**
 * Props: rows (ScoreRow[], see scoreRows.js), target (points to win), pegLimit (points, opponents stop here),
 * variant ('sheet' | 'panel' | 'chip'), myTeamKey (chip variant: which row is "mine"), showTricks (default true).
 * Rows keep the order they are given in. Sort before passing them if you want a ranking.
 */
export default function ScoreBoard(props) {
    const variant = () => props.variant ?? 'panel';
    const chipRows = createMemo(() => {
        const rows = props.rows ?? [];
        const mine = rows.find(row => row.teamKey === props.myTeamKey) ?? rows[0];
        const best = rows.filter(row => row !== mine).reduce((a, b) => (!a || b.total > a.total ? b : a), null);
        return [mine, best].filter(Boolean);
    });

    return (
        <Show
            when={variant() !== 'chip'}
            fallback={
                <div class={styles.chip} role="group" aria-label="Scores">
                    <For each={chipRows()} keyed={row => row.teamKey}>
                        {row => <span>{row().team ? `Team ${row().team}` : teamNames(row())} <b>{row().total}</b></span>}
                    </For>
                </div>
            }
        >
            <div class={styles.board} data-variant={variant()}>
                <table class={styles.table}>
                    <caption class="visually-hidden">Scores, first to {props.target} wins</caption>
                    <thead>
                        <tr>
                            <th scope="col">Team</th>
                            <Show when={props.showTricks !== false}><th scope="col" class={styles.num}>Tricks</th></Show>
                            <th scope="col" class={styles.num}>Round</th>
                            <th scope="col" class={styles.num}>Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        <For each={props.rows} keyed={row => row.teamKey}>
                            {row => (
                                <tr data-declaring={row().isDeclaringSide ? '' : undefined}>
                                    <th scope="row">
                                        <Show when={row().team}>
                                            <span class={styles.team} data-team={row().team}>{TEAM_SHAPE[row().team] ?? ''}{row().team} </span>
                                        </Show>
                                        <span>{teamNames(row())}</span>
                                        <Show when={row().isDeclaringSide}>
                                            {' '}<span title="Declaring side" aria-label="declaring side">▲</span>
                                        </Show>
                                        <Show when={props.target}>
                                            <div
                                                class={styles.bar}
                                                role="progressbar"
                                                aria-label={`${teamNames(row())} progress`}
                                                aria-valuemin="0"
                                                aria-valuemax={props.target}
                                                aria-valuenow={Math.max(0, row().total)}
                                            >
                                                <div class={styles.fill} style={{width: `${clampPercent(row().total, props.target)}%`}}/>
                                                <Show when={props.pegLimit}>
                                                    <div class={styles.peg} style={{left: `${clampPercent(props.pegLimit, props.target)}%`}}/>
                                                </Show>
                                            </div>
                                        </Show>
                                    </th>
                                    <Show when={props.showTricks !== false}><td class={styles.num}>{row().tricksWon}</td></Show>
                                    <td class={`${styles.num} ${tone(row().roundDelta)}`}>{signed(row().roundDelta)}</td>
                                    <td class={`${styles.num} ${styles.total}`}>{row().total}</td>
                                </tr>
                            )}
                        </For>
                    </tbody>
                </table>
                <Show when={props.pegLimit}>
                    <p class={styles.note}>Target {props.target}. Opponents stop scoring at {props.pegLimit}.</p>
                </Show>
            </div>
        </Show>
    );
}
