import {createMemo, For, Show} from 'solid-js';
import {useGame} from '../state/GameProvider.jsx';
import {useStageMounted} from '../state/useStageMounted.js';
import Button from '../components/ui/Button.jsx';
import {ScoreBoard} from '../components/scores/index.js';
import {buildScoreRows, signed, sortByTotal, teamNames} from '../components/scores/scoreRows.js';
import styles from './GameOver.module.css';

/** "Cy and You win" / "Cy wins". The server's winner is one player, so add their partner. */
export function winnerNames(winners, myUserId) {
    const names = winners.map(player => (player.userId === myUserId ? 'You' : player.name));
    if (names.length === 0) return '';
    const verb = names.length === 1 && names[0] !== 'You' ? 'wins' : 'win';
    return `${names.join(' and ')} ${verb}`;
}

/**
 * Full-screen game over view, shown after the Lobby reports a winner. Uses the final round snapshot when there is
 * one (live game) and falls back to `state.scores` after a reconnect.
 * Props: onBackToLobby, onLeave.
 */
export default function GameOver(props) {
    const game = useGame();
    const {state} = game;
    useStageMounted(); // the Lobby is not on screen, so ask the server for `winner` and the totals ourselves

    const summary = () => state.roundSummary;
    const scores = () => state.scores ?? summary()?.scores;
    const rows = createMemo(() => sortByTotal(buildScoreRows({
        players: state.players,
        scores: scores(),
        roundScores: summary()?.roundScores,
        pastTricks: summary()?.pastTricks,
        declarerPosition: summary()?.declarerPosition ?? null,
    })));
    const winners = createMemo(() => {
        const winner = state.winner ? game.playerAt(state.winner.position) ?? state.winner : null;
        if (winner) {
            const partner = Number.isInteger(winner.partner) ? game.playerAt(winner.partner) : null;
            return partner ? [winner, partner] : [winner];
        }
        return rows()[0]?.players ?? []; // the Lobby has not sent `winner` yet: best row
    });
    const target = () => summary()?.target ?? state.deckConfig?.targetScore ?? 500;
    const iAmWinner = () => winners().some(player => player.userId === state.userId);

    return (
        <section class={styles.gameOver} aria-labelledby="game-over-title">
            <h1 id="game-over-title" class={styles.title}>Game over</h1>
            <p class={styles.winner} data-me={iAmWinner() ? '' : undefined} role="status">🏆 {winnerNames(winners(), state.userId)}</p>
            <ScoreBoard rows={rows()} target={target()} showTricks={false} variant="sheet"/>
            <Show when={state.roundHistory.length}>
                <details class={styles.history}>
                    <summary>Rounds</summary>
                    <table>
                        <thead>
                            <tr>
                                <th scope="col">Round</th>
                                <For each={rows()} keyed={row => row.teamKey}>{row => <th scope="col">{row().team ?? teamNames(row())}</th>}</For>
                            </tr>
                        </thead>
                        <tbody>
                            <For each={state.roundHistory} keyed={entry => entry.round}>
                                {entry => (
                                    <tr>
                                        <th scope="row">{entry().round}</th>
                                        <For each={rows()} keyed={row => row.teamKey}>
                                            {row => <td>{signed(entry().deltas[row().players[0].position] ?? 0)}</td>}
                                        </For>
                                    </tr>
                                )}
                            </For>
                        </tbody>
                    </table>
                </details>
            </Show>
            <div class={styles.actions}>
                <Button variant="primary" size="lg" onClick={props.onBackToLobby}>Back to lobby</Button>
                <Button variant="secondary" size="lg" onClick={props.onLeave}>Leave</Button>
            </div>
        </section>
    );
}
