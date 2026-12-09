# Handoff notes for the next worker

Read [PORT_TO_SOLID_2.md](/home/simeon/repos/500/docs/PORT_TO_SOLID_2.md) first, then this file. Nothing is committed. All work is in the working tree.

## Owner decisions
- Delete doodle (done). Cloudflare is the production server. Develop locally; ask the owner before any Cloudflare deploy.
- Illegal and out-of-turn plays are an intentional penalty. The server broadcasts `reveal_card`, the card stays in the offender's hand, and the turn stays open. The client must not block these plays. The design docs are already amended.
- Send `past_tricks` and final per-round scores before the stage completes (done in lib).
- Spectator role, next-round ack and `revealsHand` flag: later. Kitty `drop_card`, anonymous kitty-move events and joker suit choice: only if they block something.
- Delegate implementation to subagents, one phase each, with non-overlapping file ownership. Do core end-to-end play first and leave non-blockers to the end.

## Done
- Design spec: `docs/design/{DESIGN,TOKENS,COMPONENTS}.md`, amended for the penalty flow. Wireframes and card art have not been checked visually. Only 4-player wireframes exist.
- lib: round end now emits `hand`, `current_trick`, `past_tricks`, `player_scores`, `round_scores`, then `game:stage`. Tests were added in `test/unit/game/stage/RoundUnit.js` and `test/unit/game/GameRoundEndUnit.js`. Protocol is documented in `lib/PROTOCOL.md`. 117 unit tests pass and the cloudflare-worker tests and build pass.
- Phases 0 and 1 in `/solid`: scaffold, session wrapper, `GameProvider`, `gameStore`, `messages.js` reducer, Home/Join/Game routes, a working Lobby, placeholder Bidding/Kitty/Round. 34 vitest tests pass and `vite build` works. `scripts/dev-server.mjs` and `scripts/live-check.mjs` passed a live 3-player game up to one trick.
- Staged deletions: `/svelte`, `/doodle`, `vue/src/views/doodle`. `vue/src/main.js` doodle routes were removed. `/vue` was not rebuilt, so check it still builds with `npm i && npm run build` there.

## Corrections to the plan
- Use `@solidjs/vite-plugin@3.0.1` (not `vite-plugin-solid`), `@solidjs/web`, and `@solidjs/testing-library@next`. Versions: `solid-js` and `@solidjs/web` 2.0.5, `@solidjs/router` 2.0.1. `vitest@5` needs Node 22.12 or later.
- `server/standalone` is dead (old protocol, imports missing files). For local dev use `solid/scripts/dev-server.mjs`, which runs the real Cloudflare worker code in Node on port 8787. Consider deleting `server/standalone`.
- The worker accepts only `http://localhost:3000` and `https://legit.nz` as origins, so vite is pinned to port 3000. `VITE_API_URL` needs a scheme, for example `http://localhost:8787`.
- `test/` `npm test` crashes under Node 26 with mocha 8. Use `npx -y mocha@10 --recursive unit`.

## Solid 2.0 facts verified
- `createEffect(compute, apply)` is split. `onSettled` replaces `onMount` and can return a cleanup. The context is its own provider (`<Ctx value=...>`). `Loading` and `Errored` replace `Suspense` and `ErrorBoundary`. The `Errored` fallback receives an error accessor.
- `For` without `keyed` gives the raw item. `keyed={fn}` or `keyed={false}` gives accessors, read as `item()`.
- Store setters take drafts. Store writes inside an owned scope throw. Socket callbacks are outside any scope, so they are fine.
- Async memos must be read in a tracking scope. Reading one in a component body throws `PENDING_ASYNC_UNTRACKED_READ`.
- Class instances are proxied in stores, which breaks `#private` fields. `Card`, `Bid` and `DeckConfig` are wrapped with `markRaw` in `gameStore.js`.
- Dev warnings to avoid: `STRICT_READ_UNTRACKED` (top-level prop reads) and `IMMUTABLE_UPDATE_IN_STORE` (replacing an object with an equal copy; use the merge helpers in `messages.js`).
- Router 2.x is config-based: `createRouter({routes})`.

## Known issues and traps
- lib `createSession` always uses `wss://`, because it compares a string's `.protocol`. `solid/src/state/session.js` works around this. Better to fix it in lib.
- lib `createSession`'s promise never settles on close codes 4001 and 4004. The wrapper listens for close events instead.
- `SessionCollection[Symbol.iterator]` reads `this.sessions` but the field is `#sessions`. `User.close()` and kicking will throw. Fix it in lib.
- Round end sends `game:stage` "bidding" twice. This was already the case and has been left alone.
- The server does not re-send `current_trick` after a trick completes, so the last trick stays in the store until the next card. After a reconnect it sends `[]`. Round-end UI must account for this.
- The client must re-send `stage:mounted` on reconnect. The provider does this now, and Vue did not.
- Fix the player list `For` to use `keyed={p => p.id}` when the real UI replaces the placeholders.
- `Bidding.vue`'s `reveal_card` handler was dead code. The reveal is now stored in `state.reveal`.

## Next steps (core path only)
1. Verify `/vue` still builds, or decide to ignore it until cutover.
2. Phase 2 and 3: design tokens and base CSS, seat/table shell, `Card`, `layoutHand`, `Hand`, `Pile`, and a `/dev/cards` gallery. These can be separate subagents once tokens exist.
3. Phase 4: real Bidding, Kitty, Round, RoundSummary and GameOver, including `ConfirmPlay` and `PenaltyBanner` from COMPONENTS.md.
4. Play a full game with 3 to 5 players on phone and desktop. Ask the owner to deploy to Cloudflare for one test before cutover.
5. Later: spectator role, next-round ack, `revealsHand`, polish, remove `/vue`, update the README and devcontainer.
