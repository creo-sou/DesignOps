# Dojah DesignOps

Internal brand-design operations hub: briefs, scope and priority, designer assignment, reviews, delivery, work history, KPIs, daily check-ins, and lead-only access.

## Security and data

This standalone checkout contains application source and schema only, not the existing hosted pilot's database, secrets, identities or invite links. Do not upload real company data to an unapproved account. Use a private repository and a company-approved hosting account. The standalone authentication wrapper denies all traffic without an actual Cloudflare Access authenticated context, matching application audience, and production origin. The app then enforces its own lead/designer/requester permissions. Forged proxy identity headers cannot authorize requests.

The old Sites infrastructure is not used by this deployment. Its service and MCP ingress are intentionally disabled. Slack interactivity requires a separately approved signed callback design and is not enabled. Existing Eliora monitoring continues for the Sites pilot only until a new approved connection is installed and tested.

## Local tests

Install Node.js 22 or newer, then run:

```sh
npm run check
```

Tests use isolated in-memory SQLite and synthetic identities; they never contact real colleagues or the current hosting environment. The Access boundary tests simulate Cloudflare's trusted execution context.

## Deploy to a company-controlled Cloudflare Worker

1. Create a private GitHub repository and connect it to the company-approved Cloudflare account. Cloudflare Workers + D1 match the current code; Vercel would need a different database and auth adapter.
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
