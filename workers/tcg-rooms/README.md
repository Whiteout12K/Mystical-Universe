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

## Production validation

This Worker uses only the native Cloudflare runtime and shared local JavaScript. The sole direct npm development dependency is the pinned Wrangler CLI. Test-only dependencies and suites have been retired from the synced project; previous tests remain in Git history. Check changes in an external disposable snapshot from the repository root:

```sh
python3 scripts/local-tooling.py check
```

GitHub Actions runs the same Worker dry-run in its disposable runner. For behavior changes, review multiplayer privacy, room commands, SQLite persistence, reconnect behavior, and alarms; perform any temporary validation outside Google Drive. Never install npm packages or keep test fixtures in the synced checkout.

## Deploy

From the repository root, use these only when deployment is intended.

```sh
python3 scripts/local-tooling.py deploy-worker
python3 scripts/local-tooling.py deploy-pages
```

Deploy the room Worker first if its code changes. Its `v1` migration creates the SQLite Durable Object namespace. Pages uses the existing `mysticallegends` project and existing DB and Turnstile bindings in `wrangler.toml`. The Pages binding must reference `MatchRoom` in `mystical-tcg-rooms`. The tooling stages public assets and Pages Functions outside Drive. Authenticate Wrangler separately; never copy local secrets into the snapshot or upload the working directory. No per-match D1 migration is needed.

Keep existing storage fields backward compatible. If the catalog or engine changes during live matches, plan a versioned migration rather than trusting client state or silently changing saved cards. New room codes are six characters; the gateway retries collisions before returning a code. Existing ten-character invitations still resume their older rooms until expiry. Room codes are invitations, not authentication credentials.
