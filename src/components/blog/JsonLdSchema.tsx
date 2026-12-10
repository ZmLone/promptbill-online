import { BlogPost } from "@/types/blog";

interface JsonLdSchemaProps {
  post: BlogPost;
}

export function JsonLdSchema({ post }: JsonLdSchemaProps) {
  const blogPostingSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.metaDescription,
    image: post.ogImage ? [post.ogImage] : undefined,
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    articleSection: post.category,
    keywords: post.tags.join(", "),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": post.canonicalUrl,
    },
    author: {
      "@type": "Organization",
      name: post.author.name,
      url: post.author.profileUrl,
    },
    publisher: {
      "@type": "Organization",
      name: "PromptBill",
      url: "https://promptbill.online",
      logo: {
        "@type": "ImageObject",
        url: "https://promptbill.online/images/blog/author-promptbill-desk.svg",
      },
    },
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://promptbill.online",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Blog",
        item: "https://promptbill.online/blog",
      },
      {
        "@type": "ListItem",
        position: 3,
        name: post.category,
        item: "https://promptbill.online/blog",
      },
      {
        "@type": "ListItem",
        position: 4,
        name: post.title,
        item: post.canonicalUrl,
      },
    ],
  };

  const schemas: Record<string, unknown>[] = [
    blogPostingSchema,
    breadcrumbSchema,
  ];

  if (post.faqs.length > 0) {
    schemas.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: post.faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.answer,
        },
      })),
    });
  }

  return (
    <>
      {schemas.map((schema, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}
    </>
  );
}
