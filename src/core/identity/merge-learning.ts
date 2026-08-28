export type BetaEvidence = {
  alpha: number;
  beta: number;
  positiveCount: number;
  negativeCount: number;
  shownCount: number;
};

/** Combines independent Beta evidence while counting the Beta(1,1) prior once. */
export function mergeBetaEvidence(canonical: BetaEvidence, anonymous: BetaEvidence): BetaEvidence {
  return {
    alpha: canonical.alpha + anonymous.alpha - 1,
    beta: canonical.beta + anonymous.beta - 1,
    positiveCount: canonical.positiveCount + anonymous.positiveCount,
    negativeCount: canonical.negativeCount + anonymous.negativeCount,
    shownCount: canonical.shownCount + anonymous.shownCount,
  };
}

export function mergePreferenceScore(
  canonicalScore: number,
  canonicalEvidence: number,
  anonymousScore: number,
  anonymousEvidence: number,
): number {
  const total = canonicalEvidence + anonymousEvidence;
  return total
    ? (canonicalScore * canonicalEvidence + anonymousScore * anonymousEvidence) / total
    : 0.5;
}
