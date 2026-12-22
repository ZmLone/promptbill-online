export const referenceRequest = { inputTokensPerCall: 3500, outputTokensPerCall: 500 };

export function workloadValue(score: number | null, input: number | null, output: number | null) {
  if (
    score == null ||
    input == null ||
    output == null ||
    !Number.isFinite(score) ||
    !Number.isFinite(input) ||
    !Number.isFinite(output) ||
    score < 0 ||
    input < 0 ||
    output < 0
  ) {
    return null;
  }
  const cost = (referenceRequest.inputTokensPerCall * input + referenceRequest.outputTokensPerCall * output) / 1000;
  return cost > 0 && Number.isFinite(cost) ? score / cost : null;
}

export function rankMetric(a: number | null, b: number | null, direction: number) {
  if (a == null || b == null) return Number(a == null) - Number(b == null);
  return (a - b) * direction;
}

export function taskScore(model: { score: number | null; co: number | null; re: number | null }, task: string) {
  if (task === 'Coding') return model.co;
  if (task === 'Reasoning') return model.re;
  return model.score;
}

// Only compare like-for-like observations. A missing metric is not a zero.
export function higherPair<T>(a: number | null, b: number | null, left: T, right: T) {
  if (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || a === b) return null;
  return a > b ? left : right;
}
