# 500 client (Solid 2.0)

## Requirements

Node 22.12 or later. Vitest 5 does not run on older versions.

## Run locally with a game server

Install once:

```sh
cd solid
npm install
cp .env.sample .env
```

`.env` sets `VITE_API_URL=http://localhost:8787`. The value must include the scheme.

Start the game server in one terminal:

```sh
cd solid
npm run dev:server
```

This runs the real Cloudflare worker code (`server/cloudflare-worker/src`) in Node on port 8787, with in-memory lobbies. Restarting it drops all games. Set `PORT` to change the port, and update `VITE_API_URL` to match.

Start the client in a second terminal:

```sh
cd solid
npm run dev
```

Open http://localhost:3000. Create a game, then open the join link in other browser windows (or private windows, so each has its own player credentials) to add players.

### Origins

The worker only accepts requests from `http://localhost:3000` and `https://legit.nz`, so vite is pinned to port 3000 and fails if the port is taken. To load the app from another host, such as a phone on your LAN using the address `npm run dev` prints, start the server with any origin allowed:

```sh
ORIGIN_OVERRIDE=1 npm run dev:server
```

For a phone, also set `VITE_API_URL` to your machine's LAN address, for example `http://192.168.1.20:8787`, and restart `npm run dev`.

`server/standalone` is out of date and does not work with this client.

## Tests and checks

```sh
npm test          # vitest unit and component tests
npm run build     # production build into dist/
```

Live socket check: plays a 3-player game up to one finished trick against a running server. Node's `fetch` sends no `Origin` header, so the server needs `ORIGIN_OVERRIDE=1`:

```sh
ORIGIN_OVERRIDE=1 npm run dev:server     # terminal 1
node scripts/live-check.mjs              # terminal 2, API=http://host:port to override
```

Card gallery for visual checks: http://localhost:3000/dev/cards

## Production

The production server is the Cloudflare worker in `server/cloudflare-worker`. Ask the owner before deploying.
