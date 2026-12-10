# PromptBill Next.js Blog Kit (`/blog` & `/blog/[slug]`)

## What Is Included
- `src/types/blog.ts` — Clean TypeScript interfaces for posts, sections, tables, FAQs, citations, and SEO metadata.
- `src/data/posts.ts` — Starter posts tailored to `promptbill.online` across your categories (`AI Prompts`, `Invoicing & Billing`, `Automation`, `Case Studies`).
- `src/components/blog/*` — `BlogHeader`, `ThemeToggle`, `BlogIndexClient`, `NewsletterBanner`, `ReadingProgressBar`, `TableOfContentsSidebar`, `CopyableCodeBlock`, `FaqAccordion`, and `JsonLdSchema`.
- `src/app/blog/page.tsx` — Blog index page with featured hero post, sticky filter + search bar, 3-column article grid, and inline newsletter banner.
- `src/app/blog/[slug]/page.tsx` — Individual article page with reading progress bar, breadcrumbs, E-E-A-T author card, GEO Key Takeaways box, 2-column layout with scroll-synced TOC & share actions, FAQ accordion, citations, and 3-card Read Next strip.
- `public/images/blog/*` — Aspect-ratio placeholder visuals with explicit dimensions for zero layout shift (CLS = 0).

## Integration Notes
1. If your project uses Tailwind CSS v4, add `@custom-variant dark (&:where(.dark, .dark *));` to your global CSS so the manual Light/Dark `ThemeToggle` switches `.dark` classes reliably.
2. In your root `src/app/layout.tsx`, configure `Inter` or `Plus_Jakarta_Sans` via `next/font/google` so typography renders consistently across routes.
3. Add `/blog` and `/blog/[slug]` entries in your `src/app/sitemap.ts` so search engines index every post automatically.
