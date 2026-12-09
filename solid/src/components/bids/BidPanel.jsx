import {For, Show, createMemo, createSignal} from 'solid-js';
import Button from '../ui/Button.jsx';
import {bidDisabledReason, buildBidOptions, isPass} from './bidOptions.js';
import styles from './BidPanel.module.css';

function SuitMark(props) {
    return (
        <>
            <svg class={styles.suit} data-color={props.suit.color} viewBox="-600 -600 1200 1200" aria-hidden="true" fill="currentColor">
                <use href={`#${props.suit.symbol}`}/>
            </svg>
            <span class="visually-hidden">{props.suit.name}</span>
        </>
    );
}

/**
 * Select-then-confirm bid chooser, built from the deck config only.
 * Props:
 *   config       DeckConfig (suits, trick range and special bids come from here)
 *   leadingBid   Bid | null
 *   iAmLeading   you hold the leading bid (Pass is disabled)
 *   isMyTurn     false makes the panel read-only and says whose turn it is
 *   hasSeenHand  disables the "before you look" bids
 *   waitingFor   name of the player to bid, shown when it is not your turn
 *   error        server message for the last rejected bid
 *   onSubmit(call)
 */
export default function BidPanel(props) {
    const options = createMemo(() => buildBidOptions(props.config));
    const ctx = () => ({leadingBid: props.leadingBid, iAmLeading: props.iAmLeading, hasSeenHand: props.hasSeenHand});
    const reason = bid => (props.isMyTurn ? bidDisabledReason(bid, ctx()) : '');
    const inert = bid => !props.isMyTurn || !!bidDisabledReason(bid, ctx());
    const [pickedCall, setPickedCall] = createSignal(null);
    // A pick that stopped being valid (someone outbid it) is ignored.
    const selected = createMemo(() => {
        const bid = pickedCall() ? options().byCall.get(pickedCall()) : null;
        return bid && !inert(bid) ? bid : null;
    });
    const pick = bid => {
        if (!inert(bid)) setPickedCall(bid.call);
    };
    const submit = () => {
        const bid = selected();
        if (!bid) return;
        props.onSubmit?.(bid.call);
        setPickedCall(null);
    };
    const label = () => {
        const bid = selected();
        if (!bid) return 'Choose a bid';
        return isPass(bid) ? 'Pass' : `Bid ${bid.getName()} · ${bid.points}`;
    };
    const cellLabel = (bid, column) => `${bid.tricks} ${column.name}, ${bid.points} points${reason(bid) ? `, unavailable: ${reason(bid)}` : ''}`;

    return (
        <section class={styles.panel} aria-label="Place a bid" data-waiting={props.isMyTurn ? undefined : ''}>
            <Show when={!props.isMyTurn}>
                <p class={styles.status} data-test="bid-waiting">
                    {props.waitingFor ? `Waiting for ${props.waitingFor}` : 'Waiting for the next bidder'}
                </p>
            </Show>
            <div class={styles.grid} style={{'--cols': options().columns.length}}>
                <span class={styles.corner}>Tricks</span>
                <For each={options().columns} keyed={column => column.key}>
                    {column => (
                        <span class={styles.head} data-test="bid-column">
                            <Show when={column().suit} fallback={<abbr title={column().name}>NT</abbr>}>
                                {suit => <SuitMark suit={suit()}/>}
                            </Show>
                        </span>
                    )}
                </For>
                <For each={options().rows} keyed={row => row.tricks}>
                    {row => (
                        <>
                            <span class={styles.rowHead}>{row().tricks}</span>
                            <For each={row().cells} keyed={cell => cell.column.key}>
                                {cell => (
                                    <Show when={cell().bid} fallback={<span/>}>
                                        {bid => (
                                            <button
                                                type="button"
                                                class={styles.cell}
                                                data-test="bid-cell"
                                                data-call={bid().call}
                                                aria-label={cellLabel(bid(), cell().column)}
                                                aria-pressed={selected()?.call === bid().call ? 'true' : 'false'}
                                                aria-disabled={inert(bid()) ? 'true' : undefined}
                                                title={reason(bid()) || undefined}
                                                onClick={() => pick(bid())}
                                            >{bid().points}</button>
                                        )}
                                    </Show>
                                )}
                            </For>
                        </>
                    )}
                </For>
            </div>
            <div class={styles.specials}>
                <For each={options().specials} keyed={bid => bid.call}>
                    {bid => (
                        <Button
                            variant="secondary"
                            pressed={selected()?.call === bid().call}
                            disabled={inert(bid())}
                            disabledReason={reason(bid())}
                            onClick={() => pick(bid())}
                        >
                            {bid().getName()}{isPass(bid()) ? '' : ` · ${bid().points}`}
                        </Button>
                    )}
                </For>
            </div>
            <Show when={props.error}>
                <p class={styles.error} role="alert" data-test="bid-error">{props.error}</p>
            </Show>
            <Button variant="primary" size="lg" disabled={!selected()} onClick={submit}>
                <span data-test="place-bid-button">{label()}</span>
            </Button>
        </section>
    );
}
