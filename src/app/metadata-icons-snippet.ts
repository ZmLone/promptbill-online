import type { Metadata } from "next";

// Merge these fields into your existing `export const metadata: Metadata` in src/app/layout.tsx
// IMPORTANT: Make sure there is NO duplicate `favicon.ico`, `icon.png`, or `apple-icon.png` inside `src/app/`
// if you serve icons from `public/`, or Next.js will throw a conflicting route error.

export const brandMetadata: Pick<Metadata, "metadataBase" | "icons" | "manifest"> = {
  metadataBase: new URL("https://promptbill.online"),
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-48x48.png", sizes: "48x48", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: ["/favicon.ico"],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  manifest: "/manifest.webmanifest",
};
