import {createMemo, For, Show} from 'solid-js';

/** Placeholder scoreboard (ported from Scores.vue). Scores are indexed by player position. */
export default function Scores(props) {
    const rows = createMemo(() => {
        if (!props.scores) return [];
        return props.scores
            .map((score, i) => ({
                name: props.players[i]?.name ?? `Player ${i}`,
                score,
                roundScore: props.roundScores?.[i] ?? 0,
            }))
            .sort((a, b) => b.score - a.score);
    });
    const sign = n => (n > 0 ? '+' : '') + n;
    const scoreClass = n => 'score' + (n > 0 ? '-positive' : n < 0 ? '-negative' : '');
    return (
        <Show when={rows().length}>
            <div class="scores">
                Scores:
                <ol>
                    <For each={rows()}>
                        {row => (
                            <li>
                                {row.name} <span class={scoreClass(row.score)}>{row.score}</span>
                                <Show when={row.roundScore}> (<span class={scoreClass(row.roundScore)}>{sign(row.roundScore)}</span>)</Show>
                            </li>
                        )}
                    </For>
                </ol>
            </div>
        </Show>
    );
}
