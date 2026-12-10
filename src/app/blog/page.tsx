import type { Metadata } from "next";
import { BlogHeader } from "@/components/blog/BlogHeader";
import { BlogIndexClient } from "@/components/blog/BlogIndexClient";
import { getFeaturedPost, getSortedPosts } from "@/data/posts";

export const metadata: Metadata = {
  title: "Engineering Blog | LLM API Token Economics & Routing — PromptBill",
  description:
    "In-depth guides on LLM API token math, prompt caching break-even formulas, hybrid model routing, and billing audits for promptbill.online.",
  alternates: {
    canonical: "https://promptbill.online/blog",
  },
  openGraph: {
    title: "PromptBill Blog — LLM Token Economics & API Cost Guides",
    description:
      "Actionable cost formulas, benchmarks, and routing strategies for AI builders and engineering teams.",
    url: "https://promptbill.online/blog",
    siteName: "PromptBill",
    type: "website",
    images: [
      {
        url: "https://promptbill.online/images/blog/hero-output-tokens.svg",
        width: 1200,
        height: 675,
        alt: "PromptBill Engineering Blog preview",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "PromptBill Blog — LLM Token Economics & API Cost Guides",
    description:
      "Actionable cost formulas, benchmarks, and routing strategies for AI builders and engineering teams.",
    images: ["https://promptbill.online/images/blog/hero-output-tokens.svg"],
  },
};

export default function BlogPage() {
  const posts = getSortedPosts();
  const featuredPost = getFeaturedPost();

  const collectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "PromptBill Blog",
    description:
      "Articles on LLM token economics, prompt caching, model routing, and API cost optimization.",
    url: "https://promptbill.online/blog",
    publisher: {
      "@type": "Organization",
      name: "PromptBill",
      url: "https://promptbill.online",
    },
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0F172A] antialiased dark:bg-[#0B0F19] dark:text-[#F8FAFC]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionSchema) }}
      />
      <BlogHeader />
      <main className="pb-16">
        <BlogIndexClient posts={posts} featuredPost={featuredPost} />
      </main>
    </div>
  );
}
