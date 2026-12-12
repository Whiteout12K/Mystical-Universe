# Account emails, passwords, and recovery

New accounts require an email address and a password of 8–128 characters with at
least one digit. Passwords are not trimmed. Existing passwords remain usable;
creation and reset flows enforce the new rules. Emails are stored outside game
saves, and public profile endpoints do not expose them. Recovery requires both
username and email, allowing owner accounts to share an address. This intentionally
treats knowledge of the email as a credential; it does not verify mailbox access.

D1 passwords use a random 16-byte salt and PBKDF2-SHA256 with 100,000 iterations,
the Cloudflare Workers native per-call ceiling. This is below OWASP's 600,000
iteration SHA256 recommendation; the format stores its work factor for future
upgrades. Offline verifiers retain their existing 600,000 iterations. Neither
plaintext passwords nor D1 hashes are returned to browsers. Legacy credentials
upgrade on successful sign-in or through the maintenance script.

`Forgot?` appears next to `New user?` in both headers and on Account. Public
recovery requires Turnstile with action `password_reset`, exact hostname
validation, and at most five attempts per account/IP every fifteen minutes.
Login permits twenty attempts per account/IP in that window. Old attempt records
are deleted. Recovery atomically replaces the hash and invalidates the account's
server sessions; users sign in again afterward. Game progress is unchanged.

Offline recovery updates only the profile in that browser, leaving an unavailable
server's password unchanged. Account offers email/password changes requiring the
current password. Private D1 snapshots synchronize email into the matching browser
profile; a signed-in local owner also seeds the other existing local owner
profile's email. The owner email is never embedded in public source code.

## Existing data

Set private environment variable `ML_OWNER_EMAIL`, then run
`python3 scripts/migrate-account-security.py --local` and, with authenticated
Wrangler, `python3 scripts/migrate-account-security.py --remote`. Deploy the new
login handler before converting remote passwords. The script idempotently adds
email when missing, hashes legacy credentials and sets the address for existing
Avery/Admin rows. It never changes game progress or creates accounts. Remote
credentials stay in memory and are not logged. D1 Time Travel may retain earlier
data until its retention period expires.

`migrations/20261129-account-security.sql` is for databases without the email
column; endpoints also support automatic schema upgrades. Do not apply its ALTER
twice after automatic migration. Local Admin2 was renamed to Admin with its user
ID and save preserved; the browser copy follows that rename when the matching
local D1 Admin signs in.

## Game access

`JScratch/canvas.html` opts into `js/player-gate.js`. Signed-in players (a D1
session or an active signed-in browser profile for offline play) start straight
away. Signed-out visitors first see a warning page that asks them to create an
account to save progress, with Create Account, Sign In and Continue as Guest.
Guests play from `createInitialData()` (`data/player-registration.mjs`, the data a
new account starts with), held in memory only: data blocks read and change it for
that visit, nothing reaches localStorage or D1, `getLoggedIn()` stays false,
`getUsername()` is "Guest", and `saveToD1` refuses. A refresh asks again and starts
over. Signing out in another tab stops a signed-in game and shows the same page. The
shared engine remains usable without the gate in other projects. Save uploads
require a server session. Account settings and `/api/me` now require a real
session rather than a username cookie alone; legacy save-edit routes require the
matching signed-in account and understand password hashes.
