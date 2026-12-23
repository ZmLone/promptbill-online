
export function finderComparisonHref(slugs: string[], req: {
  endpointMode: string; monthlyCalls: number; inputTokensPerCall: number;
  outputTokensPerCall: number; cacheHitPercent: number; batchPercent: number;
}) {
  const params = new URLSearchParams({
    models: slugs.join(','), mode: req.endpointMode,
    workloadInput: String(req.monthlyCalls * req.inputTokensPerCall),
    workloadOutput: String(req.monthlyCalls * req.outputTokensPerCall),
    cache: String(req.cacheHitPercent), batch: String(req.batchPercent),
  });
  return '/compare?' + params.toString();
}
