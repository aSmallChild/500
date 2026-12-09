# Plan: port the 500 client to Solid 2.0

Companion design spec: [docs/design/DESIGN.md](/home/simeon/repos/500/docs/design/DESIGN.md), [TOKENS.md](/home/simeon/repos/500/docs/design/TOKENS.md), [COMPONENTS.md](/home/simeon/repos/500/docs/design/COMPONENTS.md).

## Decisions

- **Target:** `solid-js@2.0.5` (npm `latest`), `@solidjs/router@2.0.1`, `vite-plugin-solid`. Vitest with `@solidjs/testing-library` for tests. Confirm exact APIs against the 2.0 docs at the start of phase 0, since much of the 2.0 surface (async primitives, split effects, store setters) differs from 1.x.
- **New app in `/solid`.** `/vue` stays runnable until parity, then is deleted. `/svelte` is abandoned and is deleted in phase 0.
- **Look and feel is new.** Follows the design spec, not the Vue CSS. `vue/css/base.scss` is not ported.
- **Server and `/lib` are unchanged** except for the small protocol additions in the design spec (section 14). `lib/` is plain ESM and framework-free, so it is imported as is.
- **Plain CSS with custom properties** (from TOKENS.md) and CSS modules per component. Drop `naive-ui` and `sass`. No component library.
- **Rendering cards:** Solid components that render SVG/DOM declaratively. The imperative `CardSVG` + `createCardSvg` + manual FLIP in `CardGroup.vue` is replaced, not ported (see "Cards and animation").

## What exists today (Vue)

| Area | Vue file | Port approach |
|---|---|---|
| Socket/session | `lib/client/createSession.js` (framework-free) | Keep. Wrap in one Solid module. |
| Players state | `GameStage/common.js` (module-level refs) | Store in a context provider. |
| Game shell, routing | `views/Game.vue`, `MainMenu.vue`, `JoinGame.vue`, `App.vue`, `main.js` | Router + `GameProvider`. |
| Stages | `Lobby`, `Bidding`, `Kitty`, `Round` `.vue` | One component each, driven by one game store. |
| Cards | `CardGroup.vue`, `CardSvgDefs.vue`, `lib/view/*` | Rewrite as `Card`, `Hand`, `Pile`. |
| Bid UI | `BidSelector.vue` | Rewrite, config-driven. |
| Scores | `Scores.vue` | Rewrite per design. |
| Tests | `Bidding.test.js` (vitest) | Port to `@solidjs/testing-library`. |
| Doodles | `views/doodle/*`, `/doodle` | Delete (confirmed). |

The Vue stage components hold their own state and expose `gameAction`/`stageAction` through `defineExpose`, called by `Game.vue` via a template ref. That imperative coupling is the main thing that must change.

## Target architecture

```
solid/
  index.html
  vite.config.js
  src/
    index.jsx
    App.jsx                    router + providers
    routes/ Home, Join, Game
    state/
      session.js               wraps lib/client/createSession.js
      GameProvider.jsx         context: connection, players, stage, me
      gameStore.js             one createStore holding all server state
      messages.js              server event -> store updates (pure, testable)
    stages/ Lobby, Bidding, Kitty, Round, RoundSummary, GameOver
    components/
      table/ Table, Seat, PlayerChip, TurnBanner, TrickArea
      cards/ Card, Hand, Pile, layoutHand.js
      bids/ BidPanel
      scores/ ScoreBoard
      ui/ Button, Dialog, Toast
    styles/ tokens.css, base.css
```

### State model

- One `createStore` for server-derived state: `connection`, `players`, `userId`, `stage`, `deckConfig`, `hand`, `kitty`, `bids`, `winningBid`, `currentTrick`, `pastTricks`, `playerTurn`, `scores`, `roundScores`.
- `messages.js` is a pure reducer: `(store, event, data) => void` using the 2.0 store setter. It replaces the `switch` in `Game.vue` and the per-stage `stageAction` switches. Stages no longer expose methods. They read the store and call `sendStageAction()`.
- Derived values (`currentPlayer`, `isMyTurn`, `legalCards`, `seatsRelativeToMe`) are `createMemo`.
- Socket messages arrive outside any reactive scope. In 2.0, writes are batched and flushed in a microtask. Where ordering matters (for example `deck_config` must be applied before `hand`), apply them in one store update in the reducer, and call `flush()` only if a test or the animation queue needs to read the DOM synchronously.
- Deserialisation (`Card.fromString(str, deckConfig)`) is done in the reducer, once, so components receive `Card` objects. Cards are keyed by `card.id`.

### Connection and async

- `createSession` is callback based. Wrap it in an `onMount`/`onCleanup` lifecycle inside `GameProvider`. Close codes 4001 and 4004 map to `Errored` states with the redirects the Vue code has today.
- Initial join (credentials from `localStorage`, `createSession` resolving) is the one real async value. Model it as an async memo and render under `Loading`, with `Errored` for failure. Do not model the stream of socket events as async.
- Reconnect: the server re-sends stage state on `stage:mounted`. Keep that handshake. Send it from a mount-time effect in each stage via a shared `useStageMounted()` helper, not from every stage by hand.
- Use `createOptimistic` only if the design's two-step play wants instant visual feedback. The design blocks illegal plays client-side and waits for the server echo, so start without it.

### Cards and animation

- `Card` renders one face from props (`card`, `size`, `state`, `faceDown`). Suit art and the design's rail layout are static SVG/CSS. The `<defs>` sprite from `CardSvgDefs.vue` becomes one `<svg><symbol>` sheet rendered once in `App`.
- `Hand` calls `layoutHand()` (pure function from the design: container size, card count, pointer type -> card width, overlap, rows). It uses a `ResizeObserver` inside `onMount`/`onCleanup`. This function is unit tested without a DOM.
- Moves between zones (hand -> trick, kitty -> hand) use a FLIP helper: record rects of keyed cards before an update, and animate from the old rect after. Use `For` keyed by card id so DOM nodes persist and move. The queue in the design (one visual step at a time, server model updates immediately) is a small module `animationQueue.js`. Honour `prefers-reduced-motion`.
- Drag and drop: pointer events with a single code path for mouse and touch. HTML5 `dragstart`/`drop` from `CardGroup.vue` does not work on touch, so it is not ported. Keyboard: arrow keys and Enter, per the design.

## Phases

Each phase ends with something runnable and a green `npm test`.

**Phase 0: scaffold (small).** Create `/solid` with Vite, `vite-plugin-solid`, Vitest, router. Add `lib` as `file:../lib`. Copy `.env.sample`. Delete `/svelte`. Add a CI/test script that runs lib, server and solid tests. Smoke test: app renders and connects to the standalone server.

**Phase 1: state and connection.** `session.js`, `GameProvider`, `gameStore`, `messages.js`. Home and Join routes. Unit tests for `messages.js` using recorded event sequences from `test/util/stage.js` and the existing lib stage tests. Exit: Lobby shows live players from a real server.

**Phase 2: design foundation.** `tokens.css`, `base.css`, `Button`, `Dialog`, `Toast`, `PlayerChip`, `Seat`, `Table` shell with the seat algorithm. Tests for seat placement for 2 to 6 players.

**Phase 3: cards.** `Card` (all states), `layoutHand`, `Hand`, `Pile`, sprite sheet. Visual gallery route `/dev/cards` that shows every card state at phone, tablet and desktop widths. Tests for `layoutHand` across the size table in DESIGN.md. Exit: gallery matches the spec at 360x640 and 1440x900.

**Phase 4: stages, in play order.**
1. Lobby (join, ready, admin actions, kick, team assignment).
2. Bidding (`BidPanel` generated from `deckConfig`; port `Bidding.test.js`).
3. Kitty (select cards to swap; needs the server's `drop_card` change if the design's reorder is kept).
4. Round (trick area, turn banner, legal-card highlighting, last trick, play flow).
5. RoundSummary and GameOver (needs the round-end payload).

**Phase 5: multiplayer polish.** Spectator view, disconnect and reconnect states, 3/5/6 player layouts, live-region announcements, reduced motion.

**Phase 6: parity and cutover.** Play full games with 3, 4 and 5 players across a phone, a tablet and a desktop browser. Compare against the feature list above. Remove `/vue`, update the root README and devcontainer.

## Server and protocol changes (decided)

Land each as its own commit under `lib/` with unit tests, only when the phase needs it.

**Core path (do now):**
- Round-end: send `past_tricks` and the final per-round scores before the stage completes (needed in phase 4.5).
- `reveal_card` on an illegal play is intended: it is the penalty. The offender must take the card back and play another. The client must therefore NOT block illegal plays. It shows the revealed card to everyone, returns it to the offender's hand, and keeps the turn open. Verify `Round.js` supports take-back and add it if it does not. DESIGN.md sections 7 and 14 are amended to match.

**Do later, after core end-to-end play works:**
- Spectator role, next-round acknowledgement, `revealsHand` flag in deck config (decided yes).

**Only if they block a phase:**
- Kitty `drop_card` reorder, anonymous kitty-move events, joker suit choice in no-trumps.

## Dev setup and deploys

- Develop against the standalone server (`server/standalone`). No deploys needed, fast restarts.
- Cloudflare worker (`server/cloudflare-worker`) is the production target. The agents will not deploy. Needed from you: a deploy when a protocol change must be tested on Cloudflare (at least once before cutover, and after any change to `lib/`). Keep the worker compiling after each `lib/` change.

## Working method

All implementation is delegated to subagents, one phase or task each, with a self-contained brief and file ownership that does not overlap. Non-core items (phase 5, optional server items, polish) wait until the end-to-end game is playable.

## Risks and mitigations

- **2.0 API drift.** Pin exact versions. Do phase 0 with a throwaway counter plus a store-driven list to validate batching, `For`, `Loading` and the effect split before committing to the structure.
- **Batched writes break ordering assumptions.** Keep all message handling in one reducer so ordering is explicit, and test it.
- **Router 2.x is newer than most docs.** Routes are only three, so use the simplest API and avoid data-loading features.
- **Animation regressions.** Vue code has a known todo about NaN translations. A rewrite with keyed `For` and a FLIP helper avoids that, but it needs a visual check at each phase.
- **Rules still changing.** Keep rules-specific values in `deckConfig` and scoring data, never in components. Phase 4 components must not hardcode bid grids, suits or kitty size.
- **Design not visually verified.** The design agent did not render the wireframes or card art. Review the phase 3 gallery with the design spec before building stages on it.

## Resolved questions

- Doodle: not needed. Delete `/doodle` and `vue/src/views/doodle` in phase 0.
- Deploy target: Cloudflare. Develop on the standalone server.
