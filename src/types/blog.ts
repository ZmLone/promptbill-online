export type BlogCategory =
  | "All"
  | "AI Prompts"
  | "Invoicing & Billing"
  | "Automation"
  | "Case Studies";

export type PostCategory = Exclude<BlogCategory, "All">;

export interface AuthorProfile {
  name: string;
  role: string;
  credentials: string;
  avatarUrl: string;
  avatarAlt: string;
  profileUrl: string;
}

export interface ArticleImage {
  src: string;
  alt: string;
  width: number;
  height: number;
  caption?: string;
}

export interface ComparisonTableData {
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface CalloutBlock {
  variant: "info" | "warning" | "tip";
  title: string;
  body: string;
}

export interface PromptOrCodeBlock {
  id: string;
  title: string;
  language: string;
  code: string;
  copyLabel?: string;
}

export interface ArticleSection {
  id: string;
  heading: string;
  level: 2 | 3;
  paragraphs: string[];
  blockquote?: {
    quote: string;
    attribution?: string;
  };
  callout?: CalloutBlock;
  codeBlock?: PromptOrCodeBlock;
  table?: ComparisonTableData;
  bullets?: string[];
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface CitationSource {
  title: string;
  url: string;
  publisher: string;
  verifiedDate: string;
}

export interface BlogPost {
  slug: string;
  title: string;
  subtitle: string;
  metaTitle: string;
  metaDescription: string;
  canonicalUrl: string;
  ogImage?: string;
  category: PostCategory;
  tags: string[];
  publishedAt: string;
  updatedAt: string;
  readTimeMinutes: number;
  featured?: boolean;
  heroImage: ArticleImage;
  author: AuthorProfile;
  keyTakeaways: string[];
  sections: ArticleSection[];
  faqs: FaqItem[];
  citations: CitationSource[];
  relatedSlugs: string[];
}
