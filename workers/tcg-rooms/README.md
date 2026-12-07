# Mystical Legends online rooms

`MatchRoom` is the authoritative server for a two-player duel. The website's Pages Function calls it through the `TCG_ROOMS` binding. The public Worker URL exposes health information only; it cannot accept a player identity or access a room.

## Files

- `src/worker.js`: SQL persistence, hibernating WebSockets, connection presence, alarms, and bounded public replay storage.
- `src/game-room.js`: pure room commands, authorization, engine calls, and private player projections.
- `../../functions/api/tcg/[[path]].js`: same-origin API gateway and authenticated/guest identities.
- `../../webpages/apps/tcg/game/online/protocol.js`: shared limits and code format. Change timeout and transport limits here.
- `../../webpages/apps/tcg/game/online/client.js`: reconnect/backoff, command acknowledgements, cookie preferences, and HTTP helpers.
- `../../webpages/apps/tcg/game/online/engine-bridge.js`: routes mutations to the server online and uses the shared engine locally. Read metadata comes from the server; never reconstruct hidden cards in the browser.
- `../../webpages/apps/tcg/game/online/deck-form.js`: names, preset/saved decks, and deck-code/file imports.
- `../../webpages/apps/tcg/shared/deck-code.js`: import/export and published-catalog deck validation.

## Identity and reconnect

A same-origin GET `/api/tcg/session` establishes a random, Secure, HttpOnly, SameSite=Lax guest cookie for 30 days. The gateway hashes it before passing it to a room. A signed-in session adds the authenticated account ID; a guest seat can subsequently link to that account. Names, selected decks, and the last room code are stored in separate preference cookies. Clearing cookies loses an unlinked guest seat. Possession of a room code permits joining the second seat while the room is waiting; it never permits replacing an occupied seat or spectating private hands.

Only one live socket is allowed per seat. Reconnecting restores the current authoritative revision. Commands have IDs and expected revisions: the latest 32 IDs per seat are deduplicated, and stale moves are rejected. Moves are saved before broadcasting. Clients see only their own hand, a sorted multiset of their remaining deck, public board/discards, and available action metadata. Facedown material IDs and opposing search results are stripped from projections and public replays.

## Lifetime and storage

Both seats disconnected for 10 minutes ends a room. Heartbeats are auto-replied to through the hibernation API every 30 seconds; the watchdog closes stale sockets after 100 seconds, checked at roughly one-minute intervals. A room has a 24-hour hard lifetime. Ended rooms retain up to 100 public replay frames and 1,200 log events for another 24 hours, then an alarm deletes their storage. Presence heartbeats never run game logic or write SQL. Active-room watchdog alarms perform the cleanup checks.

Online matches use Durable Object SQLite, not D1. D1 is consulted only for existing authenticated account sessions and existing profile/deck operations. Never put authentication tokens or card hands into logs.

## Development and verification

From the repository root:

```sh
npm ci --prefix workers/tcg-rooms
npm test --prefix workers/tcg-rooms
npm run check --prefix workers/tcg-rooms
node --test tests/test-tcg-online.mjs tests/test-tcg-quality-of-life.mjs tests/test-tcg-interactions.mjs
```

Run `npm run dev --prefix workers/tcg-rooms` in one terminal and `workers/tcg-rooms/node_modules/.bin/wrangler pages dev . --port 8793` in another. Local Wrangler connects the Pages binding to the running room Worker. Use localhost and 127.0.0.1 as separate guest cookie jars for two-player browser QA. Test create/join, imports, paid moves, attacks/reactions/blocking, reload/reconnect, direct replay, and mobile layout.

Runtime tests cover private projections, authorization, command retries, complete games through accepted commands, real SQLite and WebSocket handling, abandonment alarms, and construction of a fresh room instance over stored state and socket attachments. The beta test integration's eviction helper hangs with open sockets in this installed version, so the cold-constructor test explicitly reconstructs the instance instead of relying on that helper.

## Deploy

Deploy the room Worker first (`npm run deploy --prefix workers/tcg-rooms`). Its `v1` migration creates the SQLite Durable Object namespace. Then deploy the existing `mysticallegends` Pages project from the repository root, preserving its DB and Turnstile bindings in `wrangler.toml`. The Pages binding must reference `MatchRoom` in `mystical-tcg-rooms`. `python3 scripts/build-pages.py` creates `.pages-dist/` with public website files only. Deploy with `workers/tcg-rooms/node_modules/.bin/wrangler pages deploy .pages-dist --project-name mysticallegends --branch main --commit-dirty=true`. Pages Functions are compiled from the repository root separately. Never directly upload the working directory, which can contain local credentials. No per-match D1 migration is needed.

Keep existing storage fields backward compatible. If the catalog or engine changes during live matches, plan a versioned migration rather than trusting client state or silently changing saved cards. New room codes are six characters; the gateway retries collisions before returning a code. Existing ten-character invitations still resume their older rooms until expiry. Room codes are invitations, not authentication credentials.
