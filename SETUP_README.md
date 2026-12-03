# PromptBill Brand Logo & Favicon Fix (v2)

## Why the Header Logo Was Broken & Favicon Flip-Flopped
1. `SiteShell.tsx` imports `<BrandMark />` from `src/components/BrandMark.tsx` for both the header (`size={38}`) and footer (`size={30}`). Replacing `src/components/BrandMark.tsx` fixes both automatically without changing `SiteShell.tsx`.
2. Any leftover `favicon.ico`, `icon.*`, or `apple-icon.*` inside `src/app/` conflicts with `public/favicon.ico` and causes Chrome to intermittently load the old green icon. Adding `?v=2` forces browsers and Vercel's edge cache to drop the old icon immediately.

## Installation Checklist
1. **Delete conflicting icon files:**
   - Delete any `favicon.ico`, `icon.png`, `icon.svg`, or `apple-icon.png` inside `src/app/`.
   - Delete any stray root icon files (`favicon.ico`, `favicon (2).ico`, `favicon-*.png`, `apple-icon.png`, `apple-touch-icon.png`, `icon (1).svg`) in the repo root.
2. **Copy the files from this ZIP into `promptbill-online/`:**
   - `public/logo.png`
   - `public/favicon.ico`
   - `public/favicon-16x16.png`
   - `public/favicon-32x32.png`
   - `public/favicon-48x48.png`
   - `public/apple-touch-icon.png`
   - `public/icon-192.png`
   - `public/icon-512.png`
   - `src/components/BrandMark.tsx` (replaces the broken component used by `SiteShell.tsx`)
   - `src/app/manifest.ts`
3. **Update `src/app/layout.tsx`:**
   - Copy the `icons` (`?v=2` URLs), `metadataBase`, and `manifest` fields from `src/app/metadata-icons-snippet.ts` into your `metadata` export in `src/app/layout.tsx`.
4. **Push & Verify:**
   - Commit and push to `main`.
   - After Vercel deploys, open `https://promptbill.online/logo.png?v=2` and `https://promptbill.online/favicon.ico?v=2` in your browser and hard-refresh (`Ctrl+F5`).
