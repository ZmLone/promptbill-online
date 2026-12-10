# PromptBill SEO & GEO Update Checklist

1. **Delete `public/llms.txt`** in `ZmLone/promptbill-online` so `/llms.txt` is served dynamically by `src/app/llms.txt/route.ts` with live model counts, freshness timestamps, and latest news.
2. **Optional Cleanup**: Remove unused snippet/duplicate schema files if nothing imports them (`src/app/jsonld-logo-snippet.ts`, `src/app/metadata-icons-snippet.ts`, `layout-icons-snippet.txt`, `src/lib/seoSchema.ts`, `src/lib/seoSchemas.ts`).
3. **Google Search Console & IndexNow**:
   - After pushing to `main` and deploying on Render, submit `https://promptbill.online/sitemap.xml` in Google Search Console and Bing Webmaster Tools.
   - Trigger `.github/workflows/indexnow.yml` (or `POST /api/indexnow`) to notify Bing/Yandex immediately.
