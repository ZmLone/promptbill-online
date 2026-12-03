# PromptBill Brand Logo, Favicon & Google Search Icon Setup

## 1. Delete Stray Root Icon Files First
In your repository root (`promptbill-online/`), delete these misplaced files sitting outside `public/` and `src/app/`:
- `favicon.ico`
- `favicon (2).ico`
- `favicon-16x16.png`
- `favicon-32x32.png`
- `favicon-48x48.png`
- `apple-icon.png`
- `apple-touch-icon.png`
- `icon (1).svg`

Also check `src/app/` and remove any old `favicon.ico`, `icon.*`, or `apple-icon.*` files so Next.js does not hit a route conflict with `public/`.

## 2. Copy Generated Files into Your Repo
Copy the contents of this archive into `promptbill-online/`:
- `public/favicon.ico` (contains 16x16, 32x32, and 48x48 icons)
- `public/favicon-16x16.png`
- `public/favicon-32x32.png`
- `public/favicon-48x48.png`
- `public/apple-touch-icon.png` (180x180)
- `public/icon-192.png` (192x192)
- `public/icon-512.png` (512x512)
- `public/logo.png` (512x512 crisp brand mark for Header/Footer)
- `src/app/manifest.ts` (auto-generates `/manifest.webmanifest`)
- `src/components/BrandLogo.tsx` (reusable Header/Navbar logo component)

## 3. Update `src/app/layout.tsx`
Merge the `metadataBase`, `icons`, and `manifest` properties from `src/app/metadata-icons-snippet.ts` into your existing `export const metadata: Metadata` in `src/app/layout.tsx`.

## 4. Update Your Header & JSON-LD Schema
- Import `<BrandLogo />` from `@/components/BrandLogo` in your Header/Navbar (and Footer if desired).
- In `src/lib/seoSchema.ts` / `src/lib/seoSchemas.ts`, point your `Organization` logo URL to `https://promptbill.online/icon-512.png` (512x512).
- Ensure `src/app/robots.ts` allows crawling `/favicon.ico`, `/icon-192.png`, `/icon-512.png`, and `/manifest.webmanifest`.

## 5. Deploy & Trigger Google Search Favicon Indexing
1. Commit and push to GitHub (`main`), then wait for Vercel to deploy.
2. Verify in your browser that `https://promptbill.online/favicon.ico` and `https://promptbill.online/icon-192.png` return HTTP 200 with the new **P.** logo.
3. In **Google Search Console** -> **URL Inspection**, inspect `https://promptbill.online/` and click **Request Indexing**.
