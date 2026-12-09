# Component inventory

Framework-agnostic. "Props" are inputs, "Events" are callbacks the parent supplies, "Slots" are child regions. Names use PascalCase; events use `onX`. Token names refer to [TOKENS.md](TOKENS.md); layout rules to [DESIGN.md](DESIGN.md).
In Solid 2.0 terms: read-only props come from the game store; derived values (playable ids, bid options, seat slots) are memos; the socket layer writes the store; components never talk to the socket, they call the action callbacks in `GameActions` (§1).

## 1. Shared types (the data components consume)

```ts
type CardId = string;                 // serialized card, e.g. "H10", "SA", "$" (Card.toString())
interface Suit { symbol: string; name: string; color: 'red'|'black' }   // from config.suits; colour field is not rendered
interface GameConfig {                // from DeckConfig.toJSON() + derived
  suits: Suit[];                      // high to low
  pictureCards: {symbol: string; name: string}[];
  specialCards: {symbol: string; name: string}[];      // jokers
  specialBids: {symbol: string; points: number; name: string; blind?: boolean; revealsHand?: boolean}[];
  cardsPerHand: number; kittySize: number; targetScore: number; pegLimitFraction: number; totalHands: number;
  minTricks: number; maxTricks: number;                // ScoringAvondale
}
interface PlayerView {
  id: string; name: string; position: number|null; isAdmin: boolean;
  partnerPosition: number|null; connections: number;   // 0 = offline
  team: 'A'|'B'|'C'|null;                              // derived from partner links
  cardCount: number|null; hasSeenHand: boolean;
  lastBid: BidView|null; tricksWon: number; isReady: boolean;
}
interface BidView { call: string; name: string; points: number; special: boolean; tricks?: number; trump?: Suit|null }
interface TrickPlay { card: CardId; position: number }
interface TrickView { plays: TrickPlay[]; winnerPosition?: number; winningCard?: CardId }
type Stage = 'lobby'|'bidding'|'kitty'|'round'|'roundEnd'|'gameOver';
type Role = 'player'|'spectator';
interface GameActions {               // thin wrappers over stageAction()
  ready(v: boolean): void; start(): void; updateConfig(c: Partial<GameConfig>): void; requestPartner(id: string|null): void;
  takeHand(): void; placeBid(call: string): void; takeKitty(): void;
  moveKittyCard(card: CardId, from: 'hand'|'kitty'): void; doneKitty(): void;
  playCard(card: CardId, jokerSuit?: string): void;
}
```

## 2. Primitives

### Button
- Props: `variant` (`primary|secondary|danger|ghost`), `size` (`md` 44px, `lg` 48px), `disabled`, `disabledReason?: string`, `loading`, `icon?`, `pressed?`.
- States: default, hover, focus-visible, active, disabled (`aria-disabled` + reason via `aria-describedby`), loading.
- Slots: label, leading icon. Events: `onClick`.
- Tokens: `--hit-min/--hit-comfort`, `--radius-sm`, `--c-accent/--c-on-accent`, `--c-danger`, `--fs-md`, `--dur-instant`.

### Sheet / Dialog
- Props: `open`, `modal` (default false), `title`, `placement` (`bottom|center|right`, chosen by breakpoint), `onClose`.
- Behaviour: focus moves in only if `modal` or user-opened; focus returns to the trigger. `Esc` closes. Drag-handle (44px) on bottom sheets.
- Slots: header, body, footer. Tokens: `--c-surface`, `--radius-lg`, `--shadow-4`, `--c-scrim`, `--z-sheet`, `--dur-slow`.

### Toast / Announcer
- `Toast`: props `kind` (`info|error|success`), `message`, `timeoutMs` (5000). Tokens: `--z-toast`, `--c-danger`.
- `Announcer`: two visually hidden regions. API: `announce(text, 'polite'|'assertive')`; de-duplicates identical text within 1.5 s; respects the verbosity setting. See DESIGN.md §9.

### SuitGlyph
- Props: `suit: string` (symbol), `size` (px or `em`), `title?`, `decorative` (default true).
- Renders `<svg><use href="#H"/></svg>` from the deck defs. Colour from `--suit-*` (looked up by symbol). Tokens: `--suit-*`.

### TeamBadge
- Props: `team: 'A'|'B'|'C'|null`, `size` (16|20). Renders a shape (● ■ ▲) + letter in `--c-team-*`. `aria-label="Team A"`.

### PresenceDot
- Props: `connections: number`, `reconnecting?: boolean`. Connected: filled circle in `--c-presence-on`. Offline: hollow ring with slash in `--c-presence-off`. Reconnecting: ring with three dots. Always has text alternative ("online", "offline"). Tokens: `--c-presence-*`.

## 3. Cards

### CardFace
- Props: `card: CardId | null` (null = back), `faceDown?`, `size: 'hand'|'trick'|'mini'|'thumb'` (or explicit `--card-w` inherited), `state: { selected?, legal?, illegal?, revealed?, winning?, lastPlayed?, dragging?, focused? }`, `jokerAs?: string` (suit symbol), `ownerLabel?: string`, `config` (via context).
- Renders: index rail, pips or picture/joker art or back (DESIGN.md §5). Sets `container-type: inline-size`. All internal sizes in `cqw`.
- States: see DESIGN.md §6. Never changes the index colour for disabled; only overlays on the field.
- Slots: `overlay` (badges: check, win, "as ♠", count).
- Events: none (inert graphic). The interactive wrapper is `HandCard`.
- Accessibility: `role=img` + `aria-label` ("Queen of Hearts") when standalone; when inside `Hand` the wrapper owns the label.
- Tokens: `--card-face`, `--card-edge`, `--suit-*`, `--suit-tint-*`, `--idx-*`, `--pip-size`, `--rail-w`, `--card-radius`, `--card-back`, `--card-hatch`, `--shadow-1..3`, `--font-card`.

### CardStack (face-down pile)
- Props: `count`, `size`, `maxVisible` (default 5), `label`. Fans up to `maxVisible` backs by 6px, shows `×count` badge. Used for opponents, kitty (hidden), deal source. Tokens: `--card-back`, `--shadow-1`.

### Hand
- Props: `cards: CardId[]`, `faceDown` (before "look"), `legal: Set<CardId>` (hint only; empty set = none legal or not my turn), `isMyTurn`, `selected: CardId | null`, `sortMode: 'suit'|'manual'`, `trump: string | null`, `availableSize: {w: number; h: number}` (from ResizeObserver), `illegalReason?: (card) => string` (hint text), `revealed?: CardId | null` (card marked "revealed" after a penalty), `mode: 'play'|'kitty'|'readonly'`.
- Computes `layoutHand()` (DESIGN.md §4.2) and writes `--card-w`, `--strip`, `--rows` on its root. Wrapper per card = `HandCard` (button-like, `role=option`).
- Events: `onSelect(card)`, `onPlay(card)` (second activation/drop; always fires, including for illegal or out-of-turn cards; the parent shows the confirm step when `!legal.has(card)` and calls `GameActions.playCard` only after confirm), `onDeselect()`, `onReorder(cards)`, `onPeek(card)`.
- States: empty (card-slot outlines), face-down, revealed (penalty marker), face-up, scrolling (`scroll=true`), dragging, inert (after send).
- Interaction: tap/scrub/drag/keyboard per DESIGN.md §7.1. Roving tabindex, arrow/Home/End/suit-letter navigation.
- Slots: `headerSlot` (e.g. "Your hand · 10 cards"), `emptySlot`.
- Tokens: `--card-w`, `--strip-min-*`, `--fan-strip-ratio`, `--lift-*`, `--space-3`, `--dur-fast`, `--ease-spring`, `--z-hand`, `--c-focus`.

### KittyPicker
- Props: `kitty: CardId[]` (face-up for declarer only; otherwise face-down count), `hand: CardId[]`, `cardsPerHand`, `kittySize`, `isDeclarer`, `declarerName`, `winningBid: BidView`.
- Derived: `mustDiscard = hand.length - cardsPerHand`, `canFinish = hand.length === cardsPerHand`.
- Events: `onMove(card, from)`, `onTakeAll()`, `onDone()`, `onSort()`.
- States: declarer-active, declarer-over-limit (counter in `--c-warning`), declarer-under-limit, observer (face-down animation), done.
- Slots: `kittyStrip`, `handArea` (uses `Hand mode="kitty"`), `actions`.
- Tokens: `--card-w`, `--c-warning`, `--c-surface-2`, `--dur-base`, `--hit-comfort`.

## 4. Table

### Table
- Props: `players: PlayerView[]`, `me: number | null` (position, null = spectator), `viewpoint: number`, `stage`, `currentTurn: number | null`, `declarer: number | null`, `size: {w,h}`, `breakpoint`.
- Responsibilities: seat placement (DESIGN.md §3) via `seatSlots(N, viewpoint)` returning `[{position, rel, slot, x, y}]`; hosts `Seat`s, `TrickArea`, `StagePanel` and the dock. Owns no game logic.
- Slots: `center` (TrickArea / BidPanel / summary), `dock` (Hand + ActionBar), `rim` (auto-filled by Seats).
- Tokens: `--c-table`, `--space-*`, `--z-table`.

### Seat
- Props: `player: PlayerView`, `slot: 'B'|'L'|'T'|'R'|'TL'|'TR'|'LL'|'LR'|'row'`, `variant: 'full'|'compact'|'local'`, `isTurn`, `isDeclarer`, `showBid`, `showCards`, `showTricks`, `onViewFrom?`.
- Contains `PlayerChip`, `CardStack` (opponent), subtitle line (bid / cards / tricks, chosen by stage).
- States: default, turn (2px `--c-turn` ring + pulse + "◀"), offline (muted, ring slash), declarer (▲), winner-of-trick (win ring for `--dur-hold`), spectator-viewpoint.
- Events: `onClick` (opens PlayerSheet: name, team, connection, "View from here" for spectators).
- Tokens: `--c-surface`, `--c-turn`, `--c-presence-*`, `--c-team-*`, `--radius-md`, `--shadow-2`, `--z-seat`, `--hit-comfort`.

### PlayerChip
- Props: `name`, `team`, `isDeclarer`, `connections`, `isTurn`, `isReady?` (Lobby), `isAdmin?`, `compact`, `trailing?` (text like "Pass" or "7♥ 200").
- Layout: initials circle (32px, colour from a name hash within `--c-team-*`-neutral palette), name (truncate; compact = 6 chars), badges row (TeamBadge, ▲, PresenceDot, eye if `hasSeenHand`).
- Accessible name per DESIGN.md §9. Used in Seat, Lobby list, ScoreBoard rows, GameOver. Tokens: `--fs-sm`, `--c-text`, `--c-text-muted`.

### TurnBanner
- Props: `kind: 'yourTurn'|'otherTurn'|'waitingOffline'|'info'`, `playerName`, `hint?` (e.g. "Follow ♠"), `stageLabel`.
- Region `role=status`. Text-first ("Your turn · follow ♠"), icon `◀`. `yourTurn` uses `--c-turn` border + bold; others neutral.
- Tokens: `--c-turn`, `--c-surface`, `--fs-lg`, `--dur-fast`.

### PenaltyBanner
- Props: `kind: 'mine'|'other'`, `message: string` (server `error` text for `mine`, `reveal_card` message for `other`), `playerName`.
- `mine`: persistent banner above the hand, "Play another card", `--c-warning` border + icon. `other`: compact line under the revealed card. Region `role=status` (polite). No timeout; cleared when the offender plays a legal card (next `hand`/trick update) or the turn changes.
- Tokens: `--c-warning`, `--fs-lg`, `--z-banner`, `--dur-fast`.

### ConfirmPlay (dialog)
- Props: `card: CardId`, `reason: string`, `onConfirm()`, `onCancel()`. Built on `Sheet` (`placement=center`, `modal`). Text "This breaks the rules: everyone will see this card". Default focus Cancel. Buttons: [Cancel], [Play anyway] (`danger`).

### ContractChip
- Props: `bid: BidView | null`, `declarerName`, `tricksNeeded`, `tricksWon`, `trumps`, `isMisere`.
- Shows suit glyph large (24px), points, "3/8". Placed in HUD (`pp`/`pl`) or top-centre (`dk`). Tokens: `--suit-*` (glyph on `--card-face-pure` pill so suit inks keep contrast), `--fs-md`.

### HUD
- Props: `roundNumber`, `contract`, `myTeamScore`, `onOpenScores`, `onOpenLast`, `onOpenSettings`, `isSpectator`, `spectatorCount`.
- Height 48px (`pp`), 36px (`pl`), 56px (`dk`). Contains ContractChip, score chip, last-trick button, menu. Tokens: `--c-surface`, `--hit-min`.

### TrickArea
- Props: `plays: TrickPlay[]`, `players`, `size: {w,h}`, `viewpoint`, `leader: number | null`, `winning?: {position, card}`, `phase: 'collecting'|'hold'|'sweeping'|'empty'`, `revealed?: {card: CardId, position: number, message: string} | null` (set from `reveal_card`; shown flipped face-up beside the plays, cleared when the offender plays a legal card; not a trick play).
- Layout: each play at `seatXY` pulled to centre (DESIGN.md §3), size `tcw` (§4.4); ownerLabel chip under each card. Empty state: N slot outlines + "Waiting for {leader} to lead". Drop-zone mode while a card is being dragged ("Drop to play").
- Events: `onDropCard(card)` (same path as `Hand.onPlay`, so illegal drops get the confirm step), `onSweepEnd()`.
- Slots: `overlay` (JokerSuitPopover).
- Tokens: `--z-trick`, `--shadow-2`, `--c-win`, `--c-turn`, `--dur-base`, `--dur-hold`, `--dur-slow`.

### LastTrick (popover / panel)
- Props: `trick: TrickView | null`, `players`, `allTricks?: TrickView[]`, `mode: 'popover'|'panel'|'thumbnails'`.
- Shows cards in play order with owner initials, winner highlighted (`--c-win`). Empty: "No tricks yet". Events: `onClose`, `onSelectTrick(i)`. Tokens: `--card-w` (thumb 44px), `--c-win`.

### JokerSuitPopover
- Props: `suits: Suit[]`, `onChoose(symbol)`, `onCancel()`. 56px `SuitGlyph` buttons; default focus Cancel. Only rendered when the rules require a chosen suit (config flag).

## 5. Bidding

### BidPanel
- Props: `options: BidOption[]` (built with `Bid.getAvondaleBids(config)`; `BidOption = BidView & {disabled?: boolean; reason?: string}`), `leadingBid: BidView|null`, `leadingBidder: string|null`, `isMyTurn`, `hasSeenHand`, `iAmLeading`, `error?: string`, `suits: Suit[]` (low to high), `supportsAntiTrump`.
- Derived: rows = distinct `tricks` ascending; columns = `suits` low to high + "NT"; cell disabled when `points <= leadingBid.points`; blind specials disabled when `hasSeenHand`; Pass disabled when `iAmLeading`.
- State: `selected: BidOption | null`, `antiTrump: Suit | null`. Confirm label "Bid {name} · {points}" or "Pass".
- Events: `onSubmit(call: string)`.
- States: my-turn, waiting (grid read-only, dimmed, shows "Waiting for Cy"), not-seen-hand, error (inline), spectator (history only).
- Slots: `history` (BidHistory), `specials`.
- Tokens: `--hit-min`, `--card-face-pure` (cell backgrounds for suit-glyph contrast), `--suit-*`, `--card-hatch`, `--c-accent`, `--c-danger`, `--radius-sm`.

### BidHistory
- Props: `bids: {position: number; bid: BidView}[]`, `players`. A list (`<ol>`) newest last, leading bid pinned. Tokens: `--fs-sm`, `--c-text-muted`.

### HandReveal
- Props: `seen: boolean`, `count`, `onTake()`. Face-down CardStack + "Look at my cards" button (48px). Warns "Blind Misère is no longer available" in a caption when the player is still eligible to bid blind and hovers/focus the button. Tokens: `--card-back`, `--hit-comfort`.

## 6. Action bar and scores

### ActionBar
- Props: `stage`, `primary: {label, onClick, disabled, reason?} | null`, `secondary?: {...}`, `status?: string`.
- Single place for the main call to action: "Play 9♠", "Done", "Take kitty", "Ready". Height 56px, full width on `pp`. Tokens: `--hit-comfort`, `--c-accent`.

### ScoreBoard
- Props: `rows: ScoreRow[]` with `ScoreRow = {teamKey, team, players: PlayerView[], total, roundDelta, tricksWon, isDeclaringSide, previous?: number}`, `target`, `pegLimit` (target * fraction), `variant: 'sheet'|'panel'|'chip'`.
- Bar: 0 to `target`; tick at `pegLimit`; marker `▲` for declaring side. `chip` variant shows only own team and the best opponent.
- Events: `onClose`. Number changes animate (DESIGN.md §8). Tokens: `--c-team-*`, `--fs-xl`, `--fs-2xl` (totals), `--c-surface`, `--c-border`.

### RoundSummary
- Props: `bid`, `declarer`, `made: boolean`, `rows: ScoreRow[]`, `tricks: TrickView[]`, `winner: PlayerView | null`, `onContinue`, `onReviewTricks`.
- Sheet (non-modal). States: made, failed, misère. Pins "Your turn to bid" chip when the next stage needs the user. Tokens: `--c-success`, `--c-danger`, `--c-surface`, `--dur-slow`.

### GameOver
- Props: `winners: PlayerView[]`, `rows: ScoreRow[]`, `roundHistory: {round, deltas: number[]}[]`, `isAdmin`, `onBackToLobby`, `onPlayAgain?`, `onLeave`. Tokens: `--fs-2xl`, `--c-turn`.

## 7. Lobby

### Lobby (screen)
- Props: `players`, `me`, `config`, `isAdmin`, `readyIds: Set<string>`, `partnerRequests: Record<string, string>`, `canStart`, `roomCode`, `inviteUrl`, `lastWinner?`, `lastScores?`.
- Composition: `PlayerList`, `ConfigPanel`, `TablePreview`, `InviteLink`, `ActionBar`.
- Events: `onReady(bool)`, `onStart()`, `onRequestPartner(id)`, `onConfigChange(partial)`, `onCopyInvite()`.
- States: waiting (<2 players), ready-to-start, all-ready (auto-starts), config-locked (non-admin), spectating.

### PlayerList
- Props: `players`, `readyIds`, `partnerRequests`, `me`, `evenOnly: boolean` (partner picker shown only when N is even). Row = `PlayerChip` + ready tick (text "Ready") + partner `<select>` for the local row (44px). Events: `onRequestPartner(id|null)`.

### ConfigPanel
- Props: `config`, `editable`, `schema: ConfigField[]` where `ConfigField = {key, label, type: 'int'|'select'|'bool', min?, max?, options?}`. Fields are generated from the schema (initially `cardsPerHand`, `kittySize`), so new rules appear without UI changes. Steppers are 44px. Events: `onChange(key, value)`.

### TablePreview
- Props: `players`, `size`. Draws seats with the §3 algorithm using lobby order; partners shown opposite when N even. Decorative (`aria-hidden`), with the textual team list adjacent.

### InviteLink
- Props: `url`, `onCopy`. Button copies and shows "Copied" for 2 s (live region).

## 8. Connection and settings

### ConnectionBanner
- Props: `status: 'online'|'reconnecting'|'offline'|'replaying'`, `attempt`, `onRetry`, `onLeave`. Tokens: `--c-warning`, `--c-success`, `--z-banner`, `--dur-fast`.

### SettingsSheet
- Props: `settings` (theme, suitPalette, cardScale, clickToPlay, motion, announcements, leftHanded, sortMode), `onChange(key, value)`. Includes a live card preview (`CardFace` for A♠, K♥, 10♦, Q♣, Joker) so users see palette and size changes. Tokens: all theme tokens.

### SpectatorBar
- Props: `viewpointName`, `followTurn`, `onFollowTurnChange`, `spectators: string[]`. Replaces `ActionBar` for spectators; shows the "SPECTATING" tag. Tokens: `--c-surface-2`.

## 9. State derivations (memos the components rely on)

| Memo | From | Used by |
|---|---|---|
| `seatSlots` | players, viewpoint, N, breakpoint | Table, Seat, TrickArea |
| `legalCards` (hint only) | hand, current trick, past tricks, trump, `isFollowingSuit`, `isMyTurn` | Hand, ActionBar |
| `revealedPlay` | `reveal_card` message, cleared on next legal play | TrickArea, Hand, PenaltyBanner |
| `bidOptions` | config, leadingBid, hasSeenHand, iAmLeading | BidPanel |
| `teams` | players' `partnerPosition` | ScoreBoard, PlayerChip, Lobby |
| `handLayout` | container size, n, pointer coarseness | Hand |
| `contract` | winning bid, tricks won by declaring side | HUD, ContractChip |
| `animationQueue` | store change events | Hand, TrickArea, KittyPicker |

## 10. Token usage by component (summary)

| Component | Colour | Geometry | Motion |
|---|---|---|---|
| CardFace / CardStack | `--card-*`, `--suit-*`, `--suit-tint-*` | `--card-w`, `--idx-*`, `--pip-size`, `--rail-w` | `--dur-fast` (state) |
| Hand | `--c-focus`, `--c-turn` | `--strip-*`, `--lift-*`, `--space-3` | `--dur-fast`, `--ease-spring` |
| TrickArea | `--c-win`, `--c-turn`, `--c-table` | `--shadow-2` | `--dur-base`, `--dur-hold`, `--dur-slow` |
| Seat / PlayerChip | `--c-turn`, `--c-presence-*`, `--c-team-*` | `--radius-md`, `--hit-comfort` | `--dur-fast` |
| BidPanel | `--c-accent`, `--suit-*`, `--card-hatch` | `--hit-min`, `--radius-sm` | `--dur-instant` |
| KittyPicker | `--c-warning`, `--c-surface-2` | `--card-w` | `--dur-base` |
| ScoreBoard / RoundSummary | `--c-team-*`, `--c-success`, `--c-danger` | `--fs-xl`, `--fs-2xl` | `--dur-slow` |
| TurnBanner / ConnectionBanner / PenaltyBanner | `--c-turn`, `--c-warning`, `--c-success` | `--fs-lg`, `--z-banner` | `--dur-fast` |
| Sheet / Toast | `--c-surface`, `--c-scrim` | `--radius-lg`, `--shadow-4` | `--dur-slow` |
