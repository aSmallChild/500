import {Show, createEffect, createMemo, createSignal, untrack} from 'solid-js';
import {GameEvents} from 'lib/game/GameEvents.js';
import isFollowingSuit from 'lib/game/rules/followSuit.js';
import {getCardSuit} from 'lib/game/rules/cardValue.js';
import {useGame} from '../state/GameProvider.jsx';
import {useStageMounted} from '../state/useStageMounted.js';
import Scores from '../components/Scores.jsx';
import Table from '../components/table/Table.jsx';
import TrickArea from '../components/table/TrickArea.jsx';
import TurnBanner from '../components/table/TurnBanner.jsx';
import Hand from '../components/cards/Hand.jsx';
import Card from '../components/cards/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Dialog from '../components/ui/Dialog.jsx';
import ConfirmPlay from '../components/round/ConfirmPlay.jsx';
import PenaltyBanner from '../components/round/PenaltyBanner.jsx';
import LastTrick from '../components/round/LastTrick.jsx';
import styles from './Round.module.css';

/**
 * The play stage. Illegal and out-of-turn plays are never blocked here: the card is sent after a confirm step and the
 * server answers with `reveal_card` (kept in `state.reveal`), leaves the card in the hand and keeps the turn open.
 *
 * Workarounds for things the store does not provide:
 *  - The server does not resend `current_trick` after a trick completes, so `currentTrick` keeps the finished trick
 *    until the next card. It is detected by comparing with the last of `pastTricks` and shown with its winner.
 *  - `state.reveal` is never cleared by the reducer. A reveal stays visible until the trick, the turn or the number
 *    of tricks changes, which is when the server moves play on.
 */
export default function Round() {
    const game = useGame();
    const {state} = game;
    useStageMounted();

    const [selectedId, setSelectedId] = createSignal(null);
    const [pending, setPending] = createSignal(null); // Card awaiting the "play anyway" confirmation
    const [showLast, setShowLast] = createSignal(false);
    const [showScores, setShowScores] = createSignal(false);

    const players = createMemo(() => state.players.filter(p => p.position !== null).sort((a, b) => a.position - b.position));
    const nameOf = position => game.playerAt(position)?.name ?? `Player ${position}`;
    const idOf = position => game.playerAt(position)?.id;
    const declarer = () => game.playerAt(state.winningBidderPosition);
    const trump = () => state.winningBid?.trumps ?? null;
    const hand = () => state.hand ?? [];
    const lastTrick = () => state.pastTricks.at(-1);

    const trickDone = createMemo(() => {
        const last = lastTrick();
        const current = state.currentTrick;
        return !!last && current.length > 0 && last.cardsPlayed.length === current.length
            && last.cardsPlayed.every((play, i) => play.position === current[i].position && play.card.id === current[i].card.id);
    });
    const activePlays = () => (trickDone() ? [] : state.currentTrick);

    const legal = createMemo(() => {
        if (!game.isMyTurn() || !state.hand) return null;
        const cards = [...state.hand];
        const played = activePlays().map(play => [play.card, play.position]);
        return new Set(cards.filter(card => isFollowingSuit(card, cards, played, state.pastTricks, trump())).map(card => card.id));
    });
    const leadSuit = () => {
        const first = activePlays()[0];
        return first ? getCardSuit(first.card, trump()) : null;
    };
    const hint = () => {
        if (!game.isMyTurn()) return undefined;
        return leadSuit() ? `Follow ${leadSuit().symbol}` : 'Lead any card';
    };
    const reasonFor = () => (game.isMyTurn() ? `Must follow suit${leadSuit() ? ` (${leadSuit().symbol})` : ''}.` : 'It is not your turn.');

    // Reveal handling: see the comment on the component.
    const progress = () => [state.currentTrick.map(play => play.card.id).join(','), state.pastTricks.length, state.playerTurn].join('|');
    const [seen, setSeen] = createSignal(null);
    createEffect(
        () => state.reveal,
        reveal => {
            setSeen(reveal ? {reveal, progress: untrack(progress)} : null);
        },
    );
    const reveal = () => (seen() && seen().reveal === state.reveal && seen().progress === progress() ? state.reveal : null);
    const myReveal = () => (reveal() && reveal().playerPosition === game.me().position ? reveal() : null);
    const otherError = () => (state.error && !myReveal() ? state.error : '');

    const selectedCard = () => hand().find(card => card.id === selectedId()) ?? null;

    const send = card => {
        game.stageAction(GameEvents.PLAY_CARD, {card: card.toString(), from: 'hand'});
        setSelectedId(null);
        setPending(null);
    };
    const play = card => {
        if (legal()?.has(card.id)) send(card);
        else setPending(card);
    };

    const tricksWon = () => {
        const team = new Set([state.winningBidderPosition, declarer()?.partner].filter(position => position !== undefined && position !== null));
        return state.pastTricks.filter(trick => team.has(trick.winnerPosition)).length;
    };
    const tricksWonBy = position => state.pastTricks.filter(trick => trick.winnerPosition === position).length;

    const turnKind = () => {
        if (state.playerTurn === null) return 'info';
        if (game.isMyTurn()) return 'yourTurn';
        return game.playerAt(state.playerTurn)?.connections ? 'otherTurn' : 'waitingOffline';
    };

    return (
        <div class={styles.round}>
            <header class={styles.hud}>
                <Show when={state.winningBid}>
                    {bid => (
                        <p class={styles.contract} data-testid="contract">
                            <span class={styles.bid}>{bid().getName()}</span>
                            <span> · {bid().points}</span>
                            <span> · {declarer()?.name}</span>
                            <Show when={bid().tricks}>
                                <span> · {tricksWon()}/{bid().tricks} tricks</span>
                            </Show>
                            <Show when={trump()}>
                                {suit => <span class={styles.trump} aria-label={`Trumps: ${suit().name}`}>{suit().symbol}</span>}
                            </Show>
                        </p>
                    )}
                </Show>
                <span class={styles.hudActions}>
                    <Button size="md" onClick={() => setShowLast(true)}>Last trick</Button>
                    <Button size="md" onClick={() => setShowScores(true)}>Scores</Button>
                </span>
            </header>

            <TurnBanner kind={turnKind()} playerName={nameOf(state.playerTurn)} hint={hint()}>
                {turnKind() === 'info' ? (state.pastTricks.length ? 'Round over' : 'Waiting for the round to start') : undefined}
            </TurnBanner>

            <div class={styles.tableWrap}>
                <Table
                    players={players()}
                    meId={game.me().id}
                    currentPlayerId={idOf(state.playerTurn)}
                    declarerId={declarer()?.id}
                    seatSubtitle={player => `${tricksWonBy(player.position)} ${tricksWonBy(player.position) === 1 ? 'trick' : 'tricks'}`}
                    dock={(
                        <div class={styles.dock}>
                            <Show when={myReveal()}>
                                <PenaltyBanner kind="mine" message={state.error || myReveal().message}/>
                            </Show>
                            <Show when={otherError()}>
                                <p class={styles.error} role="alert">{otherError()}</p>
                            </Show>
                            <Show when={state.hand} fallback={<p class={styles.muted}>You are watching this round.</p>}>
                                <div class={styles.handZone}>
                                    <Hand
                                        cards={hand()}
                                        legal={legal()}
                                        selected={selectedId()}
                                        revealed={myReveal()?.card.id ?? null}
                                        trump={trump()}
                                        illegalReason={() => reasonFor()}
                                        onSelect={card => setSelectedId(card.id)}
                                        onDeselect={() => setSelectedId(null)}
                                        onPlay={play}
                                    />
                                </div>
                                <Show when={selectedCard()}>
                                    {card => (
                                        <Button variant={legal()?.has(card().id) ? 'primary' : 'danger'} size="lg" onClick={() => play(card())}>
                                            Play {card().getName()}
                                        </Button>
                                    )}
                                </Show>
                            </Show>
                        </div>
                    )}
                >
                    <div data-drop-zone class={styles.dropZone}>
                        <TrickArea
                            players={players()}
                            meId={game.me().id}
                            plays={state.currentTrick.map(entry => ({playerId: idOf(entry.position), card: entry.card, position: entry.position}))}
                            leaderId={idOf(state.playerTurn)}
                            winnerId={trickDone() ? idOf(lastTrick().winnerPosition) : undefined}
                            renderPlay={entry => <Card card={entry.card} size="trick" state={trickDone() && entry.position === lastTrick().winnerPosition ? 'winning' : 'normal'}/>}
                        >
                            <Show when={reveal()}>
                                {shown => (
                                    <div class={styles.revealed} data-testid="revealed">
                                        <Card card={shown().card} size="trick" state="revealed"/>
                                        <PenaltyBanner kind="other" message={shown().message}/>
                                    </div>
                                )}
                            </Show>
                        </TrickArea>
                    </div>
                </Table>
            </div>

            <Show when={pending()}>
                {card => <ConfirmPlay card={card()} reason={reasonFor()} onConfirm={() => send(card())} onCancel={() => setPending(null)}/>}
            </Show>
            <Dialog open={showLast()} modal title="Last trick" onClose={() => setShowLast(false)}>
                <LastTrick trick={lastTrick()} nameOf={nameOf}/>
            </Dialog>
            <Dialog open={showScores()} modal title="Scores" onClose={() => setShowScores(false)}>
                <Scores players={state.players} scores={state.scores} roundScores={state.roundScores}/>
            </Dialog>
        </div>
    );
}
