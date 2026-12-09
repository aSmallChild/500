import {For, createMemo, createSignal, onSettled} from 'solid-js';
import Card from './Card.jsx';
import {groupStarts, sortHand} from './cardFace.js';
import {layoutHand, maxCardWidth, positionCards} from './layoutHand.js';
import styles from './Hand.module.css';

const DRAG_START = 8;          // px of movement before a press stops being a tap
const DRAG_UP_FRACTION = 0.35; // upward travel, as a fraction of card height, that detaches a card

const toSet = v => (v instanceof Set ? v : new Set(v == null ? [] : Array.isArray(v) ? v : [v]));

/**
 * A fanned, keyed hand. The client never blocks a play: `legal` is only a visual hint and `onPlay` always fires,
 * including for illegal or out-of-turn cards (the parent confirms, the server penalises).
 *
 * Props:
 *   cards         Card[]                      (keyed by card.id)
 *   faceDown      show backs (before "look")
 *   legal         Set|array of ids, or null for no highlighting. With it set, listed cards are "legal"
 *                 (when isMyTurn is not false) and every other card gets the soft illegal hatch
 *   isMyTurn      default true
 *   selectable    true | false | Set|array of ids that may be selected/played. false = read-only. Default true
 *   selected      id | ids[] | Set of selected card ids
 *   revealed      id of a card marked "revealed" after a penalty
 *   trump         Suit for sort order
 *   sortMode      'suit' (default) | 'manual' (use `cards` order)
 *   clickToPlay   a mouse click plays at once (touch always selects first)
 *   inert         ignore input (after sending play_card)
 *   illegalReason (card) => string  appended to the spoken label of non-legal cards
 *   label         listbox name, default "Your hand, N cards"
 *   availableSize {w, h}  override the measured size (tests, gallery)
 *   coarse        override the pointer-type detection
 *   cwMax         override the per-breakpoint max card width
 *   dropSelector  CSS selector of the drop zone for drag-to-play, default '[data-drop-zone]'
 *   onSelect(card)  onPlay(card)  onDeselect()  onPeek(card|null)  onDragChange(bool)
 */
export default function Hand(props) {
    let root;
    const [measured, setMeasured] = createSignal({w: 0, h: 0, vw: 1280, vh: 800, coarse: false});
    const [focusId, setFocusId] = createSignal(null);
    const [peek, setPeek] = createSignal(null);
    const [drag, setDrag] = createSignal(null); // {id, dx, dy}

    onSettled(() => {
        const read = () => setMeasured({
            w: root.clientWidth,
            h: root.clientHeight,
            vw: window.innerWidth,
            vh: window.innerHeight,
            coarse: !!window.matchMedia?.('(any-pointer: coarse)').matches,
        });
        read();
        if (typeof ResizeObserver === 'undefined') {
            window.addEventListener('resize', read);
            return () => window.removeEventListener('resize', read);
        }
        const observer = new ResizeObserver(read);
        observer.observe(root);
        return () => observer.disconnect();
    });

    const ordered = createMemo(() => (props.sortMode === 'manual' ? [...(props.cards ?? [])] : sortHand(props.cards ?? [], props.trump ?? null)));
    const starts = createMemo(() => groupStarts(ordered()));
    const size = () => props.availableSize ?? {w: measured().w, h: measured().h};
    const layout = createMemo(() => {
        const {w, h} = size();
        return layoutHand({
            W: w,
            H: h,
            n: ordered().length,
            coarse: props.coarse ?? measured().coarse,
            cwMax: props.cwMax ?? maxCardWidth(measured().vw, measured().vh),
            gaps: starts().filter(Boolean).length,
        });
    });
    const placed = createMemo(() => {
        const {positions, contentWidth} = positionCards(layout(), size().w, starts());
        const byId = new Map();
        ordered().forEach((card, i) => byId.set(card.id, {...positions[i], index: i}));
        return {byId, contentWidth};
    });

    const selectedIds = createMemo(() => toSet(props.selected));
    const legalIds = createMemo(() => (props.legal == null ? null : toSet(props.legal)));
    const selectableIds = createMemo(() => (props.selectable === true || props.selectable == null ? true : props.selectable === false ? false : toSet(props.selectable)));
    const canAct = card => !props.inert && selectableIds() !== false && (selectableIds() === true || selectableIds().has(card.id));
    const isLegal = card => legalIds()?.has(card.id) && props.isMyTurn !== false;

    const tabbable = () => {
        const f = focusId();
        if (f && ordered().some(c => c.id === f)) return f;
        return [...selectedIds()][0] ?? ordered()[0]?.id ?? null;
    };

    const stateOf = card => {
        const s = [];
        if (selectedIds().has(card.id)) s.push('selected');
        if (props.revealed === card.id) s.push('revealed');
        if (legalIds()) s.push(isLegal(card) ? 'legal' : 'illegal');
        if (selectableIds() !== true && !canAct(card) && !props.inert) s.push('disabled');
        if (drag()?.id === card.id) s.push('dragging');
        return s;
    };

    const labelOf = card => {
        const parts = [card.getName()];
        if (props.faceDown) return 'face-down card';
        if (legalIds()) parts.push(isLegal(card) ? 'playable' : props.illegalReason?.(card) ?? 'breaks the rules');
        if (props.revealed === card.id) parts.push('revealed');
        return parts.join(', ');
    };

    const activate = (card, pointerType = 'keyboard') => {
        if (!canAct(card)) return;
        setFocusId(card.id);
        if (selectedIds().has(card.id) || (props.clickToPlay && pointerType === 'mouse')) props.onPlay?.(card);
        else props.onSelect?.(card);
    };

    const itemEl = id => [...root.querySelectorAll('[data-card-id]')].find(el => el.dataset.cardId === id);
    const cardAt = (x, y) => {
        const el = document.elementFromPoint?.(x, y)?.closest?.('[data-card-id]');
        return el && root.contains(el) ? ordered().find(c => c.id === el.dataset.cardId) ?? null : null;
    };
    const focusCard = id => {
        setFocusId(id);
        itemEl(id)?.focus();
    };

    // One pointer path for mouse, touch and pen.
    let gesture = null;
    const endGesture = () => {
        gesture = null;
        setDrag(null);
        if (peek()) props.onPeek?.(null);
        setPeek(null);
    };

    const onPointerDown = (event, card) => {
        if (props.inert || (event.pointerType === 'mouse' && event.button !== 0)) return;
        gesture = {card, x0: event.clientX ?? 0, y0: event.clientY ?? 0, mode: 'pending', pointerType: event.pointerType || 'mouse'};
        event.currentTarget.setPointerCapture?.(event.pointerId);
    };

    const onPointerMove = event => {
        if (!gesture) return;
        const dx = (event.clientX ?? 0) - gesture.x0;
        const dy = (event.clientY ?? 0) - gesture.y0;
        if (gesture.mode === 'pending') {
            const ch = layout().ch || 1;
            if (-dy > Math.max(DRAG_START, DRAG_UP_FRACTION * ch) && -dy > Math.abs(dx) && canAct(gesture.card)) {
                gesture.mode = 'drag';
                props.onDragChange?.(true);
            } else if (Math.abs(dx) > DRAG_START && !layout().scroll && layout().perRow > 1) {
                gesture.mode = 'scrub';
            }
        }
        if (gesture.mode === 'drag') {
            setDrag({id: gesture.card.id, dx, dy});
        } else if (gesture.mode === 'scrub') {
            const under = cardAt(event.clientX, event.clientY);
            const id = under?.id ?? null;
            if (id !== peek()) {
                setPeek(id);
                props.onPeek?.(under);
            }
        }
    };

    const onPointerUp = event => {
        if (!gesture) return;
        const {card, mode, pointerType} = gesture;
        const peeked = peek() ? ordered().find(c => c.id === peek()) : null;
        if (mode === 'drag') {
            props.onDragChange?.(false);
            const zones = document.elementsFromPoint?.(event.clientX, event.clientY) ?? [];
            const selector = props.dropSelector ?? '[data-drop-zone]';
            if (zones.some(el => el.matches?.(selector)) && canAct(card)) props.onPlay?.(card);
        } else if (mode === 'scrub') {
            if (peeked && canAct(peeked) && !selectedIds().has(peeked.id)) {
                setFocusId(peeked.id);
                props.onSelect?.(peeked);
            }
        } else {
            activate(card, pointerType);
        }
        endGesture();
    };

    const onPointerCancel = () => {
        if (gesture?.mode === 'drag') props.onDragChange?.(false);
        endGesture();
    };

    const onKeyDown = (event, card) => {
        const list = ordered();
        const i = list.findIndex(c => c.id === card.id);
        const per = Math.max(layout().perRow, 1);
        const move = j => {
            event.preventDefault();
            if (list[j]) focusCard(list[j].id);
        };
        switch (event.key) {
            case 'ArrowRight': return move(Math.min(i + 1, list.length - 1));
            case 'ArrowLeft': return move(Math.max(i - 1, 0));
            case 'ArrowDown': return move(i + per < list.length ? i + per : i);
            case 'ArrowUp': return move(i - per >= 0 ? i - per : i);
            case 'Home': return move(0);
            case 'End': return move(list.length - 1);
            case 'Enter':
            case ' ':
                event.preventDefault();
                return activate(card, 'keyboard');
            case 'p':
            case 'P':
                event.preventDefault();
                return canAct(card) && props.onPlay?.(card);
            case 'Escape':
                if (selectedIds().size) {
                    event.preventDefault();
                    props.onDeselect?.();
                }
                return;
            default: {
                // Jump to the first card of a suit by its symbol from the deck config (H, D, C, S for the default deck).
                if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
                const target = list.find(c => c.suit?.symbol.toLowerCase() === event.key.toLowerCase());
                if (target) move(list.indexOf(target));
            }
        }
    };

    const rowsHeight = () => layout().height;
    const lifted = id => selectedIds().has(id) || peek() === id;

    return (
        <div
            ref={el => (root = el)}
            class={styles.hand}
            role="listbox"
            aria-label={props.label ?? `Your hand, ${ordered().length} ${ordered().length === 1 ? 'card' : 'cards'}`}
            aria-orientation="horizontal"
            aria-multiselectable={selectedIds().size > 1 ? 'true' : undefined}
            data-scroll={layout().scroll ? '' : undefined}
            data-rows={layout().rows}
            data-empty={ordered().length === 0 ? '' : undefined}
            style={{
                '--card-w': `${layout().cw}px`,
                '--strip': `${layout().strip}px`,
                '--rows': layout().rows,
            }}
        >
            <div class={styles.sizer} style={{width: `${placed().contentWidth}px`, height: `${rowsHeight()}px`}}>
                <For each={ordered()} keyed={card => card.id}>
                    {card => (
                        <div
                            class={styles.item}
                            role="option"
                            tabindex={tabbable() === card().id ? 0 : -1}
                            aria-selected={String(selectedIds().has(card().id))}
                            aria-label={labelOf(card())}
                            data-card-id={card().id}
                            data-flip-key={card().id}
                            data-lifted={lifted(card().id) ? '' : undefined}
                            data-dragging={drag()?.id === card().id ? '' : undefined}
                            data-actionable={canAct(card()) ? '' : undefined}
                            data-legal={legalIds() && isLegal(card()) ? '' : undefined}
                            style={{
                                '--x': `${placed().byId.get(card().id)?.x ?? 0}px`,
                                '--y': `${placed().byId.get(card().id)?.y ?? 0}px`,
                                '--z': placed().byId.get(card().id)?.index ?? 0,
                                '--dx': `${drag()?.id === card().id ? drag().dx : 0}px`,
                                '--dy': `${drag()?.id === card().id ? drag().dy : 0}px`,
                            }}
                            onPointerDown={event => onPointerDown(event, card())}
                            onPointerMove={onPointerMove}
                            onPointerUp={onPointerUp}
                            onPointerCancel={onPointerCancel}
                            onFocus={() => setFocusId(card().id)}
                            onKeyDown={event => onKeyDown(event, card())}
                        >
                            <Card card={card()} faceDown={props.faceDown} decorative size="hand" state={stateOf(card())}/>
                        </div>
                    )}
                </For>
            </div>
        </div>
    );
}
