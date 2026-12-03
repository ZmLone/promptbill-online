import type { Metadata } from "next";

// Merge these fields into your existing `export const metadata: Metadata` in src/app/layout.tsx
// IMPORTANT: Delete any `favicon.ico`, `icon.png`, `icon.svg`, or `apple-icon.png` inside `src/app/`
// so Next.js only serves the icons from `public/` and stops flip-flopping between old and new icons.

export const brandMetadata: Pick<Metadata, "metadataBase" | "icons" | "manifest"> = {
  metadataBase: new URL("https://promptbill.online"),
  icons: {
    icon: [
      { url: "/favicon.ico?v=2", sizes: "48x48" },
      { url: "/favicon-32x32.png?v=2", sizes: "32x32", type: "image/png" },
      { url: "/favicon-48x48.png?v=2", sizes: "48x48", type: "image/png" },
      { url: "/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png?v=2", sizes: "512x512", type: "image/png" },
    ],
    shortcut: ["/favicon.ico?v=2"],
    apple: [
      { url: "/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" },
    ],
  },
  manifest: "/manifest.webmanifest",
};
