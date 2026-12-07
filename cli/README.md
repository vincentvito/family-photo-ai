# Familyshoot CLI

Read-only product reports for Familyshoot admins. No runtime dependencies. Requires Node.js 24 or later.

For access from Claude without a local installation, use the [remote MCP connector](../docs/remote-mcp.md). It shares these reports and requires browser sign-in as an active admin.

## Install and connect

From this repository:

```sh
npm install -g ./cli
familyshoot login
familyshoot auth status
familyshoot doctor
```

Login opens the existing Familyshoot sign-in page. Sign in as an admin and select **Connect read-only CLI**. The browser sends a short-lived authorization code to the local CLI; PKCE binds that code to the requesting CLI. No token needs to be copied. The callback must reach the same computer as the CLI. Remote/headless login is not included in this version.

Credentials expire after 30 days. Run `familyshoot login` again when needed. There is no automatic refresh in this version. `familyshoot logout` revokes the saved credential on the server before removing it locally. If the server cannot be reached, logout reports the failure and keeps the credential so you can retry. A removed admin role or a banned account blocks access on the next request.

On Windows, credentials are encrypted with Windows DPAPI for the current user. They are stored under `~/.config/familyshoot/`, not Windows Credential Manager. On macOS/Linux they use a file with mode `0600` inside a directory created with mode `0700`; no OS keychain is claimed. Credentials are stored separately for each server origin. API calls do not follow redirects.

For local development:

```sh
familyshoot login --base-url http://localhost:3010
familyshoot stats --base-url http://localhost:3010 --agent
```

You can also set `FAMILYSHOOT_URL`. HTTPS is required except for localhost development. Do not store credentials in a repository or agent prompt.

## Reports

```sh
familyshoot stats --days 30 --compare previous
familyshoot usage --type free --days 30
familyshoot usage --type credit --days 30
familyshoot sales --days 30
familyshoot styles --sort dislike-rate --min-ratings 20
familyshoot feedback --rating down --group-by model
familyshoot funnel --window 7d --days 90
familyshoot catalog
familyshoot content opportunities --days 90
familyshoot content evidence --style golden-hour-beach --days 90
familyshoot commands --json
```

`--days` accepts 1–365. `--compare previous` adds the prior period of the same length. Reports reject unsupported filters. `--group-by` accepts `style`, `model`, or `method`; style is the default. `--window` accepts `7d` or `30d`. Use catalog output for valid style IDs.

Terminal output is readable text and tables. Piped output, `--json`, and `--agent` return the same versioned JSON envelope. Agent mode retains counts, definitions, limitations, filters, and period metadata. Login progress goes to stderr. Report commands never open a browser or ask questions. Errors have `ok: false`, a stable code, and a recovery hint. Exit code 2 means authentication is required; other failures use 1; success uses 0.

## Data limits

- A free preview is a generation with `free_preview=true`. Shoots and images have separate counts.
- Other shoots are **credit-funded or legacy**, not necessarily paid: grants and gifts can fund them.
- Usage and feedback use the creation time of the parent shoot. Ratings are current values, not a rating-event history. Deleted images can reduce old totals.
- A dislike rate uses rated images as its denominator. Rating coverage uses all images. Use a minimum rating count before making comparisons.
- Sales are purchase/fulfillment counts and current refund states. Exact revenue is unavailable: local rows do not store actual payment amounts/currency, and existing Stripe totals cover the whole account. No estimate is presented as actual revenue.
- Subscription counts show current status even when comparing past periods.
- Conversion selects the first preview with current status `done`. Its window starts at request creation time because completion timestamps are not stored. Only users with a full observation window count as eligible. Prior buyers and immature cohorts are reported separately. It counts later non-refunded credit purchases, not redeemed gifts, and does not prove the preview caused the purchase. Current completion and refund states can change past results.
- Style groups include art style. Model and method groups combine art styles. Unique users and shoots can appear in multiple groups; do not sum these counts. Rates are fractions from 0 to 1.
- Costs, downloads, traffic attribution, and complete retry/latency measures require more tracking.
- Content suggestions use style volume and positive ratings. They are suggestions, not search-demand findings. Customer text, identities, and photos are excluded. No assets are certified for publication by this API.

## Server setup

Apply `db/migrations/0019_agent_access.sql` to the application database before deployment. The matching tables are also in `db/schema.ts`. Use your normal migration process; this change does not apply a production migration automatically. Existing Better Auth configuration and the database connection are required. No new secret is required.

Only `/api/agent/reports/*` accepts the CLI credential for reports. The credential does not work with existing cookie-authenticated admin mutation routes. Token hashes are stored on the server. Authorization codes expire after two minutes and can be used once; expired codes are removed when an admin starts another authorization. Successful reports log their session ID and report name, without credentials or customer records.

To revoke all sessions for an admin from the database, use a parameterized update of `familyphotoai.agent_tokens.revoked_at` for that admin's `user_id`. Removing the admin role also blocks all sessions immediately. The CLI currently revokes its own saved session only. Repeated login can leave earlier credentials active until expiry; use the database operation for a lost device.

The server uses the app database account, with a fixed set of parameterized aggregate queries. It does not expose SQL or database credentials. Database-level read-only roles for analytics and a browser session-management page are future hardening options, not features of this release.

## Agent workflow

1. Run `familyshoot commands --agent` to discover reports.
2. Read `familyshoot catalog --agent` for public product facts.
3. Get evidence with a date range and enough ratings.
4. Keep measurements separate from recommendations. State missing data.
5. Use separate research tools for search demand and separate approved publishing tools for content.

This package is private. It is installed from the checkout; it has not been published to npm.
