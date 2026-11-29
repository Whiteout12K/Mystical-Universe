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
again. Rejected and published revisions remain in the database for audit/history;
the review screen lists the latest 100. Restoring an old version is done by copying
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
