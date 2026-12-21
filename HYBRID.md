# PromptBill static site and API

Use Node 22 or 24, npm ci, then npm run build:next. Run npm run preview
locally after building. The build generates public/data/worker-models.json
before Next type checking. Wrangler routes /api/* to worker/index.ts.
All public HTML, including the empty admin shell, is served from out.
Only authenticated requests to /api/admin/registry can load admin data.

Keep secrets in Worker runtime settings. Only NEXT_PUBLIC_TURNSTILE_SITE_KEY
belongs in the public build. Use TURNSTILE_SECRET_KEY at runtime.
Keep preview secrets separate. For preview publishing set PUBLISH_BRANCH
to a disposable branch before enabling GITHUB_TOKEN. Publishing defaults to main
and writes GitHub files, so the site's production build must track the target branch.
Admin reads Turso first if configured. Check that the database syncs with published
files before using both sources.

- Login uses ADMIN_PASSWORD and ADMIN_SESSION_SECRET.
- Votes use PROMPTBILL_VOTE_SECRET and KV_REST_API_URL / KV_REST_API_TOKEN
  for Upstash Redis. Verify persistent=true
  on GET /api/votes. In-memory fallback does not persist across instances.
- Inference uses GEMINI_API_KEY and OPENROUTER_API_KEY.
- Turso uses TURSO_DATABASE_URL and TURSO_AUTH_TOKEN.
- Contact uses CONTACT_WEBHOOK_URL or RESEND_API_KEY with CONTACT_FROM_EMAIL,
  CONTACT_NOTIFY_EMAIL and ADVERTISE_NOTIFY_EMAIL.
- Check CRON_SECRET and INDEXNOW_KEY for the corresponding integrations.

Before production, test authenticated edits against a preview branch, a real
playground request, vote persistence, contact delivery and history refresh.
Check Workers logs for CPU time including cold starts. Large history merges
and admin writes remain potential Free plan limits. Legacy social image
requests use a static icon. No production deployment is required for local tests.


## Email alert runtime

Email alerts ship disabled. Enable only after explicit approval for live mail and
any required provisioning. The contact integration keeps its own credentials
and operator recipients. Run `npm run test:alert-email` for local D1 and
fake-mail checks.

- Bind a dedicated D1 database as `ALERT_EMAIL_DB` and apply
  `db/alert-email.sql`, then apply `db/alert-email-price-threshold.sql` and
  `db/alert-email-budget.sql` once each in that order. On existing databases,
  apply only the missing migrations before deploying the new Worker. Existing
  consents are preserved. Use distinct databases and secrets for each environment.
- Set `ALERT_EMAIL_ORIGIN` to the exact public HTTPS origin and provide a
  dedicated 32-byte random `ALERT_EMAIL_SIGNING_KEY` encoded as 64 lowercase
  hex digits. Preserve the key across deploys. Rotating it invalidates emailed
  links and changes the abuse and deduplication keys, so reset subscriptions
  and reverify recipients as part of a planned rotation.
- Use an alert-only `ALERT_EMAIL_RESEND_KEY` with a verified
  `ALERT_EMAIL_FROM` sender. Disable link and open tracking. Keep message
  bodies, addresses, request bodies and tokens out of observability tools.
- Configure a Worker Cron Trigger after approval (an hourly run is suitable).
  The scheduled handler prunes expired requests and old delivery claims. Enable
  sends explicitly with `ALERT_EMAIL_ENABLED=true` once the trigger and schema
  are working. Monitor aggregate failures and scheduled-run health.
- Set the enabled flag to false to stop enrollment and new dispatch while
  keeping management links and cleanup available. Preserve the origin, key and
  database for this. Allow already in-flight provider requests to finish.
- Only confirmed subscriptions receive reviewed events dated after the
  confirmation or resume day (UTC), within the last 30 calendar days. Each
  email address subscribes to one alert type for one watched model or saved
  workload. For
  deprecations, subscribers choose individual alerts or a digest for the
  previous completed Monday-through-Sunday UTC week. For price changes,
  subscribers choose a minimum percent change in either standard rate and
  receive individual emails with the dated before-and-after quotes. The
  Worker uses the same reviewed catalog pairs as the in-app inbox. Budget
  subscriptions use a separately consented numeric snapshot for one comparable
  saved workload: input and output tokens per request, daily calls, retry rate,
  monthly budget and conversion rate. The message lists the direction and
  before-and-after estimates in USD. Workload IDs, names and history stay local.
  Edits to a local workload require a new verified subscription to update the
  snapshot. Successor subscriptions cover future reviewed changes to the direct
  successor of one watched text model. Eligibility follows the catalog: users can
  subscribe while a model is actively tracked or after it leaves the active list
  if its direct successor is active. Each notice includes the verified route,
  documented limits and catalog revision. It shares the existing D1 schema.
  One verification attempt per address, three per connection address per
  day, and twenty globally per hour bound enrollment abuse. A scheduled run
  claims at most 25 deliveries. Unsubscribe deletes the address and preference.
  Maintenance prunes pending addresses and abuse identifiers after 24 hours and
  delivery identifiers when their events leave the 30-day window. Review
  provider and hosting backup retention before enabling.
- The Worker claims each recipient/event or recipient/week before transport and
  uses a provider idempotency key. Failed or ambiguous attempts are never retried automatically
  to prevent duplicate mail. A crash after claim or provider outage can drop
  that alert. An unsubscribe stops future claims and eligibility is checked
  again before dispatch. An in-flight delivery may still arrive.
