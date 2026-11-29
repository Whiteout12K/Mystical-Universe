# Account profile tools

Every account can delete its current profile from Account. Connected accounts require the matching username and password, and delete that server's account, save, preferences, sessions, and backup receipts. Disconnected profiles can be removed from the current browser after offline password verification. Other usernames remain untouched. Avery and Admin are reserved owner names on the public site; only an authenticated owner can register an owner name that is not already in use.

Local Profile Tools appear only for Avery and Admin on localhost:

- Starter Team restores Avery, Kaden, and Main Character with their original preset equipment. Only B1 is equipped as the initial skill selection.
- Unlock All Characters includes every current roster ID and alter form, with the starter trio's equipment. Future roster entries are included automatically.
- Reset Characters locks all characters, resets their levels and builds, clears character skill-tree unlocks, and returns equipped items to inventory.

Presets preserve currencies, settings, achievements, and other non-character progress. The current localhost profile's browser save and authenticated local D1 account are updated together. If the offline profile is disconnected, its password is needed to sign in to the matching local database account. When the local D1 server is unavailable, the browser copy can still be updated; the account page asks you to reapply that preset after reconnecting to update its database copy. No local action automatically changes the public account.

Update Public Avery Profile is available only for local Avery. It opens the Account page at https://mysticallegends.org, where Avery must be signed in and explicitly confirm replacing the public save. The game save and appearance preferences are transferred; credentials are never transferred. Both sites need this version of the Account code deployed. Local and public messages are bound to the exact popup window, origin, and one-time nonce. The existing revision-checked, authenticated save endpoint performs the public update.

The game runtime's PlayerStore exposes `removeProfile(account)` for origin-local profile removal. It removes that username's matching save copies, preferences, and cloud-link metadata, and signs out only when that profile is selected. Server-side account deletion lives in `/api/profile` and uses the secure session, fresh password verification, same-origin JSON requests, and cascading database foreign keys. The same endpoint accepts local owner save replacements only on localhost.
