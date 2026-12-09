import {For, Show} from 'solid-js';
import {GameAction} from 'lib/game/GameAction.js';
import {useGame} from '../state/GameProvider.jsx';
import {useStageMounted} from '../state/useStageMounted.js';
import {BidPanel} from '../components/bids/index.js';
import {Card, Hand} from '../components/cards/index.js';
import PlayerChip from '../components/table/PlayerChip.jsx';
import Button from '../components/ui/Button.jsx';
import Scores from '../components/Scores.jsx';
import styles from './Bidding.module.css';

const bidText = bid => (bid.special ? bid.getName() : `${bid.getName()} · ${bid.points}`);

/** Bidding: bids so far, whose turn, your hand, the bid panel. Everything about bids comes from state.deckConfig. */
export default function Bidding() {
    const game = useGame();
    const {state} = game;
    useStageMounted();

    const myPosition = () => game.me().position;
    const isPlayer = () => myPosition() !== null && myPosition() !== undefined;
    const isMyTurn = () => isPlayer() && state.currentBidderPosition === myPosition();
    const iAmLeading = () => isPlayer() && state.highestBidderPosition === myPosition();
    const hasSeenHand = () => !!state.hand || (isPlayer() && state.seenHandPositions.includes(myPosition()));
    const canTakeKitty = () => iAmLeading() && isMyTurn();
    const lastBid = player => state.bids[player.position]?.at(-1);
    const nameAt = position => game.playerAt(position)?.name;
    const history = () => state.players.flatMap(player => (state.bids[player.position] ?? []).map(bid => ({player, bid})));
    const players = () => [...state.players].filter(player => player.position !== null).sort((a, b) => a.position - b.position);
    const cardCount = () => state.deckConfig?.cardsPerHand ?? 0;

    return (
        <div class={styles.bidding}>
            <header class={styles.status} aria-live="polite">
                <Show when={state.highestBid} fallback={<span class={styles.contract}>No bids yet</span>}>
                    {bid => (
                        <span class={styles.contract} data-test="leading-bid">
                            Leading: {nameAt(state.highestBidderPosition)} {bidText(bid())}
                        </span>
                    )}
                </Show>
                <span class={styles.turn} data-mine={isMyTurn() ? '' : undefined} data-test="turn">
                    {isMyTurn() ? 'Your turn to bid' : `Waiting for ${nameAt(state.currentBidderPosition) ?? 'the next bidder'}`}
                </span>
            </header>

            <ul class={styles.players} aria-label="Players" data-test="player-list">
                <For each={players()} keyed={player => player.id}>
                    {player => (
                        <li class={styles.player}>
                            <PlayerChip
                                name={player().name}
                                connections={player().connections}
                                isTurn={player().position === state.currentBidderPosition}
                                isDeclarer={player().position === state.highestBidderPosition}
                                trailing={lastBid(player()) ? bidText(lastBid(player())) : undefined}
                            />
                            <Show when={!state.seenHandPositions.includes(player().position)}>
                                <span class={styles.blind} title="Has not looked at their cards">Not looked</span>
                            </Show>
                        </li>
                    )}
                </For>
            </ul>
            <h2 class="visually-hidden" data-test="player-heading">Players ({state.players.length})</h2>

            <Show when={state.reveal}>
                {reveal => (
                    <div class={styles.reveal} role="status" data-test="reveal">
                        <Card card={reveal().card} size="trick" state="revealed"/>
                        <p>
                            <Show when={reveal().playerPosition !== null}><strong>{nameAt(reveal().playerPosition)}</strong>{' '}</Show>
                            {reveal().message}
                        </p>
                    </div>
                )}
            </Show>

            <Show when={isPlayer()}>
                <section class={styles.handArea} aria-label="Your hand">
                    <Show
                        when={state.hand}
                        fallback={
                            <div class={styles.back}>
                                <Show when={cardCount()}>
                                    <Card faceDown size="mini" label={`${cardCount()} face-down cards`}/>
                                    <span>{cardCount()} cards</span>
                                </Show>
                                <Button onClick={() => game.stageAction(GameAction.TAKE_HAND)}>Look at my cards</Button>
                            </div>
                        }
                    >
                        {hand => (
                            <div class={styles.hand}>
                                <Hand cards={hand()} selectable={false} trump={state.highestBid?.trumps ?? null}/>
                            </div>
                        )}
                    </Show>
                </section>
            </Show>

            <Show when={state.deckConfig && isPlayer()}>
                <BidPanel
                    config={state.deckConfig}
                    leadingBid={state.highestBid}
                    iAmLeading={iAmLeading()}
                    isMyTurn={isMyTurn()}
                    hasSeenHand={hasSeenHand()}
                    waitingFor={nameAt(state.currentBidderPosition)}
                    error={state.bidError}
                    onSubmit={call => game.stageAction(GameAction.PLACE_BID, call)}
                />
            </Show>

            <Show when={canTakeKitty()}>
                <div class={styles.kitty}>
                    <Button variant="primary" size="lg" onClick={() => game.stageAction(GameAction.TAKE_KITTY)}>Take kitty</Button>
                    <Show when={state.kittyError}><p class={styles.error} role="alert">{state.kittyError}</p></Show>
                </div>
            </Show>

            <section aria-label="Bid history">
                <h3>Bids</h3>
                <ol class={styles.history} data-test="bid-history">
                    <For each={history()}>
                        {entry => <li>{entry.player.name}: {bidText(entry.bid)}</li>}
                    </For>
                </ol>
            </section>

            <Scores players={state.players} scores={state.scores}/>
        </div>
    );
}
