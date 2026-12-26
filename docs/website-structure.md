# Website code structure
The synced checkout is production source. Public HTML paths, redirects, asset URLs, the existing game engines and API routes stay stable. See root AGENTS.md for storage and validation constraints.
## Page-specific assets
For these pages, HTML contains the document structure, CSS is separate, and classic JavaScript retains its original loading order and global event handlers. Edit the page script in `assets/js/pages/` and its page-specific CSS in `assets/css/pages/` (where present). Existing shared stylesheets continue to load in the same order.
| Page | Page asset name |
|---|---|
| `webpages/game-hub.html` | `game-hub.js` (existing `game-hub.css`, `game-hub-modern.css` remain in `assets/css/`) |
| `webpages/game-c.html` | `character-details.js`, `character-details.css` |
| `webpages/apps/team_builder.html` | `team-builder.js`, `team-builder.css` |
| `webpages/apps/view.html` | `player-profile.js` |
| `webpages/apps/tierlist.html` | `tier-list.js`, `tier-list.css` |
| `webpages/mlg/cviewer.html` | `player-search.js`, `player-search.css` |
| `webpages/mlg/dtest.html` | `damage-profile-list.js`, `damage-profile-list.css` |
`assets/js/pages/shared.js` provides HTML escaping, asset path normalization, legacy character lookup and numeric conversion for these classic scripts. Preserve local aliases and call semantics when editing. New independent ES modules should prefer imports from their existing domain helpers rather than introducing more global functions.
## Shared feature code
- `assets/js/include.js`: header/footer loading, authentication menu, mobile navigation.
- `assets/js/news.js`: news metadata, tags, search and rendering across home, books and Game Hub.
- `assets/js/site-enhancements/`: shared game tools, character build models, account features and search; controlled by `data/site-features.json`.
- `data/character-stats.mjs`: shared character stat calculation.
- `wiki/wiki-code/`, `books/`: wiki and reader implementations.
- `webpages/apps/tcg/`: TCG engine, UI, editor, campaign and gallery. Follow its AGENTS.md; multiplayer rules are shared with the Worker.
- `functions/`, `workers/`: backend APIs and services. Keep private account data and server authorization unchanged.
## Validation
Check syntax of changed JavaScript with `node --check`; check page asset links and existing IDs, then exercise affected pages on desktop/mobile when available. Do not add dependencies or test artifacts to Google Drive. Reuse `python3 scripts/check-content.py` for index and content integrity; do not silently update unrelated content or known-issue baselines.
