import {Show, createMemo, createSignal} from 'solid-js';
import {useGame} from '../state/GameProvider.jsx';
import {useStageMounted} from '../state/useStageMounted.js';
import Hand from '../components/cards/Hand.jsx';
import Pile from '../components/cards/Pile.jsx';
import Button from '../components/ui/Button.jsx';
import styles from './Kitty.module.css';

/**
 * The declarer swaps cards with the kitty until the hand is back to `cardsPerHand`, then presses Done.
 * Everyone else sees a waiting state with a face-down kitty. Sizes come from the deck config, never constants.
 * Tap a card to select it, tap it again (or use the button) to move it to the other side.
 */
export default function Kitty() {
    const game = useGame();
    const {state} = game;
    useStageMounted();

    const [selected, setSelected] = createSignal(null); // {id, from: 'hand' | 'kitty'}

    const position = () => game.me().position;
    const isDeclarer = () => position() !== null && position() === state.winningBidderPosition;
    const declarerName = () => game.playerAt(state.winningBidderPosition)?.name ?? 'The declarer';
    const hand = () => state.hand ?? [];
    const kitty = () => state.kitty ?? [];
    const cardsPerHand = () => state.deckConfig?.cardsPerHand ?? null;
    const kittySize = () => state.deckConfig?.kittySize ?? kitty().length;
    // positive: cards still to put back, negative: cards still to take
    const excess = createMemo(() => (cardsPerHand() === null ? 0 : hand().length - cardsPerHand()));
    const canFinish = () => cardsPerHand() !== null && excess() === 0;

    const selectedIn = from => (selected()?.from === from ? selected().id : null);
    const selectedCard = () => {
        const s = selected();
        return s ? (s.from === 'kitty' ? kitty() : hand()).find(card => card.id === s.id) ?? null : null;
    };

    const move = (card, from) => {
        game.stageAction('move_card', {card: card.toString(), from});
        setSelected(null);
    };
    const takeAll = () => kitty().forEach(card => game.stageAction('move_card', {card: card.toString(), from: 'kitty'}));

    const status = () => {
        if (excess() > 0) return `Put back ${excess()} ${excess() === 1 ? 'card' : 'cards'} in the kitty`;
        if (excess() < 0) return `Take ${-excess()} more ${excess() === -1 ? 'card' : 'cards'} from the kitty`;
        return 'Ready to play';
    };

    return (
        <div class={styles.kitty}>
            <Show when={state.winningBid}>
                {bid => <h2 class={styles.title}>{declarerName()} leads with {bid().getName()} ({bid().points})</h2>}
            </Show>

            <Show
                when={isDeclarer()}
                fallback={(
                    <div class={styles.waiting} role="status">
                        <Pile count={kittySize()} size="hand" label="Kitty"/>
                        <p>{declarerName()} is choosing which cards to discard.</p>
                    </div>
                )}
            >
                <section class={styles.zone} aria-label="Kitty">
                    <h3>Kitty</h3>
                    <div class={styles.kittyZone}>
                        <Show when={kitty().length} fallback={<p class={styles.muted}>The kitty is empty.</p>}>
                            <Hand
                                cards={kitty()}
                                label={`Kitty, ${kitty().length} ${kitty().length === 1 ? 'card' : 'cards'}`}
                                selected={selectedIn('kitty')}
                                onSelect={card => setSelected({id: card.id, from: 'kitty'})}
                                onDeselect={() => setSelected(null)}
                                onPlay={card => move(card, 'kitty')}
                            />
                        </Show>
                    </div>
                </section>
            </Show>

            <section class={styles.zone} aria-label="Your hand">
                <h3>Your hand</h3>
                <div class={styles.handZone}>
                    <Show when={state.hand}>
                        <Hand
                            cards={hand()}
                            selected={selectedIn('hand')}
                            selectable={isDeclarer()}
                            onSelect={card => setSelected({id: card.id, from: 'hand'})}
                            onDeselect={() => setSelected(null)}
                            onPlay={card => move(card, 'hand')}
                        />
                    </Show>
                </div>
            </section>

            <Show when={isDeclarer()}>
                <div class={styles.actions}>
                    <p class={styles.status} role="status" data-ready={canFinish() ? '' : undefined} data-over={excess() !== 0 ? '' : undefined}>
                        {status()} ({hand().length}/{cardsPerHand()})
                    </p>
                    <Show when={selectedCard()}>
                        {card => (
                            <Button onClick={() => move(card(), selected().from)}>
                                {selected().from === 'kitty' ? `Take ${card().getName()}` : `Put ${card().getName()} in the kitty`}
                            </Button>
                        )}
                    </Show>
                    <Show when={kitty().length}>
                        <Button onClick={takeAll}>Take all</Button>
                    </Show>
                    <Button variant="primary" size="lg" disabled={!canFinish()} disabledReason={status()} onClick={() => game.stageAction('done')}>Done</Button>
                </div>
            </Show>

            <Show when={state.error}><p class={styles.error} role="alert">{state.error}</p></Show>
        </div>
    );
}
