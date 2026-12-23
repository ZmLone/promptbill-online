import Link from 'next/link';
import { ArrowRight, AudioLines, Bot, Calculator, ChartNoAxesCombined, Coins, Cpu, Database, Film, Gauge, GitBranch, History, Image, Layers, ListFilter, Play, Scale, Server, SlidersHorizontal, TextCursorInput, Trophy, Video } from 'lucide-react';
import { SiteShell } from '@/components/SiteShell';
import { JsonLd } from '@/components/JsonLd';
import { pageMetadata, canonicalUrl } from '@/lib/seo';

const title = 'AI Tools & LLM Cost Calculators';
const description = 'Count prompt tokens, estimate API spend across text, embeddings, image, video, audio and fine-tuning, simulate traffic routing and compare AI models.';
export const metadata = pageMetadata({ title, description, path: '/tools' });

const groups = [
  ['Your workspace', [
    ['/dashboard', 'Dashboard', 'Review saved workloads and watched models.', Calculator],
    ['/watchlist', 'Model Watchlist', 'Follow models and keep a pricing snapshot.', Cpu],
    ['/updates', 'Watched Changes', 'Review differences since your last saved snapshot.', History],
  ]],
  ['Multimodal & fine-tuning calculators', [
    ['/tools/embeddings-calculator', 'Embeddings Cost Calculator', 'Estimate corpus indexing, re-indexing, real-time queries and Batch discounts.', Database],
    ['/tools/image-cost-calculator', 'Image Generation Calculator', 'Model per-image tiers, per-megapixel rounding, image tokens and editing inputs.', Image],
    ['/tools/video-cost-calculator', 'Video Generation Calculator', 'Estimate per-second video tiers, minimum duration charges and audio policies.', Film],
    ['/tools/audio-voice-calculator', 'Audio & Voice Calculator', 'Separate Speech-to-Text, Text-to-Speech, music generation and audio-token billing.', AudioLines],
    ['/tools/fine-tuning-calculator', 'Fine-Tuning Cost Calculator', 'Separate one-time training costs from recurring hosting and fine-tuned inference.', SlidersHorizontal],
  ]],
  ['Estimate text & LLM costs', [
    ['/workloads', 'Saved Workloads', 'Save application usage and revisit monthly estimates.', Calculator],
    ['/tools/cache-batch-calculator', 'Cache & Batch Calculator', 'Estimate prompt caching, Batch API discounts and context-window fit.', Layers],
    ['/tools/budget-margin-calculator', 'Budget & SaaS Margin Calculator', 'Model API budget capacity, subscription break-even and per-seat gross margins.', Coins],
    ['/tools/agent-rag-calculator', 'Agent, Chatbot & RAG Calculator', 'Model multi-turn history growth, retrieved RAG chunks, tool loops and prefix caching.', Bot],
    ['/tools/rate-limit-calculator', 'Rate-Limit & Concurrency Calculator', 'Check peak RPM/TPM/RPD headroom, latency, in-flight concurrency and worker slots.', Gauge],
    ['/tools/self-hosting-calculator', 'Self-Hosting vs. API Calculator', 'Compare 30-day API spend against GPU cluster costs, break-even volume and peak headroom.', Server],
    ['/tools/token-counter', 'Token Counter', 'Paste a prompt to estimate tokens and input costs across providers.', TextCursorInput],
    ['/#estimator', 'API Cost Calculator', 'Adjust input and output volumes to estimate your model bill in USD.', Calculator],
    ['/tools/routing-simulator', 'Routing Simulator', 'Split requests between two models and estimate monthly savings.', GitBranch],
  ]],
  ['Choose and test models', [
    ['/tools/llm-selector', 'LLM Selector', 'Find models that match your task, context needs and budget.', ListFilter],
    ['/compare', 'Model Comparison', 'Compare up to six models by price, throughput and quality.', Scale],
    ['/playground', 'Playground', 'Run one prompt across multiple models and compare their answers.', Play],
    ['/leaderboard', 'Benchmark Leaderboard', 'Rank models by speed, benchmark score or value.', Trophy],
    ['/models', 'Model Directory', 'Explore capabilities, hosting providers and individual cost calculators.', Cpu],
  ]],
  ['Explore pricing', [
    ['/pricing', 'API Pricing', 'Compare endpoint prices with your own cache and output mix.', ChartNoAxesCombined],
    ['/pricing/cheapest-models', 'Lowest-cost Models', 'Find low-cost options for high-volume workloads.', Coins],
    ['/pricing/price-history', 'Price History', 'Track API price changes over time.', History],
    ['/pricing/ai-subscriptions', 'AI Subscriptions', 'Compare monthly plans and included features.', Layers],
    ['/pricing/image-models', 'Image Pricing', 'Check rates for image generation.', Image],
    ['/pricing/video-models', 'Video Pricing', 'Compare video generation costs.', Video],
  ]],
] as const;

export default function ToolsPage() {
  const items = groups.flatMap(([, tools]) => [...tools]);
  return (
    <SiteShell currentPath="/tools" hidePageHeader>
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description,
        url: canonicalUrl('/tools'), mainEntity: {
          '@type': 'ItemList', itemListElement: items.map(([href, name], i) => ({
            '@type': 'ListItem', position: i + 1, name, url: canonicalUrl(href),
          })),
        },
      }} />
      <div className="mx-auto max-w-6xl space-y-9 py-4">
        <header className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-100 via-teal-50 to-white p-6 sm:p-10">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-800">PromptBill · Tools</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl">AI tools &amp; cost calculators</h1>
          <p className="mt-3 max-w-xl leading-relaxed text-slate-700">Estimate what a workload will cost, find a model that fits your budget and test it with your own prompts.</p>
        </header>
        {groups.map(([label, tools]) => (
          <section key={label}>
            <h2 className="mb-4 text-xl font-bold tracking-tight text-slate-950">{label}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {tools.map(([href, name, detail, Icon]) => (
                <Link key={href} href={href} prefetch={false}
                  className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-colors hover:border-teal-500 active:bg-teal-50">
                  <div className="flex items-center justify-between text-teal-800">
                    <Icon className="size-10 rounded-xl bg-emerald-50 p-2.5" aria-hidden="true"/>
                    <ArrowRight size={18} className="motion-safe:transition-transform group-hover:translate-x-1" aria-hidden="true"/>
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-950">{name}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">{detail}</p>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </SiteShell>
  );
}
