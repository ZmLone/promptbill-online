"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BlogCategory, BlogPost } from "@/types/blog";
import { NewsletterBanner } from "./NewsletterBanner";

const CATEGORIES: BlogCategory[] = [
  "All",
  "AI Prompts",
  "Invoicing & Billing",
  "Automation",
  "Case Studies",
];

interface BlogIndexClientProps {
  posts: BlogPost[];
  featuredPost: BlogPost;
}

export function BlogIndexClient({
  posts,
  featuredPost,
}: BlogIndexClientProps) {
  const [selectedCategory, setSelectedCategory] = useState<BlogCategory>("All");
  const [searchQuery, setSearchQuery] = useState("");

  const gridCandidates = useMemo(
    () => posts.filter((post) => post.slug !== featuredPost.slug),
    [posts, featuredPost.slug]
  );

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return gridCandidates.filter((post) => {
      const matchesCategory =
        selectedCategory === "All" || post.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        post.title.toLowerCase().includes(q) ||
        post.subtitle.toLowerCase().includes(q) ||
        post.category.toLowerCase().includes(q) ||
        post.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [gridCandidates, selectedCategory, searchQuery]);

  const firstRow = filteredPosts.slice(0, 3);
  const remainingRows = filteredPosts.slice(3);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
      {/* Featured Hero Post (16:9 split card) */}
      <section aria-label="Featured article" className="pt-8 pb-6 sm:pt-12">
        <article className="grid overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 shadow-xs backdrop-blur-md lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="lg:col-span-7">
            <Link
              href={`/blog/${featuredPost.slug}`}
              className="block aspect-video w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
            >
              <img
                src={featuredPost.heroImage.src}
                alt={featuredPost.heroImage.alt}
                width={featuredPost.heroImage.width}
                height={featuredPost.heroImage.height}
                loading="eager"
                className="h-full w-full object-cover transition duration-300 hover:scale-[1.02]"
              />
            </Link>
          </div>

          <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-5 lg:p-10">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
                  Featured &middot; {featuredPost.category}
                </span>
              </div>

              <h1 className="mt-4 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl dark:text-[#F8FAFC]">
                <Link
                  href={`/blog/${featuredPost.slug}`}
                  className="transition hover:text-blue-600 dark:hover:text-blue-400"
                >
                  {featuredPost.title}
                </Link>
              </h1>

              <p className="mt-3 line-clamp-2 text-base leading-relaxed text-slate-600 dark:text-slate-300">
                {featuredPost.subtitle}
              </p>
            </div>

            <div className="mt-8 flex items-center justify-between border-t border-slate-200/80 pt-5 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <img
                  src={featuredPost.author.avatarUrl}
                  alt={featuredPost.author.avatarAlt}
                  width={36}
                  height={36}
                  loading="eager"
                  className="h-9 w-9 rounded-full border border-slate-200 object-cover dark:border-slate-700"
                />
                <div className="text-xs">
                  <div className="font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {featuredPost.author.name}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    <time dateTime={featuredPost.publishedAt}>
                      {featuredPost.publishedAt}
                    </time>{" "}
                    &middot; {featuredPost.readTimeMinutes} min read
                  </div>
                </div>
              </div>

              <Link
                href={`/blog/${featuredPost.slug}`}
                className="text-sm font-semibold text-blue-600 transition hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                Read &rarr;
              </Link>
            </div>
          </div>
        </article>
      </section>

      {/* Sticky Filter & Instant Keyword Search Sub-Bar */}
      <div className="sticky top-16 z-30 -mx-4 border-y border-slate-200/80 bg-[#FAFAFA]/90 px-4 py-3.5 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 dark:border-slate-800/80 dark:bg-[#0B0F19]/90">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div
            role="tablist"
            aria-label="Filter articles by category"
            className="flex flex-wrap items-center gap-1.5"
          >
            {CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(category)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition sm:text-sm ${
                    active
                      ? "bg-[#0F172A] text-white dark:bg-[#F8FAFC] dark:text-[#0B0F19]"
                      : "border border-slate-200/90 bg-white/80 text-slate-600 hover:border-slate-300 hover:text-[#0F172A] dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:text-white"
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <label htmlFor="blog-search-input" className="sr-only">
              Search articles by keyword
            </label>
            <input
              id="blog-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search topics, tokens, routing..."
              className="h-9 w-full rounded-lg border border-slate-200/90 bg-white/90 px-3.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-900/80 dark:text-[#F8FAFC] dark:placeholder:text-slate-500"
            />
          </div>
        </div>
      </div>

      {/* Article Grid */}
      <section aria-label="Articles" className="py-10">
        {filteredPosts.length === 0 ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-10 text-center dark:border-slate-800 dark:bg-slate-900/60">
            <p className="text-base font-medium text-[#0F172A] dark:text-[#F8FAFC]">
              No matching articles found.
            </p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Try clearing your search filter or selecting another category.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("All");
                setSearchQuery("");
              }}
              className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {firstRow.map((post) => (
                <ArticleCard key={post.slug} post={post} />
              ))}
            </div>

            <NewsletterBanner />

            {remainingRows.length > 0 && (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {remainingRows.map((post) => (
                  <ArticleCard key={post.slug} post={post} />
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function ArticleCard({ post }: { post: BlogPost }) {
  return (
    <article className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 shadow-xs backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700">
      <div>
        <Link
          href={`/blog/${post.slug}`}
          className="block aspect-video w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
        >
          <img
            src={post.heroImage.src}
            alt={post.heroImage.alt}
            width={post.heroImage.width}
            height={post.heroImage.height}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
          />
        </Link>

        <div className="p-6">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {post.category}
            </span>
            <span>{post.readTimeMinutes} min read</span>
          </div>

          <h2 className="mt-3 text-lg font-semibold leading-snug tracking-tight text-[#0F172A] transition group-hover:text-blue-600 dark:text-[#F8FAFC] dark:group-hover:text-blue-400">
            <Link href={`/blog/${post.slug}`}>{post.title}</Link>
          </h2>

          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {post.subtitle}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-slate-200/70 px-6 py-4 text-xs text-slate-500 dark:border-slate-800/80 dark:text-slate-400">
        <span>{post.author.name}</span>
        <time dateTime={post.publishedAt}>{post.publishedAt}</time>
      </div>
    </article>
  );
}
