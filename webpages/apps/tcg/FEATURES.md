# Mystical Legends Card Game: quality-of-life features

New to this code? Start with [AGENTS.md](AGENTS.md), [ARCHITECTURE.md](ARCHITECTURE.md) and [RECIPES.md](RECIPES.md).

Read this guide before modifying play, recovery, AI, deck guidance, or preferences. `ABILITIES.md` describes the rules engine and card schema. `tcg-cards.json` remains the card source of truth. Work on `main` according to the repository's root `AGENTS.md`.

See [BALANCE.md](BALANCE.md) for the two starter decks, capped damage growth, new cards, and reproducible match checks.

See [ELEMENTS.md](ELEMENTS.md) for element buffs/debuffs, named stat effects, character roles and authoring instructions.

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

Settings are available from the main website mode menu only. Defaults are centralized in `featureDefaults`; AI budgets in `aiLevels`; storage/replay bounds in `featureLimits`. Do not add isolated localStorage preferences in UI files.

| Preference | Default | Effect |
| --- | --- | --- |
| `confirmBlocks` | on | Confirm a blocker before incoming damage resolves. Paid plays commit directly from mana selection. Older `confirmActions` values migrate to this blocking preference. |
| `smartMana` | on | Suggest a payment preserving elements needed by the hand. |
| `preserveMana` | none | Additional element preservation preference; mandatory colored costs still apply. |
| `handLock` | on | Keep the scrubbed hand card raised after inspection; the next touch changes the selection. |
| `keyboardCards` | on | Shown as "Keyboard shortcuts". Left/Right cycle cards; Up/Down switch own field/hand or visible armory; Home/End jump. Works inside an expanded card too. Enter/Space inspect using the existing card handler. E arms End Turn and a second E within five seconds ends it (not while a dialog is open). Form inputs and choice/settings dialogs keep their normal keys. |
| `autosave` | on | Persist the current match locally after state changes and on page hide. |
| `aiDifficulty` | standard | Practice uses fewer evaluations and a weaker positive candidate; Standard searches follow-ups; Tactician evaluates a broader set and more follow-ups. All run the same legal engine. |
| `explainAI` | off | Add a brief rationale to move announcements. |
| `trackBalance` | on | Retain up to 100 completed non-practice results locally. |

Preferences are device-local (`ml-tcg-settings-v1`). Match and balance keys include the active profile's mode and ID, or `guest`. Decks retain their existing profile/D1 persistence path; match saves and balance results are not uploaded.

## Action safety and previews

Selection controls and mana inputs are drafts. Dropdowns show a default target explicitly; tapping a dropdown opens the card grid, and tapping a choice selects it and closes that grid. Details is an optional inspection action. Sacrifice and discard costs require an explicit choice. Pay never opens target pickers automatically. Paid plays, attachments, equipment and abilities open one mana screen, whose Pay button commits immediately; there is no second review window. Free actions resolve directly. Small inline Undo controls restore selection/payment drafts without rewinding resolved actions. The blocking confirmation and attack forecast remain separate combat choices.

Attack forecasts clone the current state and call the real `attack`, `legalTargets`, and `damagePreview` functions. They show possible recipients, expected HP damage, survival, Charged discharge, and the resting consequence. The defender still chooses recipients; optional reactions may change estimates. Do not maintain a second damage formula in UI code. Forecasts must never mutate the live match or reveal private opposing hands.

Playable hand cards have a glow following the actual card frame and a reason in inspection when unavailable. Field cards with available effects or attacks get a small action mark. Do not disable opening an unplayable card: it still needs to be readable. Effects & Durations lists pending paid reactions, statuses and modifier expiry owners. Charged persists until its discharge rule resolves, unlike timed statuses.

### Undo and stat sources

Solo games against the computer have **↶ Undo** in Board State, and Ctrl/Cmd+Z when keyboard shortcuts are on. It takes back your own moves this turn, up to 20. It is cleared when the computer acts, when a move draws from the deck, shuffles or rolls dice, and when a match starts, so it can never reveal or re-roll hidden information. Online and shared-screen games have no undo.

In the expanded card view, every stat change shows as a pill next to the effect pills: "+3 HP", "+2 ATK", "−1 INT", whatever the source (effects, buffs, equipment, auras, locations, the district's governing bonus, temporary HP). Tap a pill to see the full breakdown, for example "Avery Obtainia · Max HP 18 · current 15: 15 Printed, +3 Test Banner · Rally". Pills on the field stay compact and are not clickable; the +N next to the side stats is just a reminder.

### Attacks with costs and chosen targets

Attacks may cost mana (`attackCost`), let the attacker choose one enemy character or location (`targeted`), or deal fixed damage (`fixedDamage`). Targeted attacks show eligible cards with individual damage estimates. Choosing a card hits it immediately once any mana payment is confirmed, including an automatic critical roll when required. Leaders and districts stay protected. Locations with attacks show them in their card menu during your turn.

Every attack names its element: card text ("Deal [Water] ATK + 1"), attack buttons ("Attack · 3 [Wind] dmg"), the attack preview, move cues, the block prompt and the log.

### Decks and new effects (2026-12-10)

The current presets are Regnum Legends (Avery) and Districts' Rally (Kaden). Ten more themed decks were built and balanced on 2026-12-10, then removed from the presets at the user's request; their cards stay in the gallery. Four new districts were added for them: Cinderhold Keep (Fire), Bedrock Citadel (Earth), Galehaven Spire (Wind) and Umbral Crypt (Shadow). New built-in effects: [Poison], [Bleed], [Marked] (must be hit first), [Armor Break], [Silence], [Rooted]; new reactions Wildfire and Mud; new steps Unequip and Win the Game. The computer values Sage spells in play (much more when its deck can win by counting them).

### Optional actions, ready attackers and the Battlefield

When a paid reaction can trigger (for example Avery resting while an ally attacks), the panel says "Player 1 can take an action." with a button named for the action, such as "Draw 1 card · 1 [Light]", and a Skip button. A reaction that needs a target opens its card to choose.

Cards that can still attack this turn show a red sword in a small box under their side stats.

The Actions button by the card tray lists playable hand cards, ready attackers, and cards with available abilities. Simple plays and single attack options start from that list. Choices such as sacrifices and attack recipients still open the regular card controls. Deck pickers search the full list and add full card previews in batches. Solo AI evaluates moves in a worker, keeping its search off the main screen thread.

In the Battlefield (Board State), the players' fields switch with small clickable names instead of large buttons. While you choose blockers, a note at the top reads, for example, "Choose 1 blocker · 5 [Fire] ATK incoming from Pyrus Bourn’s Inferno Raine".

## Save, refresh and connection recovery

There is one local saved duel per profile. Starting another unfinished duel presents a choice to resume the existing one or replace it. A practice duel also uses this slot and requires the same replacement choice. Auto never resumes itself after a reload; the human must explicitly enable it again.

`beginDuel` starts/restores the session. `captureMatch` captures each changed log/turn/reaction state. Serialization is debounced; pagehide/hidden-tab events flush pending writes. The duel tab stores its active save ID in sessionStorage, allowing a refresh to resume directly. The mode menu provides Resume Match or the most recent completed result/replay. Shared-screen games return through a private handoff before showing a hand.

`restoreGame` advances the engine UID serial beyond saved/live/historical IDs and reconnects saved reaction event card references to their actual field objects. Any new out-of-object runtime state must get a restoration hook here. Never call `createGame` and then copy just HP/hand onto it: pending choices, modifiers, skill attachments, and use limits must survive too.

A card-library signature prevents loading a match against changed card rules. Storage failure is nonfatal and visibly reported. Save revisions reject stale writes from another resumed tab; reopen through Resume Match to use the latest stored state. The current game runs on this device, even when served online: offline/online events update connection status without resetting the board. Online multiplayer uses the authoritative Durable Object service described below; its match state and reconnect path are separate from local autosave.

## Replay and balance

Replay checkpoints contain public boards, current stats/attachments/statuses, mana, and private-zone counts. They do not display private hand/deck identities. At most 100 checkpoints are retained; older ones are trimmed in a long match. Replay is read-only, including card inspections. The battle log retains its event hierarchy and separate HTML export.

The balance notebook deduplicates by match ID and excludes practice. It summarizes per-deck wins, match length, matches with six consecutive turns without HP damage, and cards left unused in hand/deck. Raw local results include discard information and can be exported as JSON or cleared. These observations are samples, not a declaration that a deck is balanced. Do not add hidden analytics uploads.

The editor's **▶ Quick Playtest** (and `scripts/tcg-balance-audit.mjs`) play seeded AI-vs-AI games with the current cards and report, per deck: wins and wins going first, how games were won and lost (district points, leader defeated, district destroyed, turn limit), finishing moves, and the cards played, attacks used, abilities used, reactions chosen and automatic triggers. The editor version includes unsaved edits and runs in a worker so the page stays responsive (about 6 seconds a game on a laptop).

## Deck and effect editing

Deck Check & Composition shows role/count errors, incompatible skills, type totals, the draw-pile mana curve, colored requirements, printed production, and draw/search/discard counts. Missing printed production is a warning because effects may create mana. A skill is incompatible only when no character in the whole deck can accept its complete identity; it need not match the leader. Suggestions use identity, leader tags, production and draw/search mechanics, respect duplicate limits, and open a filtered library.

Effect Check runs as the editor changes and links a diagnostic to the paragraph owning its ability. Save/download/import validation rejects critical errors such as an unsupported target or an Event Target without an event. Duration omissions are warnings because the engine has legitimate defaults. All execution remains driven by supported effect objects, never arbitrary prose.

## Rendering and performance boundaries

Keep the direct card-data/original-artwork renderer. Small artwork previews are in-memory only, full views use the original URL. Do not restore PNG/card screenshot generation, create WebP copies, or put bitmap output in profile saves.

Keep defaults/limits in their module. Avoid permanent animation loops, unbounded histories, full replay logs inside every checkpoint, or new per-card keyboard listeners. Use shared formatters for mana, damage and effect text. Keep mobile panel controls above the hand's stacking context.

Pages load their modules with plain relative imports: no import maps and no `?v=` query tags. `_headers` turns off caching, so browsers always revalidate. Importing one module through two different URLs would load two engine instances, so never add query tags. A `modulepreload` list was measured on HTTP/2 and gave no gain, because download size, not the import chain, is the limit.

Each player's board is kept in the page between redraws when a fresh build of it comes out identical, and when only some field cards changed just those cards are swapped (see "Board reuse" in [ARCHITECTURE.md](ARCHITECTURE.md)); nothing has to be listed by hand. Formatted text is reused, a Bootstrap rule that restyled the whole table is removed on the game page, and every card in the match is prepared at the start. On a 390×844 phone with a 4× slower CPU and 24 cards in play, a redraw went from about 440 ms to paint to about 160 ms when nothing on the board changed and about 180–280 ms when one card changed.

## Verification

Run focused checks from the repository root:

```sh
node --test tests/test-tcg-quality-of-life.mjs tests/test-tcg-ai.mjs tests/test-tcg-deck-selection.mjs tests/test-tcg-deck-profiles.mjs tests/test-tcg-combat-rules.mjs tests/test-tcg-future-effects.mjs tests/test-tcg-mana-payment.mjs tests/test-tcg-performance.mjs tests/test-tcg-card-art.mjs tests/test-tcg-website.mjs
```

Browser checks: desktop and a 390×844 viewport; Settings persistence; create a template deck and inspect diagnostics/suggestions; practice an attack and cancel its preview; undo a mana change and confirm a play; navigate field/hand and expanded cards with arrows; refresh the duel; resume from menu; inspect an effect; step replay backward/forward. Check the editor diagnostics and the pink title on the main site. Real touch gestures still need device testing when changing the hand input handler.

Several older suites (`test-tcg.mjs`, `test-tcg-complex.mjs`, `test-tcg-editor.mjs` and others) assert card wording the owner has since changed and have known failures. Do not hide them by weakening validation or claim the full legacy suite is green. The core regression set in [AGENTS.md](AGENTS.md#checking-your-work) passes in full; new feature tests must pass independently.

## Online multiplayer

See [the room service guide](../../../workers/tcg-rooms/README.md) for file responsibilities, identity/cookie behavior, deployment, limits, and verification. The shared engine remains authoritative: `game/online/engine-bridge.js` forwards online mutations and reads server-provided legal-action metadata. Never send hidden opponent hands or ordered decks to the browser. Guest preferences and the last room use cookies; the match itself persists in Durable Object SQLite. Both seats away for 10 minutes closes the room.

Replay is a direct field control with a public two-sided battlefield, timeline, card inspection, and attached-card inspection. Settings belong in the main website resource menu, never the duel pause menu. Available hand and field actions use the same stronger card-shaped aura. Exit buttons are dark red; Battle Log buttons are pink. AI explanations appear in their own formatted paragraph with proper sentence punctuation.


## Battle clarity and shared typography

`game/battle-feedback.js` positions transient effect/heal/damage text in a fixed foreground layer (600), above the pinned status-icon layer (245). Move announcements and the Attack Phase heading use a separate body-level notice (650). The helper updates only for active cues, resize/scroll, and card motion. Keep cleanup tied to animation completion/cancellation. Dialogs hide battlefield notices. `attackPhaseText` explains whether the viewing player must choose blockers, resolve reactions, or wait. Online state updates preserve the game object identity so existing cards and old effect cues do not animate as new cards after every move.

AI equipment valuation treats free hand-to-armory placement as preparation, then compares equip costs, available slots, live attack/defense, attached effects, and follow-up attacks. Equipment candidate keys include their recipient. Tests verify preparation followed by equipping; keep illegal slots and unpayable costs excluded.

`shared/card-face.css` imports the master formatter palette so all website embeds receive the same text colors and sizes. Public expanded cards use the same `.tcg-inspect-actions .tcg-detail-rules` structure as game inspection. Full-art aura rules are independent of viewport size and include numeric spans. Expanded views paint all text eagerly, avoiding paint containment and expensive filters on scrolling text. Plural card-type terms use the master formatter without rewriting the wording. Card-type words share one bright gold (`#fdd386`) across card rules, help, lists, announcements and other formatted prose; do not add local `.tcg-value` color overrides. The vocabulary includes singular/plural skills, artifacts, weapons, characters, locations, districts, leaders, spells, constructs, minions, Mage and Sage. Help paragraphs, list items and definition lists are formatted through the shared helper; card-name and player-name links keep their dedicated styling.

The editor provides both + Paragraph and + Splash Text. Splash paragraphs retain their flavor styling when the wording is replaced. Mana identity summaries must replace their children before formatting; appending on each keystroke duplicates the affinity line.

New room invitations contain six characters. Join Room has a separate labeled row; Copy Code copies the raw characters without separators. Existing ten-character room links remain accepted only for resuming older rooms until they expire. Code creation retries random-code collisions. See `game/online/protocol.js` for generation and validation.


## Deck eligibility

A playable deck has 40 valid cards: 39 selected cards including one designated
Character leader, plus one District. Other Character cards (including copies of
the leader's card) are ordinary draw cards, not additional designated leaders.
A card may appear at most twice, including its leader copy. Minions created by effects are not library deck cards.
Incompatible skills and missing mana production are advisory warnings only;
attachment and mana rules still apply when actually playing cards.

`game/engine.js` validates card count and roles, `deck-selection.js` validates the
District, and `features/deck-insights.js` adds nonblocking advice. Online deck
imports/configuration reuse these checks via `shared/deck-code.js`. Profile saves
use the structural guard in `data/tcg-decks.mjs`. Keep these paths consistent and
keep synergy advice nonblocking and preserve the two-copy limit in the editor, saves, and online validation.
Both existing presets already meet these structural rules.


## Bottom-anchored card rules

The printed `.card-info` is a bottom-anchored flex column with natural height,
no maximum-height cap, and no shrinking paragraphs. Added lines grow upward;
removing them brings the top down. Pure flavor rows receive `tcg-splash` in the
master formatter and stay last visually, even in old cards whose source has
rules after flavor. CSS ordering preserves editor paragraph indices and ability
slots. New editor paragraphs insert before the first splash row. Keep the bottom
offset in `shared/formatter.css`; do not cap the rules height or anchor its top,
which would push long text and the splash downward.


See [CODEX.md](CODEX.md) for the described effect dropdown, supported named statuses, stat-based/escalating/area attacks, Mage/Sage authoring, online dice permissions and regression checks.


## Compact play controls and mobile parity

`game/interface-controls.js` owns UI-only collapse state, preserved across board
rerenders. One master button hides mana, turn/tray/Auto controls and battle tools;
Mana and Tools also collapse individually. Hidden panels are inert and excluded
from the accessibility tree. Hand cards, shared spells, DP and narration remain
available. `game/interface-controls.css` is imported by the feature stylesheet;
it uses translucent fills and transform/opacity transitions without backdrop blur,
observers or engine rerenders when toggling. Turn controls stay inside the same
side panel on every viewport. Narration and its top-right placement are unchanged.

Transparent card rules use one viewport-independent aura in `shared/formatter.css`,
covering every descendant text span, including quantities and flavor. Keep color
variables, font size, bottom anchoring and shadow identical on mobile/desktop.
Avoid screen-width-specific text-shadow resets. Browser checks covered master and
individual collapse, persistence after a move, unchanged narration, and equal
computed colors/font/shadows at desktop and 390px phone width.

## Contextual effects and narrow control rails

`game/interface-controls.css` stacks End Turn, Menu and Auto in one narrow column. Hand/Armory has its own box above that column. Mana has one element per row; on phones it sits on the right and scrolls within the available height. The master collapse button hides all three rails and Tools, preserving narration.

Effects no longer occupy a Tools or pause-menu entry. View Boards and expanded-card effect badges open explanations from `game/effect-details.js`; formatted named statuses in card rules also support click, Enter and Space. Definitions come from `shared/status-codex.js`, while custom elemental modifiers describe their actual signed amounts. No per-card explanation table is needed.

End Turn keeps the same label on both clicks: the first click changes it to reddish confirmation styling, the second passes the turn. The arm resets after five seconds or another action. View Boards uses the small field-style status indicators; explanatory effect buttons live in expanded card details.

Mage/Sage miniatures live inside their owner's board, at its top edge beside DP. Their container is unframed and scrolls horizontally if needed; they retain compact card sizes. View Boards tabs always show both players' current DP totals. Expanded effects retain their explanatory buttons.

Wording & Effects uses compact panels, responsive rows and a dedicated row for adding optional controls. Paragraph reorder, duplicate, remove and mechanic unlink actions live under ⋯. Card infoboxes anchor 78px above the bottom, keeping flavor close to the name while added text grows upwards.

## Effect sequence display and equator alignment

Each linked ability or passive rule in Wording & Effects has its own collapsible, subtly tinted panel. Its generated trigger/cost/outcome sentence remains visible in the summary. All effect sections start collapsed. Manually chosen expansion state survives editor rerenders for that card and paragraph. Shared `abilitySequenceText` joins a single activation's steps with semicolons while preserving decimals; different linked activations remain separate sentences in a shared printed paragraph. Custom wording remains editable.

Both sides' DP and compact Mage/Sage rows align at the equator: top edge of the active player's board, bottom edge of the opposing board. Spells remain owned by their respective board and never enter the movable card layout.

## Transparent infobox text on Safari

`shared/text-aura.css`, imported by the common `card-face.css`, owns the clear-infobox halo across all screen sizes and modes. It combines literal text shadows on every text descendant, a thin WebKit text stroke with the original semantic fill color, and one small drop-shadow on the infobox text layer. Do not restore a zero text stroke or a separate viewport-specific aura in formatter/card-face styles. This covers nested numbers, bold terms, triggers and flavor without duplicating text or generating card images. Device-size browser checks verify computed styles; actual iPhone Safari rendering still needs a real-device check.

Multiplayer setup groups player name, deck/import controls, room code and Join Room inside one panel. The join button stays disabled until name, validated deck and supported room code are present; inline guidance identifies missing requirements without writing guest preferences. Create Room uses the same name/deck and does not require a code. Mana remains a single column on the left in mobile portrait and landscape, with bounded scrolling above the tray controls.

## Battlefield control layout

`interface-controls.js/css` owns the narrow mana rail, unboxed Hand/Armory labels, raised sidebar toggle and top-right Pause/turn icon. Tools and its separate utility panel are removed. Pause contains Replay, Battle Log, connection/save information and exit; narration starts below the icon. Board State opens Battlefield with Actions followed by End Turn on the first row. Undo and Auto occupy the second row when available. Actions switches the field view to the Play, Attack and Abilities lists in the same dialog. End Turn uses the same two-click confirmation. Auto is available in local modes. Deck/discard piles stay in a compact vertical stack near the top of each field, leaving room for the hand fan.

Player name and turn number remain at the top left. Pause contains only a centred SVG pause icon; the sidebar toggle uses a matching centred SVG. Shared native icon geometry lives in `interface-controls.js` to avoid platform font-baseline differences. Extra spacing separates Armory from the sidebar toggle, and Board State from the draw pile.

Hand/Armory labels use a 1px vertical gap. Mana's scrollable height reserves room for the hand fan, tray labels and an 18px clearance; short landscape screens keep mana in the adjacent left-side column.

Clear-infobox outline and shadow colors use half their original opacity (0.5 for the outline/directional shadows, 0.475 for the soft halo). The semantic text fill and font weight stay unchanged across devices and card modes.

The clear-infobox halo uses centred zero-offset shadows plus the thin glyph stroke, rather than eight directional shadow copies. Its native card-space dimensions scale together with the text, avoiding diagonal dark build-up between small previews and expanded cards. The half-opacity palette remains unchanged.

The centred clear-infobox halo is 20% stronger than the half-opacity version: stroke/core alpha 0.6 and soft halo alpha 0.57. There are no mobile-specific reductions; the same native outline, zero-offset shadows and prefixed/unprefixed drop-shadow apply in portrait, landscape and expanded views.

## Battlefield clarity, payment and match feedback

`game/features/clarity.css` owns mana/payment, target-choice, preview and results presentation. Render mana only for positive pool amounts and suppress decorative markers on wrapped mana rows. Clear-infobox formatting remains in its shared stylesheet. Expanded cards keep Back and Escape/outside dismissal, with visible viewport gutters and a dismissal hint; ordinary menus and the library retain Close.

Eligible target pickers reuse engine-provided options, add local search, owner/current stats and attached-card names, and retain Details inspection. Attack forecasts still clone and call the engine; rows additionally expose DEF, shields and current statuses, and list conditional on-hit effects. Damage estimates precede optional reactions and an unresolved Crit roll. No alternate damage formula exists in the UI.

Payments use the existing `paymentPlan` validator with bounded +/− controls, editable values, remaining-pool labels, Suggested and Minimum shortcuts and Undo. Payment commits only when the chosen amounts satisfy the exact cost.

`game/features/match-feedback.js` builds the final public report and JSON download. Engine counters record actual HP lost (excluding overkill), actual restored HP, absorbed shields, cards drawn after opening and declared attacks. Remaining mana is an end-state snapshot. Reports label incomplete older saves. Online projections expose the totals only after the match ends and never add private card identities.

All active status badges show actual remaining turns or current-turn expiry. Charged says Until discharge; Infinity Beans says Permanent. Named stat/element modifiers also show their stored expiry.

Dismissal guidance lives above CARD DETAILS in the details column, after Back, with its own padding. It does not occupy the space above the rendered image. The turn line under the pink player name keeps the original light yellow. `shared/card-back.js` uses the single `/images/ai_ML/tcg-card-back.png` as a native eager-loading image, avoiding CSS-mask compositing; all concealed hands, draw piles and constructs share this node. Facedown bodies have explicit aspect-ratio sizing in Board State and inspection. A small visible emblem fallback is used only if the existing image fails to load.

See [ADVANCED-ELEMENTS.md](ADVANCED-ELEMENTS.md) for Overcharge, Element Resonance, lore-based sub-elements and character-restricted awakening Skills.

## Gallery order and expanded cards

The public gallery builds every card once and filters by hiding cards, so typing never rebuilds artwork. Search covers name, rules text, type, element, rarity, species, affiliations and character tags. The search text, character and type filters, and the open card are kept in the URL (`?q=`, `?character=`, `?type=`, `?card=`), so links and Back restore the same view; `/` focuses the search box. On phones the search box takes its own row.

`shared/card-order.js` supplies the category/printed-number order for the shared catalog, character galleries and editor library: characters, Skills, locations/districts, equipment. Printed `card_number` values run continuously in this order; archive keys and `game.id` remain stable to preserve saved decks, editor URLs and matches. Expanded cards show no C1/C2 association label or Back button. Keep association tags as metadata for filters and character-page links. Outside-click/tap gutters and Escape dismiss expanded cards; the parent Card Library retains its own Close control.

## Effect explanations and wording

`shared/effect-glossary.js` binds keyboard/tap explanations to formatted effect terms in expanded card details. Public galleries and active play share the same status codex and sub-element descriptions. The formatter palette reuses effect hues from `assets/css/mlg.css`, lightened for card readability without importing its page-wide styles. Attack-specific bonuses use `+X damage`; stat buffs retain `+X ATK`, with their duration stated by the source. Awakening Skills omit redundant Attach rules.

See [ADDITIONAL-COSTS.md](ADDITIONAL-COSTS.md) for HP/stat/rest/in-play discard costs, construct effects/attacks and awakening indicators.

## Expanded equipment actions and compact field labels

Expanded field cards show their attaching abilities, with eligible Hand/Armory choices supplied by `shared/attachment-options.js`. Equipment also has a normal paid equip shortcut from the recipient’s view; inspecting an attached Skill or equipment retains its own actions. Attachment effects use `zone: hand | armory | hand-or-armory`; older effects default to Hand. Armory attachments preserve the item UID and on-equip triggers. Icy Defense follows its authored Rest-self cost and can choose Hand or Armory.

Field effect labels show only their bracketed names; expanded views retain full stacks and duration. Awakening uses the shared pinned effect strip, with generic availability text and spacing after splash text. `tcg-prose-dialog` gives explanations and How to Play a natural-width, left-aligned text layout rather than a narrow column inside a wide dialog.

### Field overlays and match results

`game/overlay-layout.js` clamps effect strips to the viewport, allowing labels wider than their card. `status-hud.js` portals status strips and DP outside clipped fields. Layers are field cards, status strips (245), DP (500), damage feedback (600), narration (650), and controls (700). `table-motion.js` retains drag order within each isolated field. `features/field-polish.css` loads last on the play page and owns attack-preview columns, overlay alignment, and the match-result panel. Eligible surviving blockers can defend separate attacks repeatedly; distinct recipients within a single multi-target attack remain distinct.

Board State and replay effect strips occupy their own centered row above each card so wrapping does not crop or overlap the image. Battle-log inspection uses `game/log-card-state.js` to resolve a public replay snapshot and matching unit UID, retaining statuses and equipment. Legacy logs fall back to current public state; ambiguous duplicate cards use printed details rather than another instance’s effects.

See [SYNERGIES.md](SYNERGIES.md) for the expanded healing/HP-cost and construct-sacrifice packages, elemental reaction API, editor controls, and Tactician survival/reply planning.

Board State groups each status strip and card inside `.tcg-board-card-frame`, with the same 5px gap as the field HUD. Keep labels in this flow wrapper so grid row spacing cannot separate them from the card; the first row reserves its height and extra rows can overlap their card.

Opened effect descriptions use a dark-gray Buff - / Debuff - category through `shared/effect-kind.js` and `prependEffectKind`. All status chips, expanded card rules, printed faces and editor menus keep plain effect names. Mana elements and sub-elements retain their element labels. Custom live modifier labels derive their category from actual modifier values. Stored effect IDs and bracket names remain stable.

`shared/effect-references.js` derives bracketed effect references from the explanation glossary. The master formatter brackets bare explainable effect names on printed cards and expanded details, preserving numbers, inline emphasis and protected identity/flavor text. Existing brackets remain unchanged, and newly registered effects participate automatically.

## Card row alignment

`game/features/field-polish.css` overlays field and Board State status strips across the upper-left edge of cards; individual labels retain centered text. Labels do not reserve layout height. Board State (including blocker selection) reserves the largest equipment stack uniformly for every card, preserving alignment through wrapped rows. `game/table-motion.js` shares vertical placement bounds within each live field while preserving normalized dragged positions. `game/overlay-layout.js` keeps floating field labels inside the viewport. Replay uses the same overlay alignment.

Field status labels stay inside their owning card’s stacking context, so dragging or raising another card covers the lower card and its effects together. `status-hud.js` clamps their card-relative positions to the viewport; only DP uses a separate global layer. Status labels do not affect placement bounds.

Status strips extend past the top and left edges by equal distances (half a label row’s height), rather than half of a long label’s width. Field labels remain viewport-clamped. Board State and replay use matching 9px corner offsets.

## Effects & Abilities library

The editor sidebar opens `editor/effect-manager.js`: searchable Named Effects, Card Abilities and Effect Actions. Named effects include statuses, elemental modifiers such as [Vulnerable], and sub-elements. Card ability search opens the exact linked paragraph and expanded mechanic controls; Effect Actions starts a new linked ability on the current card. New named statuses use per-stack ATK, DEF, INT or maximum-HP changes. Specialized damage/draw/attachment behavior is authored through card ability actions, not inferred from description text. Built-in status trigger behavior remains fixed; their name, explanation, classification and stat ratios can be overridden.

`statusDefinitions` and `effectDescriptions` are optional top-level maps in `tcg-cards.json`, persisted by the normal draft/undo/import/download/save workflow. `shared/effect-customization.js` validates them; `status-codex.js` loads named stat mechanics, and `effect-glossary.js` loads shared explanation overrides. Never execute description text. Preserve stable IDs when renaming. Save review explicitly lists global effect changes. Deploy the catalog to both the site and room Worker when publishing new mechanics, and start a new match to load the new definitions.

Damage/heal announcement chips use a fitted semi-transparent background and 70% of their former text size (including mobile). Board State player tabs stay in normal document flow and scroll away with the board header. These styles live in `game/battle.css`.

Effect strips on the live field, Board State and replay have no height cap or internal scrollbar: all labels wrap visibly. `status-hud.js` batches sibling-card bounds with its normal position update; strips overlapped by a higher card use 30% opacity (70% transparency). Card stacking still hides the covered portion.

The former elemental damage-reduction effect has been removed from the catalog and effect picker. Legacy positive `element-defense` modifiers no longer affect damage or display badges; negative modifiers still apply vulnerability. Shield and DEF effects remain unchanged.

## Sub-element reaction editor and explanations

`editor/reaction-editor.js` exposes per-card Sub-element Reactions with the usual draft/undo/review workflow. The normal effect list supports multiple ordered outcomes and two-turn defaults. Clicking a sub-element term in game/public expanded views includes card-specific conditions, every configured outcome and an optional custom description. `setEffectContext` in `shared/effect-glossary.js` scopes details to the current card/attachments; `reaction-descriptions.js` builds the explanations, including construct reactions. Active status explanations also consult their source card. Prose is never executed as rules. The schema and migration guide are in ADVANCED-ELEMENTS.md.

Effect popups (regular and sub-element, public gallery and active play) render through `shared/effect-description.js`. Custom prose, rich emphasis, signed stats, elements and named outcomes use the master formatter and the same lighter palette as expanded card rules. Buff/Debuff prefixes remain muted gray.

## Current reaction workflow

Reactions are configured independently of paragraphs in two sections: trigger/recipient, then custom description/outcomes. Nothing is added to card text or expanded view automatically. Write [Name] manually for a clickable outcome-only explanation; bare effect words are neither auto-bracketed nor linked. Source configuration still controls execution. `cardParagraphs` removes legacy automatically linked reaction rows while preserving authored prose and other mechanics. The Effects & Abilities manager routes reaction editing to this dedicated section.

Feedback chips share bounded content-box sizing, padding and line-height so their backgrounds enclose formatted text. Background alpha is 30% lower than the previous damage/heal chips. Damage/heal and activation labels use the master formatter.

Announcements have one visual owner: the floating feedback label. Passive activation no longer mounts a separate card-sized overlay; legacy label backgrounds/borders and the extra box shadow were removed. The shared floating-feedback rule owns the fitted background.

When a reaction has an authored description, its popup shows that paragraph alone, without a source prefix or generated implementation text. The reaction-title heading remains visible. Reaction mechanics remain in the editor. Regular effect popups retain their headings.

## Guided campaign lessons

The mode menu and `?campaign=1#play` open Path of the Legends. Nine short lessons
in three chapters use focused 10-, 12-, and 14-card scenario pools from the live
catalog. Normal duels and online deck validation still require standard decks:
`campaignLaunch` supplies valid bootstrap configurations, and `prepareCampaign`
creates the smaller local scenario piles without duplicating cards. Opening hands
contain 2–5 relevant cards and lesson mana covers the initial actions. Guard Duty
opens with an actual prepared attack through the shared engine, so blocking can
be practised immediately. Later lessons include a wounded ally for healing and a
non-leader enemy for Mage removal. Card definitions are never modified.

`lessonProgress` and `updateCampaign` track sticky, explicit objectives from live
board state, structured action logs and engine metrics. The shared engine resolves
all cards and attacks. Once all objectives are complete and attack/reaction windows
have closed, the lesson finishes; a normal duel win also counts. Checkpoint state
lives on `game.campaignTraining` and survives save/resume. The opening checklist
is expanded automatically; the field's Lesson X/Y button reopens it. Each current
objective explains the next action. Full games also open Your Turn guidance by
default, and folding it is remembered for that match.

Completion unlocks the next lesson. A prominent Start / Continue panel
points to it, while medals reward completion and the displayed total-turn target.
The campaign map shows overall and chapter progress, numbered lessons, and explicit
current/completed/locked states. Shared lesson facts keep the map and numbered
objective briefing consistent. `game/menu.css` owns the responsive campaign layout:
three aligned lesson columns on desktop and a single column on mobile.
Older Story/Challenge progress remains valid. Progress is saved per profile/device;
scenario matches retain the normal save/replay path and stay out of ordinary
balance results. Campaign lessons are local only and do not change online commands
or private-hand projection.

Mode selection presents Guided Campaign first, followed by AI, same-device, and
online duels with explicit setup actions. `menu.css` owns its responsive layout.
Empty Actions categories reserve one card-grid row using an inert aspect-ratio
spacer (`ease.css`), matching populated columns instead of shrinking the dialog.
