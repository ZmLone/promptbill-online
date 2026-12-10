import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BlogHeader } from "@/components/blog/BlogHeader";
import { CopyableCodeBlock } from "@/components/blog/CopyableCodeBlock";
import { FaqAccordion } from "@/components/blog/FaqAccordion";
import { JsonLdSchema } from "@/components/blog/JsonLdSchema";
import { ReadingProgressBar } from "@/components/blog/ReadingProgressBar";
import {
  TableOfContentsSidebar,
  TocItem,
} from "@/components/blog/TableOfContentsSidebar";
import {
  BLOG_POSTS,
  getPostBySlug,
  getRelatedPosts,
} from "@/data/posts";

interface BlogArticlePageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({
    slug: post.slug,
  }));
}

export async function generateMetadata({
  params,
}: BlogArticlePageProps): Promise<Metadata> {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post) {
    return {
      title: "Post Not Found | PromptBill",
    };
  }

  return {
    title: post.metaTitle,
    description: post.metaDescription,
    alternates: {
      canonical: post.canonicalUrl,
    },
    openGraph: {
      title: post.metaTitle,
      description: post.metaDescription,
      url: post.canonicalUrl,
      siteName: "PromptBill",
      type: "article",
      publishedTime: post.publishedAt,
      modifiedTime: post.updatedAt,
      section: post.category,
      images: post.ogImage
        ? [
            {
              url: post.ogImage,
              width: post.heroImage.width,
              height: post.heroImage.height,
              alt: post.heroImage.alt,
            },
          ]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: post.metaTitle,
      description: post.metaDescription,
      images: post.ogImage ? [post.ogImage] : undefined,
    },
  };
}

export default async function BlogArticlePage({
  params,
}: BlogArticlePageProps) {
  const { slug } = await params;
  const post = getPostBySlug(slug);

  if (!post) {
    notFound();
  }

  const tocItems: TocItem[] = post.sections.map((section) => ({
    id: section.id,
    text: section.heading,
    level: section.level,
  }));

  const relatedPosts = getRelatedPosts(post);

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#0F172A] antialiased dark:bg-[#0B0F19] dark:text-[#F8FAFC]">
      <JsonLdSchema post={post} />
      <ReadingProgressBar />
      <BlogHeader />

      <main className="mx-auto w-full max-w-7xl px-4 pt-8 pb-20 sm:px-6 lg:px-8">
        {/* Article Header */}
        <header className="max-w-4xl">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400"
          >
            <Link
              href="/"
              className="hover:text-[#0F172A] dark:hover:text-white"
            >
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              href="/blog"
              className="hover:text-[#0F172A] dark:hover:text-white"
            >
              Blog
            </Link>
            <span aria-hidden="true">/</span>
            <span className="text-blue-600 dark:text-blue-400">
              {post.category}
            </span>
          </nav>

          <h1 className="mt-4 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl lg:text-5xl dark:text-[#F8FAFC]">
            {post.title}
          </h1>

          <p className="mt-4 max-w-[70ch] text-lg leading-[1.6] text-slate-600 dark:text-slate-300">
            {post.subtitle}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500 sm:text-sm dark:text-slate-400">
            <span>
              Published <time dateTime={post.publishedAt}>{post.publishedAt}</time>
            </span>
            <span aria-hidden="true">&middot;</span>
            <span>
              Updated <time dateTime={post.updatedAt}>{post.updatedAt}</time>
            </span>
            <span aria-hidden="true">&middot;</span>
            <span>{post.readTimeMinutes} min read</span>
          </div>

          {/* Author Bio Card with E-E-A-T Credentials */}
          <div className="mt-6 flex items-start gap-4 rounded-2xl border border-slate-200/90 bg-white/90 p-4 shadow-xs backdrop-blur-md sm:p-5 dark:border-slate-800 dark:bg-slate-900/70">
            <img
              src={post.author.avatarUrl}
              alt={post.author.avatarAlt}
              width={48}
              height={48}
              loading="eager"
              className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover dark:border-slate-700"
            />
            <div>
              <div className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {post.author.name}
              </div>
              <div className="text-xs font-medium text-blue-600 dark:text-blue-400">
                {post.author.role}
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {post.author.credentials}
              </p>
            </div>
          </div>

          {/* Hero Visual */}
          <figure className="mt-8 overflow-hidden rounded-2xl border border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900">
            <img
              src={post.heroImage.src}
              alt={post.heroImage.alt}
              width={post.heroImage.width}
              height={post.heroImage.height}
              loading="eager"
              className="aspect-video w-full object-cover"
            />
            {post.heroImage.caption && (
              <figcaption className="border-t border-slate-200/80 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                {post.heroImage.caption}
              </figcaption>
            )}
          </figure>
        </header>

        {/* Two-Column Reading Layout */}
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
          <article className="lg:col-span-8">
            {/* GEO-Optimized Key Takeaways / TL;DR Box */}
            <section
              aria-label="Key takeaways and summary"
              className="rounded-2xl border border-blue-200/80 bg-blue-50/70 p-6 backdrop-blur-md sm:p-7 dark:border-blue-900/60 dark:bg-blue-950/30"
            >
              <h2 className="text-sm font-bold uppercase tracking-wider text-blue-800 dark:text-blue-300">
                Key Takeaways / TL;DR
              </h2>
              <ul className="mt-3.5 space-y-2.5 text-base leading-[1.65] text-slate-800 dark:text-slate-200">
                {post.keyTakeaways.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Body Sections */}
            <div className="mt-10 space-y-11">
              {post.sections.map((section) => (
                <section
                  key={section.id}
                  id={section.id}
                  className="scroll-mt-24"
                >
                  {section.level === 2 ? (
                    <h2 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                      {section.heading}
                    </h2>
                  ) : (
                    <h3 className="text-xl font-semibold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                      {section.heading}
                    </h3>
                  )}

                  <div className="mt-4 space-y-4">
                    {section.paragraphs.map((p, idx) => (
                      <p
                        key={idx}
                        className="max-w-[70ch] text-base leading-[1.7] text-slate-700 sm:text-[17px] dark:text-slate-300"
                      >
                        {p}
                      </p>
                    ))}
                  </div>

                  {section.blockquote && (
                    <blockquote className="my-6 max-w-[70ch] rounded-r-xl border-l-4 border-blue-600 bg-white/80 py-3.5 pr-4 pl-5 dark:border-blue-400 dark:bg-slate-900/60">
                      <p className="text-base italic leading-[1.7] text-[#0F172A] dark:text-slate-100">
                        &ldquo;{section.blockquote.quote}&rdquo;
                      </p>
                      {section.blockquote.attribution && (
                        <footer className="mt-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                          &mdash; {section.blockquote.attribution}
                        </footer>
                      )}
                    </blockquote>
                  )}

                  {section.bullets && section.bullets.length > 0 && (
                    <ul className="mt-4 max-w-[70ch] list-disc space-y-2 pl-5 text-base leading-[1.7] text-slate-700 dark:text-slate-300">
                      {section.bullets.map((bullet) => (
                        <li key={bullet}>{bullet}</li>
                      ))}
                    </ul>
                  )}

                  {section.callout && (
                    <div
                      className={`my-6 max-w-[70ch] rounded-xl border p-4 sm:p-5 ${
                        section.callout.variant === "warning"
                          ? "border-amber-300/80 bg-amber-50/80 text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-100"
                          : section.callout.variant === "tip"
                          ? "border-emerald-300/80 bg-emerald-50/80 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-100"
                          : "border-slate-200 bg-slate-100/80 text-slate-900 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-100"
                      }`}
                    >
                      <div className="text-sm font-semibold">
                        {section.callout.title}
                      </div>
                      <p className="mt-1.5 text-sm leading-[1.65] opacity-90">
                        {section.callout.body}
                      </p>
                    </div>
                  )}

                  {section.codeBlock && (
                    <div className="max-w-[70ch]">
                      <CopyableCodeBlock
                        title={section.codeBlock.title}
                        language={section.codeBlock.language}
                        code={section.codeBlock.code}
                      />
                    </div>
                  )}

                  {section.table && (
                    <div className="my-6 overflow-x-auto rounded-xl border border-slate-200/90 bg-white/90 dark:border-slate-800 dark:bg-slate-900/70">
                      <table className="w-full border-collapse text-left text-sm">
                        <caption className="border-b border-slate-200/80 px-4 py-2.5 text-left text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                          {section.table.caption}
                        </caption>
                        <thead>
                          <tr className="border-b border-slate-200/80 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
                            {section.table.headers.map((header) => (
                              <th
                                key={header}
                                className="px-4 py-3 font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
                              >
                                {header}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                          {section.table.rows.map((row, rIdx) => (
                            <tr key={rIdx}>
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className={`px-4 py-3 ${
                                    cIdx === 0
                                      ? "font-medium text-[#0F172A] dark:text-slate-100"
                                      : "text-slate-600 dark:text-slate-300"
                                  }`}
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              ))}
            </div>

            {/* FAQ Section */}
            <FaqAccordion faqs={post.faqs} />

            {/* Verified Citations */}
            {post.citations.length > 0 && (
              <section
                aria-labelledby="citations-heading"
                className="mt-10 max-w-[70ch] rounded-2xl border border-slate-200/90 bg-white/80 p-5 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <h2
                  id="citations-heading"
                  className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400"
                >
                  Sources &amp; Citations
                </h2>
                <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-slate-600 dark:text-slate-300">
                  {post.citations.map((cite) => (
                    <li key={cite.url}>
                      <a
                        href={cite.url}
                        className="font-medium text-blue-600 underline decoration-blue-300 underline-offset-4 hover:text-blue-700 dark:text-blue-400 dark:decoration-blue-800"
                      >
                        {cite.title}
                      </a>{" "}
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        ({cite.publisher} &middot; verified {cite.verifiedDate})
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </article>

          {/* Right Sticky Sidebar: TOC + Social Share */}
          <div className="lg:col-span-4">
            <TableOfContentsSidebar
              items={tocItems}
              shareUrl={post.canonicalUrl}
              shareTitle={post.title}
            />
          </div>
        </div>

        {/* Related Articles ("Read Next" 3-Card Grid) */}
        <section
          aria-labelledby="read-next-heading"
          className="mt-16 border-t border-slate-200/90 pt-12 dark:border-slate-800"
        >
          <div className="flex items-center justify-between">
            <h2
              id="read-next-heading"
              className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]"
            >
              Read Next
            </h2>
            <Link
              href="/blog"
              className="text-sm font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400"
            >
              All articles &rarr;
            </Link>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-3">
            {relatedPosts.map((rel) => (
              <article
                key={rel.slug}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/90 shadow-xs transition hover:-translate-y-0.5 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/70 dark:hover:border-slate-700"
              >
                <Link
                  href={`/blog/${rel.slug}`}
                  className="block aspect-video w-full overflow-hidden bg-slate-100 dark:bg-slate-800"
                >
                  <img
                    src={rel.heroImage.src}
                    alt={rel.heroImage.alt}
                    width={rel.heroImage.width}
                    height={rel.heroImage.height}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                  />
                </Link>
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                      {rel.category}
                    </span>
                    <h3 className="mt-1.5 text-base font-semibold leading-snug text-[#0F172A] group-hover:text-blue-600 dark:text-[#F8FAFC] dark:group-hover:text-blue-400">
                      <Link href={`/blog/${rel.slug}`}>{rel.title}</Link>
                    </h3>
                  </div>
                  <div className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                    {rel.readTimeMinutes} min read &middot;{" "}
                    <time dateTime={rel.publishedAt}>{rel.publishedAt}</time>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
