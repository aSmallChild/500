# 500: UI design spec (Solid 2.0 rebuild)

Companions: [TOKENS.md](TOKENS.md) (CSS variables, contrast ratios), [COMPONENTS.md](COMPONENTS.md) (component inventory).
Sources read: `lib/game/stage/{Lobby,Bidding,Kitty,Round}.js`, `lib/game/model/*`, `lib/game/rules/*`, `vue/src/components/**`, `lib/view/createCardSvg.js`.

## 1. Principles

1. **The index is the card.** Rank and suit must be readable on every visible sliver of every card. Layout is derived from "how much of each card is exposed", never from "how many cards fit".
2. **One table, any size.** A single layout grammar (hand dock at the bottom, opponents on the rim, trick in the middle, one action bar). Breakpoints re-flow it; they don't create new screens.
3. **Never lose a move to a mis-tap.** Plays and bids are two-step on touch. Illegal and out-of-turn plays are a deliberate game penalty, as in real life: the client does not block them. The server (`Round.js #playCard`) broadcasts `reveal_card {card, player, message}` to everyone and sends an `error` to the offender. The card stays in the offender's hand, the turn stays open, and they must play something else. So the UI makes the legal choice obvious and adds a confirm step before an illegal card is sent.
4. **Data-driven rules.** Bid grid, suits, picture cards, special bids, kitty size, cards per hand, target score, peg limit and player count are read from `DeckConfig` and the player list. No component contains `10`, `3`, `500`, `4 players`, or a suit name.
5. **State is never colour alone.** Turn, presence, team, playable and winner each use colour + shape/text/position.
6. **Quiet by default, lively on request.** Motion explains cause and effect, then gets out of the way. `prefers-reduced-motion` removes movement and keeps the information.

Protocol facts the design relies on:
- Player: `{id, name, position, isAdmin, partner (position), connections}`. `connections == 0` means disconnected.
- Turn order is by `position`, ascending, wrapping. The declarer leads the first trick. The trick winner leads next.
- Partners are assigned opposite each other (`position + N/2`), so for even N, seats `k` and `k + N/2` are a team. Scores are per player; partners share a result. Odd N: no teams.
- Hands are hidden until the player taps "take hand" (needed for Blind Misère). Others only see who has looked (`players_taken_hands`).
- Non-declarer scores stop at `targetScore * pegLimitFraction` (default 450). The scoreboard shows this "peg line".
- Bid ladder (Avondale): tricks from `floor(cardsPerHand/2)+1` to `cardsPerHand`, each with every suit low to high, then No Trumps; points start at 40 and rise 20 per step. Special bids come from `specialBids` (default Closed Misère 250, Open Misère 500, Blind Misère 1000, Pass 0).
- Round data (`past_tricks`, `round_scores`) arrives during the Round stage. The server sends `past_tricks` and the final per-round scores before the stage completes (§14 item 1), so the client needs no Round store of its own beyond the live stage state (see §10). `playerScores` and `winner` arrive in the stage-complete payload.

## 2. Layout system

### 2.1 Breakpoints

Set `container-type: size` on `#app`, named `app`. Query the container, not the viewport, so embeds and devtools resizes behave.

| Name | Condition (container `app`) | Typical devices | Max card width |
|---|---|---|---|
| `pp` phone portrait | `width < 600px` and `height >= width` | 360x640 to 430x932 | 96px |
| `pl` phone landscape | `height < 500px` and `width > height` | 640x360 to 932x430 | 84px |
| `tp` tablet portrait | `600px <= width < 1024px` and portrait | 768x1024 | 128px |
| `tl` tablet landscape / small desktop | `600px <= height`, `width < 1280px`, landscape | 1024x768 | 140px |
| `dk` desktop | `width >= 1280px` | 1440x900 | 156px |
| `xl` large monitor | `width >= 1920px` | 2560x1440 | 168px; table max-width 2000px, centred |

`tp` uses the `pp` skeleton with larger cards and a side-sheet scoreboard. `tl` uses the `dk` skeleton with the scoreboard collapsed to a header chip. Safe-area insets (`--safe-*`) pad the outermost grid on all sides; in `pl` the notch side gets its inset on the rail.

### 2.2 Shell grid

```css
#app { container: app / size; height: 100dvh; display: grid; padding: var(--safe-t) var(--safe-r) var(--safe-b) var(--safe-l); }
/* pp, tp */
#app { grid-template: "hud" auto "opps" auto "table" 1fr "act" auto "hand" var(--hand-h) / 1fr; }
/* pl */
#app { grid-template: "hud hud hud" 36px "left table right" 1fr "left hand act" var(--hand-h) / 88px 1fr 96px; }
/* tl, dk, xl */
#app { grid-template: "hud hud hud" 56px "side table score" 1fr "side hand score" var(--hand-h) / minmax(180px,1fr) minmax(0,3fr) minmax(220px,1fr); }
```
`--hand-h` per breakpoint: `pp: clamp(150px, 32dvh, 280px)`, `pl: clamp(104px, 34dvh, 150px)`, `tp: clamp(200px, 30dvh, 300px)`, `tl/dk/xl: clamp(190px, 26dvh, 320px)`.
In `dk` the action bar sits inside the `hand` area, above the cards, centred.

### 2.3 Wireframe legend
`[Name ●]` seat chip, `●` connected, `○` offline, `◀` turn marker, `▲` declarer, `A B C` team letters, `▒` face-down card, `▌7♥` card (index rail on the left), `░` empty slot. Wireframes show 4 players unless stated.

### 2.4 Lobby

Content: player list with ready toggles, partner request (even N only), config panel (admin edits `cardsPerHand`, `kittySize`; others see it read-only; other config fields appear when the config exposes them), invite link, Ready, Start (admin). Start is enabled with >= 2 players. Seat preview shows the table as it will be seated: partners opposite.

```
PP 360x640                          PL 800x360
┌────────────────────────────┐      ┌──────────────────────────────────────────────────────────┐
│ 500             ⚙  ☾   ?   │      │ 500 · Lobby · room K7QF  [Copy link]                  ⚙ │
├────────────────────────────┤      ├───────────────────────────┬───────────────────────────────┤
│ Room K7QF      [Copy link] │      │ Players 4/6               │ Rules (admin can edit)        │
│ Waiting for 2 more (min 2) │      │ ● You ▲admin  [✔ Ready]   │ Cards per hand  [− 10 +]      │
│                            │      │ ● Bo          ✔ Ready     │ Kitty size      [− 3  +]      │
│ PLAYERS 4/6                │      │ ○ Cy (offline)  …         │ Target score    500           │
│ ● You  admin       ✔ Ready │      │ ● Di   Partner: [You ▾]   │ Table preview: Y·Cy / Bo·Di   │
│ ● Bo               ✔ Ready │      ├───────────────────────────┴───────────────────────────────┤
│ ○ Cy  offline      …       │      │ [ Ready ✔ ]                               [ Start game ]  │
│ ● Di  Partner:[You ▾]      │      └──────────────────────────────────────────────────────────┘
│ ▸ Rules  10 cards · kitty 3│
│ ▸ Table preview            │      DK 1440x900: two columns (Players | Rules + Table preview),
├────────────────────────────┤      table preview is an ellipse drawn with the §3 algorithm at 280px.
│ [ Ready ✔ ]  [ Start game ]│
└────────────────────────────┘
```
Sticky bottom action row (56px, `--hit-comfort`). Rules are collapsed to a one-line summary on `pp`.

### 2.5 Bidding

Elements: opponent chips show their latest bid (text, e.g. "7♥ 200", "Pass"); the leading bid is a pinned contract chip; the current bidder has the turn ring. The local hand is face-down with "Look at my cards" until tapped. `BidPanel` is a bottom sheet on `pp`/`tp`, a docked right panel on `pl`, and a centred panel in the table on `dk`.

```
PP 360x640 (my turn to bid, hand not yet looked at)
┌────────────────────────────┐
│ R3 · Bidding    Us 240 ▾   │ HUD
├────────────────────────────┤
│ [Bo ●  ][Cy ◀] [Di ●]      │ chips: last bid under each name
│  Pass    7♥ 200  —         │
├────────────────────────────┤
│  Leading: Cy 7♥ · 200      │ contract chip
│  YOUR TURN to bid          │ TurnBanner
├────────────────────────────┤
│      ▒▒▒▒▒  10 cards       │ hand, face-down stack
│  [ 👁 Look at my cards ]   │ 48px
├────────────────────────────┤  BidPanel (sheet, ~52dvh)
│ Tricks  ♠   ♣   ♦   ♥  NT  │
│   6    40  60  80 100 120  │  cells 44x44+, disabled <= leading
│   7   140 160 180 [200]220 │  selected cell outlined + filled
│  ...                       │
│ [Pass] [CM 250][OM 500][BM]│  specials row, Blind Misère disabled once hand seen
│ [ Bid 7♥ · 200 ]           │ confirm 48px, primary
└────────────────────────────┘

DK 1440x900
┌─────────────────────────────────────────────────────────────────────────────────────┐
│ 500 R3 · Bidding       Leading: Cy 7♥ 200          Us 240 · Them 180 (peg 450)  ⚙ │
├─────────────┬───────────────────────────────────────────────────┬───────────────────┤
│ Bo ● Pass   │              [Cy ◀ 7♥ 200]                        │ BID HISTORY       │
│ Di ● —      │      ┌──────── BidPanel (grid) ────────┐          │ Bo  Pass          │
│ (opponent   │      │ 6  40  60  80 100 120           │          │ Cy  6♠ 40         │
│  chips as   │      │ 7 140 160 180 [200] 220 ...     │          │ Cy  7♥ 200        │
│  rim: L, T, │      │ [Pass] [CM][OM][BM] [Bid 7♥ 200]│          │ SCORES            │
│  R)         │      └─────────────────────────────────┘          │ …                 │
│             │   ▒▒▒▒▒▒▒▒▒▒   [ 👁 Look at my cards ]            │                   │
└─────────────┴───────────────────────────────────────────────────┴───────────────────┘
```
Panel rules (all from `ScoringAvondale` / `DeckConfig`, via a `bidOptions` list the client builds with `Bid.getAvondaleBids(config)`):
- Grid rows = tricks, columns = `config.suits.lowToHigh` + "No Trumps". Cell label = suit glyph and points. Cells with `points <= leadingBid.points` are `aria-disabled` and drawn with the hatch pattern.
- Special bids render as a chip row from `config.specialBids`; Pass is first and visually separated (neutral button, 16px gap from the confirm button). Pass is disabled with the visible reason "You hold the leading bid" when you lead.
- Blind-type bids (`B`) disable with the reason "Only before you look" after "Look at my cards".
- An optional anti-trump toggle ("no ♣", -5 points) appears only if `scoring.canHaveAntiTrumps` is true for the selected cell.
- `bid_error` text appears inline above the confirm button for 5 s and in the live region.
- When all players pass the server re-deals (`resetBids`). Show a toast "Everyone passed. New deal." and reset hand to face-down.
- The declarer's "Take kitty" button replaces the BidPanel once every other player's last bid is Pass.

### 2.6 Kitty exchange

Declarer sees `kitty` cards face-up in a KittyPicker strip above their hand. Everyone else sees the declarer chip animating face-down cards between kitty and hand. Counter: "Hand 12 / 10 (put back 2)". "Done" is enabled when hand size equals `cardsPerHand`.

```
PP 360x640 (declarer)                       PL 800x360 (declarer)
┌────────────────────────────┐              ┌───────────────────────────────────────────────────────┐
│ R3 · Kitty   Us 240 ▾      │              │ R3 Kitty · You bid 7♥ 200                        Us 240▾│
├────────────────────────────┤              ├────┬──────────────────────────────────────────┬──────┤
│ You are exchanging. 7♥ 200 │              │Bo ●│ KITTY (tap to take)  ▌A♠ ▌K♦ ▌3♣         │ Hand │
│ KITTY  tap to take         │              │Cy ●│                                          │12/10 │
│  ▌A♠   ▌K♦   ▌3♣           │              │Di ●│ YOUR HAND (tap to put back)              │ Put  │
│ Hand 12/10 · put back 2    │              │    │ ▌ ▌ ▌ ▌ ▌ ▌ ▌ ▌ ▌ ▌ ▌ ▌ (one row, 12)    │ back │
│ ▌7♥▌8♥▌K♥▌A♥▌3♠▌9♠  row 1  │              │    │                                          │ 2    │
│ ▌J♠▌2♣▌5♣▌9♣▌Q♦▌4♦  row 2  │              │    │                                          │[Done]│
│ [ Sort ]        [ Done ]   │              └────┴──────────────────────────────────────────┴──────┘
└────────────────────────────┘
Other players: kitty strip is replaced by "Alex is picking up the kitty…" and 3 face-down cards that move to and from Alex's chip.
```
Tap a card to move it to the other zone (instant, reversible, no confirm). Drag to the other zone also works. "Take all" appears when the kitty is not empty. Drag within the hand to reorder is allowed once the server implements `drop_card` (hand order is local-only until then; see §14).

### 2.7 Round: trick play

```
PP 360x640                                   PL 800x360
┌────────────────────────────┐               ┌─────────────────────────────────────────────────────────┐
│ R3 · 8♥ Cy▲ 280  Us 3 ▾ ⟲ │ HUD+contract  │ R3 · Cy▲ 8♥ 280 · tricks Us 3 / Them 2    ⟲ last   ⚙ │
├────────────────────────────┤               ├────┬────────────────────────────────────────┬───────┤
│[Bo●A][Cy▲● ◀][Di○ B]      │ opp chips     │Bo ●│                 [Cy ▌K♠]               │ Us 240│
│ 4      7        8  cards   │               │ A  │   [Bo ▌9♠]   (trick)   [Di ▌2♠]        │ Them  │
├────────────────────────────┤               │Cy ▲│                 [You  ░]               │ 180   │
│         [Cy ▌K♠]           │ trick         │ ◀  ├────────────────────────────────────────┤       │
│  [Bo ▌9♠]        [Di ▌2♠]  │               │Di ○│ ▌7♥▌8♥▌K♥▌A♥▌3♠▌9♠▌J♠▌2♣▌5♣▌9♣  (1 row)│ [Play │
│         [You  ░]           │               │ B  │ lifted card shows in full               │ 7♥]   │
│ Your turn · follow ♠       │ banner        └────┴────────────────────────────────────────┴───────┘
├────────────────────────────┤
│       [ Play 9♠ ]          │ action bar 56px
├────────────────────────────┤
│  ▌7♥ ▌8♥ ▌K♥ ▌A♥ ▌3♠       │ row 1 (cards 1-5)
│  ▌9♠ ▌J♠ ▌2♣ ▌5♣ ▌9♣       │ row 2 (cards 6-10), 9♠ J♠ highlighted (legal), others dimmed but still tappable
└────────────────────────────┘

DK 1440x900
┌─────────────────────────────────────────────────────────────────────────────────────────┐
│ 500 · R3   Contract: ▲Cy 8♥ 280 (needs 8)   Tricks: Us 3 · Them 2        [⟲ Last trick] ⚙│
├───────────────┬───────────────────────────────────────────────────────┬─────────────────┤
│ [Bo ● A]      │                      [Di ○ B]                         │ SCORES          │
│ 4 cards       │                      7 cards                          │ Us   (A)  240 ▓▓│
│               │          [Bo ▌9♠]    [Cy ▌K♠]    [Di ▌2♠]              │ Them (B)  180 ▓ │
│               │                    ┌ Your turn · follow ♠ ┐           │ peg 450 ┆       │
│ [Cy ▲ A ◀]    │                    [You ░]                            │ This round:     │
│ 8 cards       │                                                       │ bid 8 · won 3   │
│               │   [ Play 9♠ ]                                         │ Last trick ▸    │
│               │  ▌7♥  ▌8♥  ▌K♥  ▌A♥  ▌3♠  ▌9♠  ▌J♠  ▌2♣  ▌5♣  ▌9♣     │ [K♠ 9♠ 2♠ ·]    │
└───────────────┴───────────────────────────────────────────────────────┴─────────────────┘
```
Opponent chips: avatar initials (not photos), name, team letter+shape, card-count with mini backs, declarer `▲`, presence glyph, last bid text during Bidding, turn ring (2px `--c-turn` + pulsing outer ring + "◀" glyph + text in the banner). Chip layout is identical in every stage; only the subtitle line changes (bid / cards / tricks won).

### 2.8 Round end / scores

A non-modal sheet on `pp`/`pl` (full width, 78dvh), a centred dialog (min(720px, 90vw)) on `tp`+. It does not trap focus unless the user opened it.

```
PP 360x640                               DK
┌────────────────────────────┐           ┌─────────────────────────────────────────────┐
│ ROUND 3 RESULT         ✕   │           │ Round 3 · Cy bid 8♥ 280                     │
│ ✔ Contract made            │           │ ✔ Contract made (Us won 8, needed 8)        │
│ Cy bid 8♥ · won 8 · +280   │           ├──────────┬───────┬────────┬───────┬─────────┤
│ ┌────────┬─────┬────┬─────┐ │           │ Team     │ Tricks│ Round  │ Total │ To 500  │
│ │ Team   │Trick│Rnd │Total│ │           │ A You,Cy │  8    │ +280   │ 520 ▲ │ target! │
│ │A You,Cy│  8  │+280│ 520 │ │           │ B Bo,Di  │  2    │ +20    │ 200   │ 300     │
│ │B Bo,Di │  2  │ +20│ 200 │ │           ├──────────┴───────┴────────┴───────┴─────────┤
│ └────────┴─────┴────┴─────┘ │           │ Tricks: [1][2][3]…[10]  ← tap to review     │
│ Peg limit 450 applies to B │           │          [ Continue ]                        │
│ Tricks ▸ review            │           └─────────────────────────────────────────────┘
│ [ Continue ]               │
└────────────────────────────┘
```
Rows are teams when `partner` is set, otherwise individual players. A failed contract shows "✖ Contract failed" in `--c-danger` with the negative points. Misère rows use "0 tricks needed". The peg line is a tick on the progress bar at `targetScore * pegLimitFraction`.

### 2.9 Game over

Shown when the Lobby stage returns with a `winner` (and `winner` was in the previous data). Full-screen on `pp`/`pl`, dialog on larger. Winner banner "Cy and You win", final standings sorted by score, per-round history list (collapsed), `[Back to lobby]` (admin: `[Play again]` once the server supports reset), `[Leave]`. A one-shot confetti-free flourish: the winner chips scale 1.0 to 1.06 and back over `--dur-slow`; reduced motion shows no scale.

```
PP                               DK
┌────────────────────────────┐   ┌──────────────────────────────────────────────┐
│       🏆 GAME OVER          │   │  Game over     Cy ▲ and You win — 520 to 200 │
│  Cy ▲ and You win          │   │  1. A You, Cy   520     Rounds ▸             │
│  1. You, Cy  A   520       │   │  2. B Bo, Di    200     R1 +60/−  R2 …       │
│  2. Bo, Di   B   200       │   │      [ Back to lobby ]   [ Leave ]           │
│  Rounds ▸                  │   └──────────────────────────────────────────────┘
│ [Back to lobby]  [Leave]   │
└────────────────────────────┘
```

## 3. Seat placement (2 to 6 players, local always at the bottom)

Inputs: `N = players.length`, `me = local player's position` (spectators: `viewpoint`, default 0), seat positions `0..N-1`.

```js
const rel = pos => (pos - me + N) % N;        // 0 = me (bottom); rising = clockwise on screen
const phi = k => (2 * Math.PI * k) / N;        // clockwise from bottom
// Ellipse placement (tl, dk, xl): centre (cx, cy), radii (rx, ry) of the table area
const seatXY = k => ({ x: cx - rx * Math.sin(phi(k)), y: cy + ry * Math.cos(phi(k)) });
```
Because positions rise in turn order and rising `rel` goes clockwise, "next to act" is always the seat to your left, like a physical table.

Named slots (CSS grid areas on `dk`/`tl`; `rel` listed in order):

| N | slots by `rel` 0,1,2,… | Teams (N even) |
|---|---|---|
| 2 | B, T | none |
| 3 | B, TL, TR | none |
| 4 | B, L, T, R | `rel` 0+2, 1+3 |
| 5 | B, L, TL, TR, R | none |
| 6 | B, LL, TL, T, TR, LR | `rel` 0+3, 1+4, 2+5 (3 teams of 2) |

Rim sizing: `rx = 0.44 * tableW`, `ry = 0.40 * tableH`, then clamp each chip's centre so its box stays >= `--space-3` inside the table. The local seat is not on the ellipse: it is the hand dock. Its chip sits at the left end of the action bar (`pp`) or above the hand (`dk`).

Per layout:
- **pp, tp**: opponents form one row ordered `rel` 1..N-1, left to right. This order equals the clockwise order, so the row reads naturally. Chip width = `(100cqw - 2*pad - gaps) / (N-1)`, min 64px, height 64px (`--hit-comfort` + label). N-1 = 5 at 360px gives 64px chips with 4px gaps; they use the compact variant (initials circle, name truncated to 6 characters, count badge).
- **pl**: opponents go in the left and right columns, `rel` 1..ceil((N-1)/2) bottom-to-top on the left, the rest top-to-bottom on the right. At N=2 the single opponent goes top-centre of the table region.
- **tl, dk, xl**: named slots above. Chip width 148px (`dk`), 176px (`xl`).
- **Trick cards** are placed at `seatXY(k)` pulled toward centre by 55% (ellipse `rx*0.55`, `ry*0.5`), in `tcw` size (§4.4). The local card is always lowest. Played cards do not overlap another card's index rail: each new card's centre must be >= `0.45 * tcw` away horizontally or `0.3 * tch` vertically from every earlier card in the trick; if the positions come out closer (N=6 on `pp`) apply a push-out along the seat direction.
- **Spectator viewpoint**: same algorithm with `me = viewpoint`. Tapping a chip shows "View from here" which rotates the table with a `--dur-slow` fade.

## 4. Hand layout and card size

### 4.1 Rules
1. Sort: suits grouped; trump suit first once a contract is known; remaining suits alternate by `config.suits` order; ranks high to low within suit using `rules/cardValue.js`. Jokers (special cards) first. A `--space-3` extra gap separates suit groups. Users can toggle "manual order" (drag to reorder, local only).
2. The overlap strip (visible width of each card except the last) is at least `--strip-min-coarse` (44px) when `any-pointer: coarse` and `--strip-min-fine` (28px) otherwise, and at least `0.42 * cardWidth` so the index rail (0.336 of the card width) plus padding is never covered.
3. When one row would break rule 2 or push the card below `--card-w-min` (56px), the hand wraps into 2 rows, then 3. Rows overlap vertically by 50% (row 2 covers the lower half of row 1; the index sits in the top half, so nothing important is hidden). 4 rows is never used; below `--card-w-min` the hand scrolls horizontally (`scroll-snap-type: x proximity`) and the container shows edge fades.
4. A selected card lifts by `--lift-selected` and raises to the top z-index, so its full face is visible. A pointer scrubbing across the hand lifts the card under the finger (touch "peek"), then release selects.
5. Hand zone height includes headroom for the lift: `ch * (1 + 0.5*(rows-1) + 0.22)`.
6. Hand never clips cards at the viewport edges: the container has `--space-3` inline padding plus `--safe-l/r`. In `pl` with `H < 130px` the hand may dock with its bottom 22% below the bottom edge (index and 78% of the face stay visible). The selected card pops fully into view.

### 4.2 Algorithm (JS, run in a `ResizeObserver` and a memo on `n`)
```js
const RATIO = 7 / 5, STRIP_K = 0.42, LIFT = 0.22, ROW_OFFSET = 0.5;
function layoutHand({ W, H, n, coarse, cwMin = 56, cwMax }) {
  const stripMin = coarse ? 44 : 28, pad = 8, Wa = W - 2 * pad;
  let best;
  for (let rows = 1; rows <= 3; rows++) {
    const m = Math.ceil(n / rows);
    const byH = H / (RATIO * (1 + ROW_OFFSET * (rows - 1) + LIFT));
    const byStrip = m > 1 ? Wa - (m - 1) * stripMin : Infinity;     // keeps strip >= stripMin
    const byIndex = m > 1 ? Wa / (1 + (m - 1) * STRIP_K) : Infinity; // keeps strip >= 0.42 * cw
    const cw = Math.floor(Math.min(byH, byStrip, byIndex, cwMax));
    const strip = m > 1 ? Math.min((Wa - cw) / (m - 1), cw + 4) : 0;
    best = { rows, perRow: m, cw, strip };
    if (cw >= cwMin) return best;                                    // fewest rows that works
  }
  return { ...best, scroll: true };
}
```
Write `--card-w`, `--strip`, `--rows` on the hand element. Worked examples (coarse pointer, `cwMax` per §2.1):

| Viewport | Hand zone (W x H) | n | Result |
|---|---|---|---|
| 360x640 | 360x200 | 10 | 2 rows of 5, card 83x116, strip 65 |
| 360x640 | 360x200 | 13 | 2 rows of 7, card 80x112, strip 44 |
| 430x932 | 430x280 | 13 | 2 rows of 7, card 96x134, strip 53 |
| 800x360 (pl) | 640x120 | 10 | 1 row, card 70x98, strip 62 |
| 1440x900 (fine) | 1000x220 | 10 | 1 row, card 128x179, strip 95 (about 26% overlap) |
| 2560x1440 | 1400x300 | 13 | 1 row, card 168x235, strip 101 |

CSS fallback with no JS (SSR/first paint): `--card-w: clamp(56px, min(calc((100cqw - 16px) / 5.2), calc(var(--hand-h) / 1.9)), var(--card-w-max))`.

### 4.3 Hand CSS skeleton
```css
.hand { container-type: inline-size; display: grid; justify-content: center; padding-inline: var(--space-3);
        row-gap: calc(var(--card-h) * -0.5); }                       /* rows overlap by half */
.hand__row { display: flex; padding-top: calc(var(--card-h) * 0.22); }  /* headroom for lift */
.card { width: var(--card-w); aspect-ratio: 5/7; margin-inline-end: calc(var(--strip) - var(--card-w));
        transition: transform var(--dur-fast) var(--ease-out); }
.card:last-child { margin-inline-end: 0; }
.card[data-selected] { transform: translateY(calc(var(--card-h) * var(--lift-selected))); z-index: 5; }
```
Gap between suit groups is added with `margin-inline-start: var(--space-3)` on the first card of each group (the layout function accounts for it by subtracting `groups * 8` from `Wa`).

### 4.4 Other card sizes
- **Trick cards** `tcw = clamp(56px, min(Tw / (N <= 4 ? 2.6 : 3.1), Th / (1.9 * 1.4)), 0.9 * handCw)` where `Tw, Th` are the trick area's container size. 360x640 with N=4: about 86px. Never smaller than the hand card in `pp`.
- **Opponent hand** shows up to 5 mini backs (`cw` 22px `pp`, 28px `dk`) fanned 6px apart, then a count badge `×N`. The count text is always shown (not just the fan).
- **Kitty cards** use the hand card size and sit in one row (kitty sizes up to 6 fit at 360px with strip >= 44).
- **Last trick thumbnails**: `cw = 44px`, shown in a row with owner initials; tap to enlarge to trick size.

## 5. Card face anatomy

Reference box `250 x 350` units (same as `OrdinaryNormalDeck.layout`), radius `0.06 * width`, 1px `--card-edge`. Layout is "rail + field".

- **Index rail** (x 0 to 84, full height), tinted `--suit-tint-*`. Contains, from the top-left at (10, 8): rank at `--idx-rank` (30cqw = 75 units), font `--font-card` bold, tabular, letter-spacing -0.04em ("10" is about 72 units wide, so it fits the rail), then the suit glyph (26cqw box) directly under it. This stack is the only thing a fanned card needs to show. Minimum rendered size: rank 17px tall at `cw=56`, 25px at `cw=83`.
- **No rotated bottom index.** Hands are never inverted. The bottom of the rail stays empty (fewer marks, easier to read).
- **Field** (x 92 to 242, y 30 to 320): pip layouts reuse the 0 to 100 grids in `OrdinaryNormalDeck.layout.symbolLayouts` mapped to columns x = 110/167/224 (and 25% steps for 5-column layouts) and rows y = 30..320. Pip size 34 units (`--pip-size`). For layouts with more than 3 columns the pip size becomes `min(34, 150 / (columns + 0.6))`. Pips in the lower half are not rotated.
- **Ace**: one pip, 44cqw (110 units), centred in the field.
- **Picture cards** (`config.suitPictureCards`, J/Q/K by default): a 2px suit-coloured frame with a 6% suit-tint hatch inside the field, the suit pip (34 units) at top-right and bottom-left of the frame, and a 90-unit emblem that distinguishes ranks without relying on text: J = shield chevron, Q = tiara (from `doodle/tiara.svg`), K = crown. Emblem is drawn in suit ink, one flat colour. The rank letter is already in the rail. For decks with other picture-card symbols, emblems fall back to the rank letter in 90-unit type.
- **Joker** (any `config.specialCards`): rail shows a star glyph in the rank slot and the word "JOKER" rotated 90 degrees down the rail (32 units, `writing-mode: vertical-rl`), ink `--suit-joker`, tint `--suit-tint-joker`. The field has one 110-unit star. When a Joker is played in a no-trump contract with a chosen suit, a 40-unit chip "as ♠" is drawn at the bottom of the rail.
- **Card back**: `--card-back` with a 24-unit diamond lattice in `--card-back-ink` at 20% opacity, centre badge with "500". No suit or rank information.
- **Suit glyphs** are the deck's SVG `<symbol>` ids (`H D C S`) so decks stay data-driven. Hearts and diamonds are filled; spades and clubs are filled; the shapes (curved top/point, diamond, trefoil, leaf+stem) are the primary distinguisher.

## 6. Card states

| State | Visual (colour + non-colour) | ARIA / notes |
|---|---|---|
| default | face `--card-face`, `--shadow-1` | `role=option` |
| hover (fine pointer) | lift `--lift-playable` * 0.5, `--shadow-2` | cursor `pointer` only if playable |
| focus-visible | 3px `--c-focus` ring + 2px offset in `--c-bg`; card raised above neighbours | roving tabindex |
| legal (my turn) | raised `--lift-playable` (6% of card height) and a 3px suit-agnostic bottom bar `--c-turn`; other cards are not raised | label adds "playable" |
| illegal (soft hint: must follow suit / not my turn) | stays low, hatch overlay `--card-hatch` only on the field area (not on the rail, so index contrast is unchanged), dashed 1px edge. Still focusable and tappable; it is never `aria-disabled` | label adds "breaks the rules, must follow ♠". Playing it needs the confirm step (§7.1) |
| selected | lifted `--lift-selected`, `--shadow-3`, 3px `--card-selected-ring`, checkmark badge top-right of the field | `aria-selected=true` |
| dragging | scale 1.06, `--shadow-3`, follows pointer, source slot shows a 1px dashed outline | `aria-grabbed` is not used; live-region announces drop result |
| face-down | `--card-back` | `aria-label="face-down card"` |
| winning card in trick | 3px `--c-win` ring + "✓" badge bottom-right + owner chip bold | label adds "winning" |
| last played | owner chip has `--c-turn` underline and "latest" dot; card has a 2px `--c-text` outline for `--dur-hold` | label adds "just played" |
| revealed in error | card flipped face-up in the trick area for all players, with the server's message ("Alex tried to play the 3♠ out of turn") and the offender's name. The same card stays in the offender's hand, marked "revealed". Stays until the offender plays a legal card (§11) | polite announcement |

Legal-card computation (a hint only; the server decides) uses the shared `rules/followSuit.js` (`isFollowingSuit(card, hand, trick, pastTricks, trumps)`) on the client. In no-trump contracts the Joker choice sheet appears (§7.4).

## 7. Interaction spec

Pointer type detection: `pointerType` on the event, plus `any-pointer: coarse` for layout. All handlers use Pointer Events with `touch-action: pan-y` on the hand (horizontal drags belong to scrubbing).

### 7.1 Play a card (Round)
| Input | Behaviour |
|---|---|
| Touch tap | Select (lift, preview). The action bar shows `[Play 9♠]` (48px, full width on `pp`). Tap the lifted card again, or the button, to play. Tap another card to move the selection. Tap outside the hand or `Esc` deselects. |
| Touch scrub | Press and move horizontally across the hand: the card under the finger lifts (live preview), release selects it. Enabled after 8px of horizontal movement so a plain tap never scrubs. |
| Touch drag-to-play | Press a card, move up more than `0.35 * card height` (and more than horizontal movement), the card detaches and follows. Release over the trick area (highlighted drop zone, labelled "Drop to play") plays it. Release elsewhere returns it with `--dur-base`. |
| Mouse click | First click selects, second click on the same card plays (same as touch). Setting "Click to play" makes a single click play playable cards. |
| Mouse drag | Same detach threshold (8px) and drop zone as touch. |
| Keyboard | `←/→` move focus (roving tabindex), `Home/End`, `↑/↓` move between rows, `Enter`/`Space` select, `Enter`/`Space` again or `P` plays, `Esc` deselects, `H D C S` (or the suit symbols from config) jump to the first card of that suit, `L` opens Last trick, `?` opens shortcuts. |
| Out of turn | Cards can be selected and `[Play]` stays enabled, relabelled "Play 9♠ anyway" with the hint "Waiting for Cy". Playing opens the confirm step below. |
| Illegal (must follow ♠) | Selecting shows the hint "Must follow ♠" (also in the live region). `[Play]` is relabelled "Play 9♣ anyway". Playing opens the confirm step. |
| Confirm step (illegal or out-of-turn) | A small dialog (`Sheet`, centre, default focus Cancel): "This breaks the rules: everyone will see this card" with [Cancel] and [Play anyway]. Only [Play anyway] sends `play_card`. Legal plays on your turn skip it. |

Double-send guard: after sending `play_card` the hand is inert until the next `hand` or `current_player_position` message, an `error`, or 2 s, whichever is first. An `error` for a rejected play re-enables the hand at once.

### 7.2 Bid (Bidding)
Tap a cell: selected state, confirm button label updates ("Bid 7♥ · 200"). Tap the confirm button to send. Tap a different cell to change. Pass and special bids are chips with the same select-then-confirm flow, except Pass: tapping Pass selects it and the confirm button reads "Pass" (never one tap to pass). Keyboard: arrow keys move across the grid (`role=grid`), `Enter` selects, `Tab` moves to the confirm button.

### 7.3 Kitty
Tap/click moves a card to the other zone. Drag to the other zone moves it. Keyboard: `Enter` on a focused card moves it, `Shift+←/→` reorders within the hand. "Done" is disabled with the reason text until hand size matches.

### 7.4 Joker suit choice (no-trumps contract; server support is a todo in `Round.js`)
Playing a Joker opens an inline popover over the trick area with one 56px button per `config.suits` plus "Cancel". Selecting a suit sends the play. Default focus: Cancel.

### 7.5 Touch target rules
Every button, chip, cell and tab is at least `--hit-min` (44px) in both dimensions, with at least 8px between targets. Overlapped cards meet this by the strip rule in §4.1 (44px wide on touch devices) and their full row height. If a viewport cannot honour it, the hand scrolls or adds a row. It never shrinks the strip below 44px on touch.

## 8. Animation spec

Every animated move goes through a client-side **event queue**: server messages update the model immediately, but the visual layer plays them one at a time (e.g. the 4th card, trick hold, sweep) so a fast sequence is never skipped. The queue shortens delays by 50% when it holds more than 3 items and flushes when the tab regains focus.

| Event | Animation | Duration / easing | Reduced motion |
|---|---|---|---|
| Deal / take hand | Cards fly from a stack at the dock centre to slots, 90ms stagger, max total 900ms | `--dur-base`, `--ease-out` | Cards appear at once |
| Select card | translateY lift + shadow | `--dur-fast`, `--ease-spring` | Instant lift (no spring) |
| Play card | Card moves from hand (or opponent chip) to its trick slot with 4 degrees rotation settling to 0 | `--dur-base`, `--ease-out` | Fade in at the slot, 0ms move |
| Opponent play | Mini back leaves the chip, flips face-up (scaleX 0 to 1) at the slot | `--dur-base` | Face-up card fades in |
| Turn change | Ring moves: old ring fades out, new ring fades in with a 2-pulse outline (2 x 600ms); TurnBanner slides 8px | `--dur-fast` | Ring changes, no pulse, no slide |
| Trick complete | Hold `--dur-hold` (1.1s) with the winner highlighted, then all cards sweep to the winner chip and scale to 0.3 | `--dur-slow`, `--ease-inout` | Hold 1.6s, cards disappear, winner chip is highlighted for 1s |
| Kitty move | Card slides between kitty strip and hand | `--dur-base` | Instant |
| Bid placed | Bid text on chip pops (scale 0.9 to 1) | `--dur-fast` | Instant |
| Sheet / dialog | Slide up 24px + fade | `--dur-slow`, `--ease-out` | Fade only, 0ms |
| Score update | Number counts up over `--dur-slow` | linear | Instant |
| Reconnect | Banner slide-down | `--dur-fast` | Instant |

Rules: animate only `transform` and `opacity` (plus `box-shadow` on select). Maximum 12 simultaneously animating elements. Honour both `prefers-reduced-motion: reduce` and the in-app `data-motion="reduce"` toggle (TOKENS.md §7). No animation conveys information that is not also in text (the banner and live region carry all of it).

## 9. Accessibility

Landmarks and order (DOM order differs from visual order on purpose, to put the actionable content first):
1. Skip link "Skip to my hand". 2. `header role=banner` (HUD, contract, menu). 3. `TurnBanner` (`role=status`). 4. `main` with `section aria-label="Table"` containing the trick area, then the stage panel (BidPanel / KittyPicker / ActionBar), then `section aria-label="Your hand"`. 5. `aside aria-label="Players"` (seat chips as a `<ul>`). 6. `aside aria-label="Scores"`. 7. Live regions (`#announce-polite`, `#announce-assertive`, visually hidden).

Roles:
- Hand: `role=listbox`, `aria-label="Your hand, 10 cards"`, `aria-orientation=horizontal`. Cards: `role=option`, `aria-label="Queen of Hearts, playable"` (names come from `Card.getName()`), `aria-selected`, `aria-disabled`, roving `tabindex`.
- Trick area: `role=group aria-label="Current trick"`; each card is an `<img role=img>` equivalent with label "Cy played King of Spades".
- Seat chip: `<li>` with an accessible name built as "Cy, declarer, team A, offline, 8 cards, bid 8 hearts".
- BidPanel: `role=grid`, cells `role=gridcell` buttons, labelled "7 hearts, 200 points, not available (leading bid is 200)".
- Dialogs/sheets: `role=dialog aria-modal` only when opened by the user; focus returns to the trigger on close. Round Summary is `role=region` until focused.
- Buttons use real `<button>`. Disabled buttons that carry a reason use `aria-disabled=true` plus `aria-describedby` to the reason text, so the reason is reachable.

Announcements (polite unless noted; each is one short sentence, all in a de-duplicating queue):
- Turn: "Your turn. Follow spades." / "Cy's turn." (only the local player gets "your turn" assertively, once).
- Play: "Cy played King of Spades." Trick end: "Alex wins the trick with the Ace of Spades. Team A has 3 tricks."
- Bid: "Bo passes." "Cy bids 7 hearts, 200 points."
- Presence: "Di disconnected." / "Di reconnected." Connection: "Connection lost. Reconnecting." (assertive) / "Back online."
- Errors (assertive): server `error`/`bid_error`/`kitty_error` text verbatim.
- Round end: "Round over. Contract made. Team A 520."
A "Announcements: all / mine / off" setting controls verbosity (default: all; spectators default to "mine" only for turn, plays on).

Other requirements: focus ring on every control (TOKENS `--c-focus`), never removed; `forced-colors: active` replaces tints and hatches with `CanvasText` borders and keeps the ring; text zoom to 200% re-flows the HUD to two lines without horizontal scroll (cards excepted); minimum text 12px; target size 44px; no timing-limited input (the app has no per-turn timers; if added, announce and allow extension); `lang` set on `<html>`; page `<title>` reflects stage and turn ("Your turn · 500").

## 10. Scores, teams, last trick

- **Header chip** always shows own team (or own score) and the contract: `8♥ 280 · Cy ▲` plus tricks won by the declaring side and tricks needed ("3/8"). Misère shows "Misère: 0 tricks".
- **ScoreBoard** (sheet on `pp`/`pl`, side panel on `dk`): rows = teams (or players). Columns: team marker + names, total, this round (live, from `round_scores`), bar to `targetScore` with a tick at the peg limit. Declaring side gets the `▲`.
- Team identity: letter + shape + colour (A ●, B ■, C ▲ in `--c-team-a/b/c`). On chips the badge is 16px; in the ScoreBoard 20px.
- **Last trick**: a `⟲` button (44px) in the HUD (`pp`/`pl`) and a thumbnail row in the right panel (`dk`). It opens a popover with the previous trick: cards in play order with owner initials under each, winner highlighted. Content comes from `past_tricks[last]`. A "All tricks" link lists them all with the same format (tricks won by team in group headings).
- **Round Summary persistence**: `past_tricks` and the final per-round scores arrive before the stage completes (§14 item 1), so the summary renders straight from the store with no client-side Round copy; `playerScores` and `winner` fill in when the stage-complete payload arrives. The next stage's `Bidding` messages populate behind it. If the user is the first bidder, a "Your turn to bid" chip pins above the sheet and tapping it minimises the sheet. The summary never blocks a bid.

## 11. Empty, error, disconnected, reconnecting

| Situation | Presentation |
|---|---|
| Connecting (first load) | Skeleton table (chips as grey pills, empty hand slots), "Connecting…" in the banner. No spinner-only screens. |
| Reconnecting (own socket) | Sticky top banner (`--c-warning`, icon + text "Reconnecting… your cards are safe"), the hand dims to 70% opacity with controls inert, a "Retry now" button after 5 s. On success the banner turns green "Back online" for 2 s. State is rebuilt from server replay (`onPlayerConnect` re-sends deck, hand, trick, scores). |
| Offline permanently (3 failed retries) | Full-width banner with "Leave" and "Retry". |
| Opponent disconnected | Chip: hollow ring glyph with a slash + "offline", name in `--c-text-muted`. When it is their turn: TurnBanner says "Waiting for Di (offline)". Their hand/bid state is unchanged. |
| Opponent reconnecting | Same chip with "…" animation (static dots under reduced motion). |
| Opponent has multiple devices | `connections > 1` shows a small "×2" next to presence; no other change. |
| Not enough players | Lobby: "Waiting for at least 2 players" disables Start. In-game: no change, server decides. |
| Room not found / ended | Full-page empty state: "This room doesn't exist or has ended" with [Create room] [Home]. |
| Room full (6 seated) | Join dialog offers "Join as spectator". |
| Name taken / invalid | Inline field error, `aria-describedby`. |
| Server error toast | Bottom toast above the action bar (`--z-toast`), 5 s, dismissible, also in the assertive live region. Messages come from `error`/`bid_error`/`kitty_error`. |
| Everyone passed | Toast "Everyone passed. New deal." and the hand returns to face-down. |
| Illegal or out-of-turn play by someone | The `reveal_card` card appears in the trick area flipped face-up for all players, with the server message and the offender's name. The card visibly returns to the offender's hand (marked "revealed"). The offender also sees a persistent `PenaltyBanner` "Play another card" (from the `error`). Both stay until the offender plays a legal card; no 4 s auto-dismiss. Announced politely (`aria-live=polite`, de-duplicated by the Announcer). Others see the message only. Reduced motion: no flip or return animation, state change only. |
| Empty trick area | Subtle outline of N card slots at the seat positions with the text "Waiting for Cy to lead" (leader's name). |
| Empty hand (spectator, or round end) | Shows card-back counts only. |

## 12. Spectator view

- Entry: join link as spectator, or "Join as spectator" when the table is full or a game is in progress (`onObserverConnect`).
- Layout identical to the player layout with `me = viewpoint`. The bottom dock shows the viewpoint seat's chip (large), face-down card stack with count, and last bid or tricks won. Spectators never see any hand face-up, except cards the rules reveal publicly (open-misère exposure is read from the bid config flag `revealsHand`, not hard-coded).
- A fixed "SPECTATING" tag (`--c-surface-2`, eye glyph) sits in the HUD. No action bar, no BidPanel (a read-only bid history replaces it), no Ready/Start controls.
- "View from here" on any chip rotates the table. A "Follow turn" toggle (default off) rotates so the player to act is at the bottom. Rotation uses the §3 algorithm and a `--dur-slow` crossfade.
- Spectator count appears as an "👁 3" chip in the HUD with a list on tap.
- Announcements: "mine" setting uses the viewpoint seat.

## 13. Settings (persisted in `localStorage`)

Theme (system/light/dark), suit palette (`four-colour` default / `classic` / `mono`), card size (S 0.9 / M 1 / L 1.15 multiplier on `cwMax` and `cwMin`), "Click to play" (mouse single click), motion (system/reduce), announcements verbosity, left-handed (swaps the action rail side in `pl`), sort order (suit-grouped / manual).

## 14. Open items for engineering (design depends on these server changes)

1. Round-end payload: decided. The server sends `past_tricks` and the final per-round scores before the stage completes (server change in progress). §10 relies on it.
2. Only if blocking: `drop_card` (reorder) is a todo in `Kitty.js`; until implemented, hand order is client-side only.
3. Only if blocking: kitty exchange: other players should receive anonymous "card moved" events (`Kitty.js` todo) to drive the face-down animation.
4. Only if blocking: joker suit choice in no-trumps is a todo in `Round.js`.
5. Later: a spectator role and a "next round" acknowledgement, to be agreed with the server owner. `reveal_card` is kept as the intended penalty for illegal and out-of-turn plays; there is nothing to suppress.
6. Decided yes, later: deck configs should expose a `revealsHand` flag for the open-misère bid and optional emblem ids for picture cards.
