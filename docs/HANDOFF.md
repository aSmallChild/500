# Handoff notes for the next worker

Read [PORT_TO_SOLID_2.md](/home/simeon/repos/500/docs/PORT_TO_SOLID_2.md) first, then this file. All work up to this point is in commit `25bd6d9` on `master`, which has been pushed.

## Owner decisions
- Doodle is deleted. Cloudflare is the production server. Develop locally and ask the owner before any Cloudflare deploy.
- Illegal and out-of-turn plays are an intentional penalty. The server broadcasts `reveal_card`, the card stays in the offender's hand, and the turn stays open. The client must not block these plays.
- Spectator role, next-round ack and the `revealsHand` flag come later. Kitty `drop_card`, anonymous kitty-move events and joker suit choice are only needed if they block something.
- Delegate implementation to subagents, one phase each, with file ownership that does not overlap.

## Current state
Phases 0 to 4 of the plan are written. In `/solid`, `npm test` passes 139 tests in 12 files, and `npx vite build` works. `scripts/live-check.mjs` played a live 3-player game up to the end of one trick against the dev server. **No one has played a full game in a browser yet.** That is the main open item.

### What exists in `/solid/src`
- `state/`: `session.js`, `GameProvider.jsx`, `gameStore.js` and `messages.js`, which is the reducer.
  - The store now also has `roundSummary`, `roundHistory` and `summaryCount`.
  - `roundSummary` is a snapshot of `pastTricks`, scores and the bid. It is taken just before the round-end stage reset wipes them, and only if all `cardsPerHand` tricks were played.
  - `roundHistory` resets on the lobby to bidding transition and is lost on reload.
- `styles/tokens.css` and `base.css`.
- `components/ui/`: `Button`, `Dialog`, `Toast` and `toasts.js`. `ToastRegion` is **not mounted** in `App.jsx` yet.
- `components/table/`: `PlayerChip`, `Seat`, `Table`, `TurnBanner` and `TrickArea`.
  - `seats.js` has `seatsRelativeToMe(count, me)` for 2 to 6 players. It places seats on an ellipse inside the table box.
  - The phone and tablet container-query grids from DESIGN.md §3 are not built. Neither is the compact opponent row.
- `components/cards/`: `Card`, `SpriteSheet` (rendered once in `App`), `Hand`, `Pile`, `layoutHand.js`, `cardFace.js`, `flip.js` and `animationQueue.js`.
  - `Hand` uses a single pointer-event code path for mouse and touch, plus keyboard support. `legal` is only a visual hint, so `onPlay` fires for every card.
  - Manual reorder (`onReorder`) is not built.
- `components/bids/`: `BidPanel`, built from `Bid.getAvondaleBids(deckConfig)`. The design's `role=grid` arrow-key navigation is not built.
- `components/round/`: `ConfirmPlay`, `PenaltyBanner` and `LastTrick`.
- `components/scores/`: `ScoreBoard` and `scoreRows.js`. The old `components/Scores.jsx` is still used by Lobby, Bidding and Round. Replace it with `ScoreBoard` and then delete it.
- `stages/`:
  - **Lobby:** ready, admin, kick, rule steppers, and partner selection for even tables of 4 or more players.
  - **Bidding.**
  - **Kitty:** the declarer moves cards with `move_card`. Everyone else sees a face-down `Pile`.
  - **Round:**
    - Illegal plays open `ConfirmPlay`. Confirming sends the card anyway.
    - A reveal shows to everyone in the trick area.
    - `Round` hides a stale reveal when the trick, the past-trick count or the turn changes.
    - It detects a completed trick by comparing `currentTrick` with the last entry of `pastTricks`.
  - **RoundSummary:** a non-modal dialog over the next stage. It closes on Continue, Esc or after 45 seconds.
  - **GameOver:** shown when the stage returns to `lobby` with `roundSummary.gameOver` set, or when `winner` and `scores` are present after a reconnect. It sends `stage:mounted` itself so that `winner` still arrives. There is no "play again", because the server cannot reset a game.
- `routes/DevCards.jsx` is the `/dev/cards` gallery. It has been checked only at about 1000px wide.
- `routes/Game.jsx` decides when to show the summary and the game-over screen.

### Browser QA (interrupted)
A QA agent began driving headless browsers through full games and was cancelled before it reported. Before stopping, it edited `components/table/Table.jsx`, `Table.module.css` and `stages/Round.module.css`, and those edits are committed. Its screenshots may still be in `/tmp/qa/` (machine-local), for example `n3_360_Ann_*.png` and `ill_*.png`. Nobody has reviewed them.

## Running locally
- Server: `cd solid; ORIGIN_OVERRIDE=1 node scripts/dev-server.mjs` runs the real Cloudflare worker code in Node on port 8787.
  - `ORIGIN_OVERRIDE=1` is needed for `live-check.mjs`, because Node's `fetch` sends no `Origin` header. Without it the worker returns 400 with an empty body, and the script fails with "Unexpected end of JSON input".
- Client: vite is pinned to port 3000, because the worker only accepts `http://localhost:3000` and `https://legit.nz` as origins. `VITE_API_URL` needs a scheme, for example `http://localhost:8787`.
- Live check: `cd solid; node scripts/live-check.mjs`.
- lib tests: `cd test; npx -y mocha@10 --recursive unit`. mocha 8 crashes under Node 26.
- `server/standalone` is dead code (old protocol). Consider deleting it.
- The shell is fish. It has no heredocs, and `$(...)` is not allowed in command position.

## Solid 2.0 facts verified
- Packages: `@solidjs/vite-plugin@3.0.1`, `@solidjs/web` and `solid-js` 2.0.5, `@solidjs/router` 2.0.1 (config based, `createRouter({routes})`), `@solidjs/testing-library@next`. `vitest@5` needs Node 22.12 or later.
- `createEffect(compute, apply)` is split into two functions. `onSettled` replaces `onMount` and can return a cleanup. A context is its own provider (`<Ctx value=...>`). `Loading` and `Errored` replace `Suspense` and `ErrorBoundary`.
- `For` without `keyed` passes the raw item. With `keyed={fn}` or `keyed={false}` it passes accessors.
- Store setters take drafts. Store writes inside an owned scope throw, but socket callbacks run outside any scope, so they are fine.
- Async memos must be read in a tracking scope. Otherwise Solid throws `PENDING_ASYNC_UNTRACKED_READ`.
- Class instances get proxied in stores, which breaks `#private` fields. `Card`, `Bid` and `DeckConfig` are wrapped with `markRaw`.
- Dev warnings to avoid:
  - `STRICT_READ_UNTRACKED`: avoid top-level prop reads and don't destructure props.
  - `IMMUTABLE_UPDATE_IN_STORE`: use the merge helpers in `messages.js`.
- `splitProps` was not found in the 2.0 exports.

## Known issues and traps
- **lib bugs, still open:**
  - `SessionCollection[Symbol.iterator]` reads `this.sessions`, but the field is `#sessions`, so `User.close()` and kicking a player throw.
  - `createSession` always uses `wss://`. `solid/src/state/session.js` works around it.
  - `createSession`'s promise never settles on close codes 4001 and 4004. The wrapper listens for close events instead.
- The server sends `game:stage` "bidding" twice at round end. The reducer ignores the repeat.
- The server does not re-send `current_trick` after a trick completes, and sends `[]` after a reconnect. Round and RoundSummary handle this.
- `state.reveal` is never cleared by the reducer. Clearing it on legal progress in `messages.js` would let Round drop its workaround.
- The client re-sends `stage:mounted` on reconnect, which the provider handles.
- `src/test/flow.js` `playTrick` crashes on the last trick of a round. The round-end tests use a local `playLastTrick` instead.
- The Start button label is "Start", not "Start game", because `connection.test.jsx` matches the exact text.

## Next steps
1. Play full games in a browser with 3, 4 and 5 players at 360x640 and 1440x900. Cover lobby, bidding, kitty, every trick, the summary, the next round and game over. Also test an illegal play and a reload mid-round. Fix what breaks. A lower target score in the lobby config shortens the game.
2. Mount `ToastRegion`, replace `Scores.jsx` with `ScoreBoard`, and clear `reveal` in the reducer.
3. Fix the lib bugs listed above, with tests, and keep the cloudflare-worker build green.
4. Ask the owner to deploy to Cloudflare for one test before cutover.
5. Later: spectator role, next-round ack, `revealsHand`, phone and tablet table grids, bid grid keyboard navigation, hand reorder, removing `/vue` (it still builds), deleting `server/standalone`, and updating the README and devcontainer.
