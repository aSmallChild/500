# Client/server protocol

Derived from `lib/server/Session.js`, `lib/game/Game.js`, `lib/game/GameStage.js` and `lib/game/stage/*.js`.

## Envelope

Every WebSocket frame is a JSON array `[event, data]`.

Server to client events:

| event            | data                                                                 | sent by |
|------------------|----------------------------------------------------------------------|---------|
| `game:players`   | `Player[]`                                                           | Game, to everyone on stage change, connect/disconnect, admin changes; to an observer on `stage:mounted` |
| `game:stage`     | stage name, lowercase: `lobby`, `bidding`, `kitty`, `round`          | Game, to everyone on stage change; to a player's session when it connects |
| `stage:action`   | `{actionName, actionData}`, see the per-stage tables below           | current stage |
| `internal_error` | `{stage, message, stack, event, actionName, actionData}`             | Game, to the session whose action threw |
| `pong`           | `{then, now, diff}`                                                  | Session, in reply to `ping` |
| `ping`           | timestamp                                                            | Session health check |

Client to server events:

| event          | data                                 | notes |
|----------------|--------------------------------------|-------|
| `stage:mounted`| none                                 | asks the current stage to (re)send its full state to this session |
| `stage:action` | `{actionName, actionData}`           | routed to the current stage |
| `game:action`  | `{actionName, actionData}`           | admin only: `grant_admin` (userId), `kick_player` (userId) |
| `ping`         | timestamp                            | |

## Serialized types

- `Card`: string, suit symbol + value, e.g. `"SA"`, `"H10"`, `"C7"`; the joker is `"$"`.
- `Bid`: string `"<call>:<points>"`, e.g. `"7S:140"`, `"P:0"` (pass). `<call>` is tricks + trump symbol + optional `!` + anti-trump symbol, or a special bid letter.
- `Player`: `{id, name, userId, connections, position, isAdmin, partner}` where `partner` is a position or undefined.
- `DeckConfig`: the raw deck config object (`totalHands`, `kittySize`, `cardsPerHand`, `targetScore`, `pegLimitFraction`, suits, special cards and bids).
- `CardsPlayed`: `[Card, position][]`, in play order.
- `Trick`: `{cardsPlayed: CardsPlayed, winnerPosition: number, winningCard: Card}`.
- Scores: `number[]` indexed by player position.

All messages below are `stage:action` messages, listed by `actionName`. "Mount" means the client sent `stage:mounted` (players and observers get the same state, plus the player-only items marked below).

## Lobby

| actionName      | actionData                              | when |
|-----------------|-----------------------------------------|------|
| `config`        | `DeckConfig`                            | mount; when the admin changes it or the player count changes (everyone) |
| `partners`      | `{[playerId]: requestedPartnerId}`      | mount; on partner request (everyone) |
| `ready_players` | `playerId[]`                            | mount; on ready toggle (everyone) |
| `player_scores` | scores                                  | mount, only after at least one round |
| `winner`        | `Player`                                | mount, only when the previous round ended the game |

Client actions: `partner` (playerId), `ready` (boolean), admin only: `start`, `config` (`{cardsPerHand, kittySize}`).

When a game is in progress the Lobby completes immediately on start, so clients go straight from `round` to `bidding`.

## Bidding

| actionName                         | actionData                              | when |
|------------------------------------|-----------------------------------------|------|
| `deck_config`                      | `DeckConfig`                            | mount; redeal (everyone) |
| `GameAction.PLACE_BID`             | `{player: Player, bid: Bid}`            | each bid, including automatic passes (everyone) |
| `bids`                             | `Bid[][]` indexed by position           | mount; redeal (everyone) |
| `current_bidder`                   | position                                | mount; after each bid (everyone) |
| `GameAction.PLAYERS_TAKEN_HANDS`   | `position[]`                            | mount; when someone looks at their hand (everyone) |
| `highest_bid`                      | `{position, bid: Bid}` (both may be null/undefined) | mount; new highest bid (everyone) |
| `player_scores`                    | scores                                  | mount, when scores exist |
| `GameAction.TAKE_HAND`             | `Card[]`                                | player only, after they looked at their hand |
| `bid_error`, `kitty_error`         | string                                  | offending session only |

Client actions: `GameAction.PLACE_BID` (Bid string), `GameAction.TAKE_HAND`, `GameAction.TAKE_KITTY`.

## Kitty

| actionName           | actionData                               | when |
|----------------------|------------------------------------------|------|
| `deck_config`        | `DeckConfig`                             | mount |
| `winning_bid`        | `{bid: Bid, bidderPosition}`             | mount |
| `player_scores`      | scores                                   | mount, when scores exist |
| `kitty`              | `Card[]`                                 | winning bidder only: mount, after each move |
| `hand`               | `Card[]`                                 | player only: mount, after each move (bidder) |
| `error`, `<action>_error` | string                              | offending session only |

Client actions (winning bidder only): `move_card` (`{card, from: 'hand' | 'kitty'}`), `call_partner`, `drop_card`, `done`.

## Round

On mount, in this order: `deck_config`, `winning_bid`, `past_tricks`, `current_trick`, `current_player_position`, `player_scores`, `round_scores`, then `hand` for players.

| actionName                | actionData                                   | when |
|---------------------------|----------------------------------------------|------|
| `deck_config`             | `DeckConfig`                                 | mount |
| `winning_bid`             | `{bid: Bid, bidderPosition}`                 | mount |
| `past_tricks`             | `Trick[]` (all completed tricks so far)      | mount; after every completed trick (everyone) |
| `current_trick`           | `CardsPlayed`                                | mount; after every card played (everyone) |
| `current_player_position` | position                                     | mount; after every legal play except the last card of the round (everyone) |
| `player_scores`           | scores (totals before this round while it is in progress; new totals at round end) | mount; at round end (everyone) |
| `round_scores`            | scores for this round, as if it ended now    | mount; after every completed trick, final values at round end (everyone) |
| `hand`                    | `Card[]`                                     | player only: mount; after they play a card |
| `reveal_card`             | `{card: Card, player: Player, message}`      | everyone, when a card is played out of turn or without following suit |
| `error`                   | string                                       | offending session only |

Client action: `GameEvents.PLAY_CARD` (`{card: Card, from: 'hand'}`).

### Illegal plays

A card played out of turn, or a card that does not follow suit while the player holds the led suit:

1. `reveal_card` to everyone (`message` says which rule was broken).
2. `error` to the offending session only (`"It is not your turn to play."` or `"Must follow suit."`).

The card stays in the player's hand, no `hand`/`current_trick`/`current_player_position` is sent, and the turn does not change. This is intentional: the card is revealed as a penalty.

Playing a card the player does not hold, or `from` other than `'hand'`, sends only `error` to the offending session.

### Round end

When the last card of the round is played, everyone receives, in this order:

1. `stage:action` `hand` (the last player's now empty hand, to that player's sessions only)
2. `stage:action` `current_trick`: the complete last trick
3. `stage:action` `past_tricks`: all `cardsPerHand` tricks, including the last one
4. `stage:action` `player_scores`: new totals after this round
5. `stage:action` `round_scores`: final scores for this round
6. `game:stage` `bidding` and `game:players` (the Lobby is skipped while a game is in progress). Because the Lobby completes from inside its own start, `game:stage` `bidding` and `game:players` are sent a second time.

If the round ended the game, step 6 is `game:stage` `lobby` and `game:players` instead; the Lobby then sends `player_scores` and `winner` on mount.

No `current_player_position` is sent for the finished round. A client that mounts after step 6 is in the next stage and does not get `past_tricks` or `round_scores`; Bidding, Kitty and Lobby send the updated `player_scores` on mount.
