# Dojah DesignOps

Internal brand-design operations hub: briefs, scope and priority, designer assignment, reviews, delivery, work history, KPIs, daily check-ins, and lead-only access.

## Security and data

This standalone checkout contains application source and schema only, not the existing hosted pilot's database, secrets, identities or invite links. Do not upload real company data to an unapproved account. Public source is safe only while it contains no real records, identity lists, or credentials. Keep the deployed app and database private and use a company-approved hosting account. The standalone authentication wrapper denies all traffic without an actual Cloudflare Access authenticated context, matching application audience, and production origin. The app then enforces its own lead/designer/requester permissions. Forged proxy identity headers cannot authorize requests.

The old Sites infrastructure is not used by this deployment. Its service and MCP ingress are intentionally disabled. Slack interactivity requires a separately approved signed callback design and is not enabled. Existing Eliora monitoring continues for the Sites pilot only until a new approved connection is installed and tested.

## Local tests

Install Node.js 22 or newer, then run:

```sh
npm run check
```

Tests use isolated in-memory SQLite and synthetic identities; they never contact real colleagues or the current hosting environment. The Access boundary tests simulate Cloudflare's trusted execution context.

## Deploy to a company-controlled Cloudflare Worker

1. Connect the repository to a company-approved Cloudflare account. For Vercel, follow the separate instructions below instead.
2. Create a new D1 database. Copy `wrangler.example.jsonc` to `wrangler.jsonc` and set its database ID and the eventual production origin. Do not use the pilot's IDs.
3. Enable Zero Trust, protect the **entire Worker** (all traffic, including alternate hostnames) with Cloudflare Access. Configure only approved work emails or an explicitly approved company identity policy. Set the exact application's audience tag in `POLICY_AUD`.
4. Set `OWNER_EMAIL` to the design lead's verified work email. Generate two independent random secrets of at least 32 characters and set them through Cloudflare's secret manager as `BRIEF_TOKEN` and `BOOTSTRAP_TOKEN`. Do not commit secrets.
5. Apply migration files in order to the fresh DB, then deploy with Wrangler. For each deployment, apply any new migrations before the Worker switches to the new version:

```sh
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy
```

6. Confirm unauthenticated access fails, the lead can access their own workspace, an invited designer sees only their assigned work, a requester cannot open lead/designer dashboards, and a practice brief survives reload. Confirm the Cron trigger at 15:00 UTC (16:00 WAT). Only then share the live link with the authorized pilot team.
7. Connect the Cloudflare Worker to GitHub for future builds on approved pushes. Use the environment's deploy command with migration and deployment checks. Keep previews disabled or protected.
8. Leave Slack disabled until Dojah's Slack admin approves a bot and callback routing; configure tokens as secrets rather than any git file. Native Slack button callbacks are intentionally blocked in this standalone copy until the callback path is separately reviewed. No independent colleague outreach.

Cloudflare docs:
- https://developers.cloudflare.com/workers/configuration/cloudflare-access/
- https://developers.cloudflare.com/d1/get-started/
- https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/


## Deploy to Vercel (preferred alternative)

The same application core now runs as a Vercel Node.js function with Turso/libSQL storage and Google OpenID Connect. All data routes require validated identity, exact-email role access, same-origin writes and the server-side database. The requester link also requires an explicitly approved email. Unconfigured deployments deny access rather than exposing sample or real data.

1. Use Dojah's authorized Vercel Pro or Enterprise team (Hobby is for personal, non-commercial use). Create a project from this repository with Framework Preset **Other**. Node.js 24 is configured.
2. Add a **new Turso Cloud database** through Vercel Marketplace, connected only to the production environment. It supplies `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. Apply the schema from a trusted administrator environment using `npm run migrate:turso` with those credentials available securely in the environment. Never use production secrets in preview builds.
3. Create a Google OAuth web client in a company-approved Google Cloud project. Configure the consent screen for the approved users, add the exact production callback `https://YOUR-PRODUCTION-DOMAIN/auth/callback`, and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Production. Google Workspace accounts must have an authoritative verified email; personal Gmail addresses work only when explicitly authorized. The verified Google subject binds each invited designer on first login.
4. Set `PUBLIC_ORIGIN` to the exact HTTPS production origin (no trailing slash) and `OWNER_EMAIL` to the verified design lead's email; set `REQUESTER_EMAILS` to comma-separated, explicitly approved requester work addresses. The lead can invite designers by work email from the dashboard. Use protected environment settings for all of these values, not the public repository.
5. Generate independent cryptographically random 32+ character values and set `SESSION_SECRET`, `BRIEF_TOKEN`, `BOOTSTRAP_TOKEN`, and `CRON_SECRET` in Production. Access is granted via Google login, not the bootstrap code; the existing Sites bootstrap endpoint is disabled. Do not publish the briefing URL or credentials.
6. Deploy. Verify the production URL, unauthenticated login redirect, authorized lead, independent designer and approved requester accounts, rejection of unauthorized users and persistence across fresh invocations. The Vercel Cron job runs at 15:00 UTC with `CRON_SECRET`; use the paid team plan for accurate scheduling. Do not share links until access tests pass.
7. Real Slack callbacks and external assistant monitoring remain disabled on this independent deployment until the organization approves and configures the integrations. The existing private Sites pilot is unaffected; do not transfer live data without authorization.

Official setup references: [Vercel Functions](https://vercel.com/docs/functions/runtimes/node-js), [Turso Marketplace](https://vercel.com/marketplace/tursocloud/database), [Google OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [Vercel cron security](https://vercel.com/docs/cron-jobs/manage-cron-jobs).

## Deploy to Netlify (current production target)

Netlify's native managed PostgreSQL database and built-in Identity replace the external Turso and Google services for this target. The core workflow and role checks are shared; its PostgreSQL adapter is covered by the full workflow suite. The site remains invitation-only at the application level.

1. Connect the project to the approved GitHub repository. The root `netlify.toml` sets Node.js 24, tests before builds, the browser login assets and the server-side functions directory.
2. Deploy with `@netlify/database` installed. Netlify provisions a fresh database and applies the schema under `netlify/database/migrations/`. Never import the private Sites pilot database or identities without approval.
3. In the Netlify project's Identity dashboard enable Identity and set registration to **Invite only**. Keep email confirmation enabled. Invite the exact design lead email and named authorized participants; the email and password flow supports invite activation and password recovery. The functions verify identity through Netlify's official SDK, and core verifies active membership and exact email on every request. Do not rely on HTTP identity headers.
4. Set `PUBLIC_ORIGIN` to the exact HTTPS production address and `OWNER_EMAIL` to the verified lead's work email. Set `REQUESTER_DOMAIN` to the exact company email domain (e.g., `dojah.io`) for self-service brief access. Optional `REQUESTER_EMAILS` supports separately approved addresses. Generate independent random 32+ character secrets for `SESSION_SECRET`, `CRON_SECRET`, `BRIEF_TOKEN` and `BOOTSTRAP_TOKEN`. Set these only in production Functions environment; do not commit them. Google OAuth and Turso configuration are not required for this target.
5. Verify the production site blocks unauthorized users, invited lead/designer/requester paths remain separate and a practice brief persists between requests. Native scheduled check-ins run at 15:00 UTC. The independent deployment does not send Slack reminders or use Eliora's Sites connector until those integrations are approved and securely wired.

See [Netlify function routing](https://docs.netlify.com/build/functions/configuration/), [managed PostgreSQL](https://docs.netlify.com/build/data-and-storage/netlify-database/), [Identity](https://docs.netlify.com/manage/security/secure-access-to-sites/identity/get-started/), and [scheduled functions](https://docs.netlify.com/build/functions/scheduled-functions/). Netlify's free plan can host commercial low-traffic projects within its credit limit; do not enable paid usage or automatic recharge without approval.

### Requester self-service on Netlify

Keep Identity registration **Invite only**. A requester opening the private brief link can ask for an invitation with an email on the configured exact work domain. The app checks the current brief token, the domain, same-origin request and rate limits before using the Netlify Identity invitation endpoint; the requester must accept the invitation and verify ownership of the mailbox. This grants access to the brief form, not the designer or lead workspace. Existing verified work-domain accounts may use the brief immediately. A requester who opens an invitation on a different device should reopen the original brief link after activating their account. The throttling ledger stores hashed addresses rather than raw emails. Designer invitations and assignment permissions remain separate.

### Lead assistant and designer invitations

The Netlify lead workspace uses the native Identity service for designer invitations: add a designer by exact email, then click **Email invite** and confirm the recipient. This does not authorize a requester or designer to manage other accounts. Verified requester email is prefilled in the intake form. The Netlify session cookie is server-issued, HttpOnly, and authoritative over any stale SDK cookie.

The independent lead assistant bridge is disabled unless both distinct production-only secrets `LEAD_ASSISTANT_READ_TOKEN` and `LEAD_ASSISTANT_WRITE_TOKEN` are configured. The read scope is limited to the lead inbox, notification receipts, and aggregate release/check-in status. Assignment uses a separate secret, exact current revision and explicitly confirmed lead choice; no auto-assignment. Do not expose either secret in the browser, repo, logs or chat. Legacy Sites monitoring remains a separate deployment. The native scheduler records aggregate run metadata, not project data.
