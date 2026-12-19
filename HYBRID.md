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
