import {createMemo, For, Show} from 'solid-js';
import {useGame} from '../state/GameProvider.jsx';
import Dialog from '../components/ui/Dialog.jsx';
import Button from '../components/ui/Button.jsx';
import {ScoreBoard} from '../components/scores/index.js';
import {buildScoreRows, signed, sortByTotal} from '../components/scores/scoreRows.js';
import styles from './RoundSummary.module.css';

/** Did the declaring side make its contract? Misère and ordinary bids both pay positive points when made. */
export function contractMade(rows) {
    const declaring = rows.find(row => row.isDeclaringSide);
    return !!declaring && declaring.roundDelta > 0;
}

/** True on phone-sized screens, where the design wants a bottom sheet instead of a centred dialog. */
function sheetPlacement() {
    return typeof window !== 'undefined' && window.matchMedia?.('(max-width: 599px)').matches ? 'bottom' : 'center';
}

/**
 * Non-modal summary of the round that just ended. Reads `state.roundSummary`, which the reducer filled from the
 * round-end messages before the stage changed, so it works while Bidding is already on screen.
 * Props: open, onClose (Continue, Esc, scrim), myTurnToBid (shows a "Your turn to bid" button that closes it).
 */
export default function RoundSummary(props) {
    const game = useGame();
    const summary = () => game.state.roundSummary;
    const players = () => game.state.players;

    const rows = createMemo(() => {
        const s = summary();
        if (!s) return [];
        return sortByTotal(buildScoreRows({
            players: players(),
            scores: s.scores,
            roundScores: s.roundScores,
            pastTricks: s.pastTricks,
            declarerPosition: s.declarerPosition,
        }));
    });
    const declarerName = () => game.playerAt(summary()?.declarerPosition)?.name ?? 'Declarer';
    const declaring = () => rows().find(row => row.isDeclaringSide);
    const made = () => contractMade(rows());
    const nameAt = position => game.playerAt(position)?.name ?? `Player ${position}`;

    return (
        <Dialog open={!!props.open && !!summary()} placement={sheetPlacement()} title={`Round ${summary()?.round ?? ''} result`} onClose={props.onClose}
                footer={<Button variant="primary" size="lg" onClick={props.onClose}>Continue</Button>}>
            <Show when={summary()}>
                {s => (
                    <div class={styles.summary}>
                        <p class={styles.verdict} data-made={made() ? '' : undefined} role="status">
                            {made() ? '✔ Contract made' : '✖ Contract failed'}
                        </p>
                        <p class={styles.contract}>
                            {declarerName()} bid {s().bid.name} ({s().bid.points})
                            <Show when={declaring()}>
                                {side => <>, won {side().tricksWon}{s().bid.special ? '' : `, needed ${s().bid.tricks}`}, {signed(made() ? s().bid.points : -s().bid.points)}</>}
                            </Show>
                        </p>
                        <ScoreBoard rows={rows()} target={s().target} pegLimit={s().pegLimit} variant="sheet"/>
                        <Show when={props.myTurnToBid}>
                            <Button variant="secondary" onClick={props.onClose}>Your turn to bid</Button>
                        </Show>
                        <details class={styles.tricks}>
                            <summary>Review tricks</summary>
                            <ol>
                                <For each={s().pastTricks}>
                                    {trick => (
                                        <li>
                                            <span>{nameAt(trick.winnerPosition)} won with {trick.winningCard.toString()}: </span>
                                            {trick.cardsPlayed.map(({card, position}) => `${nameAt(position)} ${card.toString()}`).join(', ')}
                                        </li>
                                    )}
                                </For>
                            </ol>
                        </details>
                    </div>
                )}
            </Show>
        </Dialog>
    );
}
