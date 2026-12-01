# Wiki editing and review

Article footer: **Edit This Page** opens only that existing article. Hosted users
submit wiki text to `/api/wiki-edits`; they cannot create files or replace page
scripts, styles, or layout. Visitors may submit without an account (10 submissions
per IP per hour). Signed-in authors are attributed to their authenticated account.

**Avery** and **Admin** can approve/reject revisions at
`/wiki/wiki-editor/review.html`. Their own submissions publish immediately when
GitHub publishing is configured. Sign in using the normal account page; reviewer
permissions require the server-issued HttpOnly session, not the username cookie.
Accounts signed in before server sessions were introduced should sign in again.
Never put account passwords or GitHub tokens in frontend files.

## Enable the hosted feature

The existing Cloudflare Pages `DB` D1 binding stores revisions. The table is created
on the first API request; no manual migration is required.

In the Pages project's **Settings → Variables and Secrets**, configure:

- `WIKI_GITHUB_TOKEN` (encrypted secret): a fine-grained GitHub token restricted to
  `Whiteout12K/Mystical-Universe`, with **Contents: Read and write**. A repository
  administrator must provision this secret; it must never be committed.
- `WIKI_REVIEWERS`: `Avery,Admin` (optional; this is already the server default).
- `WIKI_GITHUB_REPOSITORY`: `Whiteout12K/Mystical-Universe` (optional default).
- `WIKI_GITHUB_BRANCH`: `main` (optional default; use the branch deployed by Pages).

Deploy the code and variables to Cloudflare Pages. Approving commits the revised
text block to the existing HTML file using GitHub's current file SHA. Your normal
Git-connected Pages deployment publishes that commit. The review screen reports
"published" after the repository commit, not after deployment completion.

If the GitHub secret is absent or publishing fails, submissions stay pending and
the reviewer sees the reason. A page changed since editing began cannot be
approved: reopen the latest article and merge the revision text before submitting
again. Rejected revisions are deleted immediately. When a new revision is added,
published revisions older than 24 hours are deleted from that queue. Pending
revisions remain untouched. The review screen lists the latest 100. Restoring an old version is done by copying
its source into a new edit, so restoration goes through the same checks.

## Localhost

Localhost saves bypass the online queue and continue to write the original HTML
file through the browser's File System Access API. Use Chrome or Edge, select the
repository's `wiki` directory once, and grant write access. No server can silently
grant browser filesystem permission. Only existing selected article handles are
written. Direct local edits are published through your usual Git push.

The standalone localhost editor still lets the owner browse existing articles.
The article's Edit This Page entry opens only the requested article in either mode.

Cloudflare binding/secret setup reference:
https://developers.cloudflare.com/pages/functions/bindings/

## Character skill revisions

`/webpages/apps/skill_editor.html` is a continuous per-character document editor.
Hosted saves use `/api/skill-edits`; review at
`/wiki/wiki-editor/review.html?type=skills`. **Only Avery** can review or publish
skills directly; Admin and other accounts submit for review. Permissions use the
existing authenticated server session and cannot be enabled by changing cookies.
The same `WIKI_GITHUB_TOKEN`, repository, and branch settings publish reviewed skill
JSON. No additional secrets are required. Only existing `CN/cn.json` files can be
published; the API does not create character files or modify the roster.

D1 stores skill revisions in `skill_edits` with the original JSON for comparisons.
Localhost bypasses this API and retains the existing direct folder save behavior.
Character names/pronouns and dynamic values retain their existing JSON token
conversion, and compact JSON formatting is preserved. Alter forms with their own `skill_file` use separate documents and reference
shared skills from the base character. This editor replaces manual copying from Docs; it does not
change or continuously synchronize the Google design document.

### Separate Alter skill files

Caela’s authored skill file is `images/mlg-assets/Characters/C1/c1b.json`.
Her roster entry declares `base_character: "c1"` and `skill_file` pointing at that
file. The existing `skills` list selects which shared and own skills are available.
Keep skill art paths in `skills_path`; that field does not select the JSON file.

The editor displays only the Alter file’s editable definitions and links to shared
skills on their original character. Shared source edits automatically flow through
the viewer, preview, Team Builder, coverage, codex references, and search. The same
pattern works for future Alter forms. Numbered Star Levels should be added only
when authored; Caela’s current source notes specify base passives only.

Retention applies to both wiki and skill queues. New publications record their
publication time; older records without that timestamp use their submission time.
Historical rejected revisions are also cleared on the next submission. This only
removes review records; published HTML/JSON and GitHub history are unaffected.

Alter skill files live alongside the base character file (for example, `C1/c1b.json`). The editor uses the roster’s `skill_file` for loading, local saves, and hosted submissions.
