import Link from 'next/link';
import { ArrowRight, Calculator, ChartNoAxesCombined, Coins, Cpu, GitBranch, History, Image, Layers, ListFilter, Play, Scale, TextCursorInput, Trophy, Video } from 'lucide-react';
import { SiteShell } from '@/components/SiteShell';
import { JsonLd } from '@/components/JsonLd';
import { pageMetadata, canonicalUrl } from '@/lib/seo';

const title = 'AI Tools & LLM Cost Calculators';
const description = 'Count prompt tokens, estimate API spend, simulate traffic routing and compare AI models by price, speed and benchmark performance.';
export const metadata = pageMetadata({ title, description, path: '/tools' });

const groups = [
  ['Estimate costs', [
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
      <div className="tools-index mx-auto max-w-6xl space-y-9 py-4">
        <header className="py-6 sm:py-10">
          <p className="text-xs font-bold uppercase tracking-widest text-teal-800">PromptBill · Tools</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-5xl">AI tools &amp; cost calculators</h1>
          <p className="mt-3 max-w-xl leading-relaxed text-slate-700">Estimate what a workload will cost, find a model that fits your budget and test it with your own prompts.</p>
        </header>
        {groups.map(([label, tools]) => (
          <section key={label} className="grid items-start gap-x-8 border-t border-slate-300 pt-5 md:grid-cols-[1fr_3fr]">
            <h2 className="mb-4 text-xl font-bold tracking-tight text-slate-950">{label}</h2>
            <div className="divide-y divide-slate-200">
              {tools.map(([href, name, detail, Icon]) => (
                <Link key={href} href={href} prefetch={false}
                  className="group grid grid-cols-[auto_1fr_auto] items-center gap-x-4 py-5 first:pt-0 active:bg-teal-50">

                    <Icon className="row-span-2 size-5 text-teal-800" aria-hidden="true"/>
                    <ArrowRight size={18} className="col-start-3 row-start-1 row-span-2 text-teal-800 motion-safe:transition-transform group-hover:translate-x-1" aria-hidden="true"/>
                  <h3 className="col-start-2 row-start-1 text-base font-semibold text-slate-950 group-hover:text-emerald-800">{name}</h3>
                  <p className="col-start-2 mt-1 text-sm leading-relaxed text-slate-600">{detail}</p>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </SiteShell>
  );
}
