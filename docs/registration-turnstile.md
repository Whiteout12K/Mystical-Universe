# Account registration verification

Public account creation uses a managed Cloudflare Turnstile widget with the
`signup` action. The existing `/api/create-user` handler validates the token with
Siteverify before creating an account or incrementing its registration counter.
Success must be the boolean `true`, the action must match, and the returned
hostname must exactly match the request hostname and the configured allowlist.
Missing configuration, invalid tokens, and verification outages cannot create
remote accounts. The browser resets the challenge after unsuccessful attempts.

Configure these in the **mysticallegends** Pages project's production variables:

| Name | Type | Value |
| --- | --- | --- |
| `TURNSTILE_SITEKEY` | Plain text | Widget's public site key |
| `TURNSTILE_SECRET` | Secret | Widget's private secret key |
| `TURNSTILE_HOSTNAMES` | Plain text | `mysticallegends.org,www.mysticallegends.org,mysticallegends.pages.dev` |

Deploy after configuring the variables. `/api/registration-config` exposes only
the public site key and whether verification is required, with `no-store` caching.
Never store the private key in Git or frontend code. Production's hostname
allowlist must not include localhost. Arbitrary preview deployment hostnames are
not allowed by default; configure any intended preview independently.

Localhost and loopback development keep offline registration without loading
Turnstile. Existing sign-in and offline profiles are unchanged. A public
verification outage displays an error rather than silently reporting an offline
registration as an online account.

Tests: `node --test tests/test-registration-turnstile.mjs` covers rejection,
configuration, action and hostname checks, service failures, local development,
and the actual account endpoint with an isolated SQLite database. Mocked
Siteverify tests do not replace a live success-and-replay check after deployment.
