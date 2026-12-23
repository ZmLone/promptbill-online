import { evaluateModelForCompareWorkload, formatCurrency, type MountPrototype } from './shared/client';

// Diagnostic harness only: deliberately no homepage, design system or theme.
export const mount: MountPrototype = (root, { snapshot }) => {
  const heading = document.createElement('h1');
  heading.textContent = 'Competitive prototype foundation';
  const explanation = document.createElement('p');
  explanation.textContent = 'Development diagnostics. Prototypes A, B and C have not been implemented.';
  const summary = document.createElement('p');
  summary.textContent = `${snapshot.models.length} catalog models; ${snapshot.timeline.length} timeline events. Data SHA-256: ${snapshot.metadata.dataSha256}`;
  const model = snapshot.comparisonModels.find(m => m.slug === 'gpt-4o');
  const quote = document.createElement('p');
  if (model) {
    const result = evaluateModelForCompareWorkload(model, {
      monthlyInputTokens: 750_000, monthlyOutputTokens: 250_000,
      cacheHitPercent: 0, batchPercent: 0,
    }, 'first-party');
    const cost = result.activeEndpoint.monthlyCost;
    quote.textContent = `Canonical pricing smoke check: ${model.name}, 750,000 input + 250,000 output monthly tokens, first-party, no cache/batch: ${cost === null ? 'Unknown' : formatCurrency(cost)} USD.`;
  }
  root.replaceChildren(heading, explanation, summary, quote);
};
