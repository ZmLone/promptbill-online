# PromptBill Model Charts Suite (SEO/GEO + Social Shareable)

## Included Files
- `src/lib/chartExport.ts` — High-DPI (`2x` Retina `1200x675`) social card PNG generator (`promptbill.online` branded header, metric pill, and timestamp) + X/Twitter share intent helper.
- `src/components/models/ModelChartsSuite.tsx` — Four drop-in interactive & crawlable modules for `/models/[slug]`:
  1. **Collision-Free Pareto Efficiency Frontier**: Repulsion-placed SVG labels with leader lines so closely priced peers (`GPT-6.2 Astra Pro`, `GPT-6.2 Astra`, `Claude Fable 5.2`) never overlap, plus a top-left Value Sweet Spot callout and live hover inspector.
  2. **Live Token Stream Speed & Cost Race**: Side-by-side animated simulation comparing TTFT wait, live token streaming, and running dollar cost for a 240-token code payload with Replay and Share on X actions.
  3. **30-Day Spend Across Real Input:Output Token Ratios**: Plots RAG (`20:1`), Standard API (`4:1`), Balanced Agent (`1:1`), and Code/Reasoning (`1:3`) monthly spend alongside a semantic HTML comparison table for SEO & GEO parsers.
  4. **End-to-End 500-Token Latency Breakdown**: Stacked bar chart separating TTFT wait from streaming generation time.

## Integration Example (`src/app/models/[slug]/page.tsx`)
```tsx
import { ModelChartsSuite } from '@/components/models/ModelChartsSuite';

<section id="frontier-chart" className="scroll-mt-24">
  <ModelChartsSuite
    currentModel={{
      slug: model.slug,
      name: model.name,
      provider: model.provider,
      score: model.benchmarkScore,
      inputPer1M: model.inputPricePer1M,
      outputPer1M: model.outputPricePer1M,
      ttftMs: model.ttftMs,
      throughputTokSec: model.throughputTokSec,
    }}
    peers={peerModels.map((p) => ({
      slug: p.slug,
      name: p.name,
      provider: p.provider,
      score: p.benchmarkScore,
      inputPer1M: p.inputPricePer1M,
      outputPer1M: p.outputPricePer1M,
      ttftMs: p.ttftMs,
      throughputTokSec: p.throughputTokSec,
    }))}
    canonicalUrl={`https://promptbill.online/models/${model.slug}`}
  />
</section>
```
