# Mystical Legends Card Game: quality-of-life features

Read this guide before modifying play, recovery, AI, deck guidance, or preferences. `ABILITIES.md` describes the rules engine and card schema. `tcg-cards.json` remains the card source of truth. Work on `main` according to the repository's root `AGENTS.md`.

## File map

| Responsibility | File |
| --- | --- |
| Selection defaults, explicit-cost choices and direct payment flow | `game/features/action-flow.js` |
| Feature defaults, preference validation, AI presets, size limits | `game/features/settings.js` |
| Playability reasons, suggested payment, engine-backed attack forecast, pending effects | `game/features/action-guidance.js` |
| Arrow-key selection and expanded-card browsing | `game/features/keyboard.js` |
| Versioned local match save, replay checkpoint capture, storage failures | `game/features/match-session.js` |
| Read-only public-board replay UI | `game/features/replay.js` |
| Finished-match balance results and aggregates | `game/features/balance.js` |
| Practice board definitions and starting configurations | `game/features/practice.js` |
| Short optional explanations of automated moves | `game/features/ai-explanations.js` |
| Settings, effects, practice and balance panels; JSON export | `game/features/panels.js` |
| Feature UI styles | `game/features/features.css` |
| Deck errors, composition, compatible suggestions | `game/features/deck-insights.js` |
| Deck editor/view UI and integration | `game/saved-decks.js` |
| Effect diagnostics and jump-to-paragraph hints | `editor/validation.js`, `editor/app.js` |
| Final save validation | `editor/model.js` |
| AI legal candidate search | `game/ai.js`, `game/ai-choices.js` |
| Touch scrubbing and persistent raised hand card | `game/hand-fan.js` |
| Engine state restoration and UID/event-reference repair | `game/engine.js` → `restoreGame` |
| UI orchestration and draft confirmation | `game/play.js` |
| Public card-game title color/size | `site.css` |

## Settings and entry points

Settings are available from the mode menu and the duel's Menu button. Defaults are centralized in `featureDefaults`; AI budgets in `aiLevels`; storage/replay bounds in `featureLimits`. Do not add isolated localStorage preferences in UI files.

| Preference | Default | Effect |
| --- | --- | --- |
| `confirmBlocks` | on | Confirm a blocker before incoming damage resolves. Paid plays commit directly from mana selection. Older `confirmActions` values migrate to this blocking preference. |
| `smartMana` | on | Suggest a payment preserving elements needed by the hand. |
| `preserveMana` | none | Additional element preservation preference; mandatory colored costs still apply. |
| `handLock` | on | Keep the scrubbed hand card raised after inspection. Dismiss Selection clears it. |
| `keyboardCards` | on | Left/Right cycle cards; Up/Down switch own field/hand or visible armory; Home/End jump. Works inside an expanded card too. Enter/Space inspect using the existing card handler. Form inputs and choice/settings dialogs keep their normal keys. |
| `autosave` | on | Persist the current match locally after state changes and on page hide. |
| `aiDifficulty` | standard | Practice uses fewer evaluations and a weaker positive candidate; Standard searches follow-ups; Tactician evaluates a broader set and more follow-ups. All run the same legal engine. |
| `explainAI` | off | Add a brief rationale to move announcements. |
| `trackBalance` | on | Retain up to 100 completed non-practice results locally. |

Preferences are device-local (`ml-tcg-settings-v1`). Match and balance keys include the active profile's mode and ID, or `guest`. Decks retain their existing profile/D1 persistence path; match saves and balance results are not uploaded.

## Action safety and previews

Selection controls and mana inputs are drafts. Dropdowns show a default target explicitly; tapping a dropdown opens the card grid, and tapping a choice selects it and closes that grid. Details is an optional inspection action. Sacrifice and discard costs require an explicit choice. Pay never opens target pickers automatically. Paid plays, attachments, equipment and abilities open one mana screen, whose Pay button commits immediately; there is no second review window. Free actions resolve directly. Small inline Undo controls restore selection/payment drafts without rewinding resolved actions. The blocking confirmation and attack forecast remain separate combat choices.

Attack forecasts clone the current state and call the real `attack`, `legalTargets`, and `damagePreview` functions. They show possible recipients, expected HP damage, survival, Charged discharge, and the resting consequence. The defender still chooses recipients; optional reactions may change estimates. Do not maintain a second damage formula in UI code. Forecasts must never mutate the live match or reveal private opposing hands.

Playable hand cards have a glow following the actual card frame and a reason in inspection when unavailable. Field cards with available effects or attacks get a small action mark. Do not disable opening an unplayable card: it still needs to be readable. Effects & Durations lists pending paid reactions, statuses and modifier expiry owners. Charged persists until its discharge rule resolves, unlike timed statuses.

## Save, refresh and connection recovery

There is one local saved duel per profile. Starting another unfinished duel presents a choice to resume the existing one or replace it. A practice duel also uses this slot and requires the same replacement choice. Auto never resumes itself after a reload; the human must explicitly enable it again.

`beginDuel` starts/restores the session. `captureMatch` captures each changed log/turn/reaction state. Serialization is debounced; pagehide/hidden-tab events flush pending writes. The duel tab stores its active save ID in sessionStorage, allowing a refresh to resume directly. The mode menu provides Resume Match or the most recent completed result/replay. Shared-screen games return through a private handoff before showing a hand.

`restoreGame` advances the engine UID serial beyond saved/live/historical IDs and reconnects saved reaction event card references to their actual field objects. Any new out-of-object runtime state must get a restoration hook here. Never call `createGame` and then copy just HP/hand onto it: pending choices, modifiers, skill attachments, and use limits must survive too.

A card-library signature prevents loading a match against changed card rules. Storage failure is nonfatal and visibly reported. Save revisions reject stale writes from another resumed tab; reopen through Resume Match to use the latest stored state. The current game runs on this device, even when served online: offline/online events update connection status without resetting the board. There is no remote multiplayer transport to reconnect yet. Future remote multiplayer requires an authoritative server snapshot/revision protocol; local autosave is not that protocol.

## Replay and balance

Replay checkpoints contain public boards, current stats/attachments/statuses, mana, and private-zone counts. They do not display private hand/deck identities. At most 100 checkpoints are retained; older ones are trimmed in a long match. Replay is read-only, including card inspections. The battle log retains its event hierarchy and separate HTML export.

The balance notebook deduplicates by match ID and excludes practice. It summarizes per-deck wins, match length, matches with six consecutive turns without HP damage, and cards left unused in hand/deck. Raw local results include discard information and can be exported as JSON or cleared. These observations are samples, not a declaration that a deck is balanced. Do not add hidden analytics uploads.

## Deck and effect editing

Deck Check & Composition shows role/count errors, incompatible skills, type totals, the draw-pile mana curve, colored requirements, printed production, and draw/search/discard counts. Missing printed production is a warning because effects may create mana. A skill is incompatible only when no character in the whole deck can accept its complete identity; it need not match the leader. Suggestions use identity, leader tags, production and draw/search mechanics, respect duplicate limits, and open a filtered library.

Effect Check runs as the editor changes and links a diagnostic to the paragraph owning its ability. Save/download/import validation rejects critical errors such as an unsupported target or an Event Target without an event. Duration omissions are warnings because the engine has legitimate defaults. All execution remains driven by supported effect objects, never arbitrary prose.

## Rendering and performance boundaries

Keep the direct card-data/original-artwork renderer. Small artwork previews are in-memory only, full views use the original URL. Do not restore PNG/card screenshot generation, create WebP copies, or put bitmap output in profile saves.

Keep defaults/limits in their module. Avoid permanent animation loops, unbounded histories, full replay logs inside every checkpoint, or new per-card keyboard listeners. Use shared formatters for mana, damage and effect text. Keep mobile panel controls above the hand's stacking context.

HTML entry points use import maps with historical query aliases. If changing a versioned module, update bare imports and historical query aliases together so browser caches cannot load two engine instances or an old editor panel. The current feature integration uses `qol-2`.

## Verification

Run focused checks from the repository root:

```sh
node --test tests/test-tcg-quality-of-life.mjs tests/test-tcg-ai.mjs tests/test-tcg-deck-selection.mjs tests/test-tcg-deck-profiles.mjs tests/test-tcg-combat-rules.mjs tests/test-tcg-future-effects.mjs tests/test-tcg-mana-payment.mjs tests/test-tcg-performance.mjs tests/test-tcg-card-art.mjs tests/test-tcg-website.mjs
```

Browser checks: desktop and a 390×844 viewport; Settings persistence; create a template deck and inspect diagnostics/suggestions; practice an attack and cancel its preview; undo a mana change and confirm a play; navigate field/hand and expanded cards with arrows; refresh the duel; resume from menu; inspect an effect; step replay backward/forward. Check the editor diagnostics and the pink title on the main site. Real touch gestures still need device testing when changing the hand input handler.

`tests/test-tcg-editor.mjs` currently has five pre-existing failures against the current presets/printed wording; they were reproduced from unchanged HEAD during this implementation. Do not hide them by weakening validation or claim the full legacy suite is green. New feature tests must pass independently.

## Online multiplayer

See [the room service guide](../../../../workers/tcg-rooms/README.md) for file responsibilities, identity/cookie behavior, deployment, limits, and verification. The shared engine remains authoritative: `game/online/engine-bridge.js` forwards online mutations and reads server-provided legal-action metadata. Never send hidden opponent hands or ordered decks to the browser. Guest preferences and the last room use cookies; the match itself persists in Durable Object SQLite. Both seats away for 10 minutes closes the room.

Replay is a direct field control with a public two-sided battlefield, timeline, card inspection, and attached-card inspection. Settings belong in the main website resource menu, never the duel pause menu. Available hand and field actions use the same stronger card-shaped aura. Exit buttons are dark red; Battle Log buttons are pink. AI explanations appear in their own formatted paragraph with proper sentence punctuation.
