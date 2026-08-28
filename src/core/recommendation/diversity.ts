import { DIVERSITY_CONFIG } from "./config/diversity.config.ts";
import type {
  DiverseSelection,
  DiversityCandidate,
  DiversityDiagnostic,
  RecommendationSelectionContext,
} from "./types.ts";

type TemporaryExclusionResult<T> = {
  candidates: T[];
  diagnostics: DiversityDiagnostic[];
  relaxed: boolean;
};

/**
 * Applies one-cycle UX suppression. If every remaining candidate belongs to a
 * suppressed group, the group rule is explicitly relaxed while exact meal
 * exclusions remain in force.
 */
export function applyTemporaryGroupExclusions<T extends DiversityCandidate>(
  candidates: readonly T[],
  context: RecommendationSelectionContext,
): TemporaryExclusionResult<T> {
  const diagnostics: DiversityDiagnostic[] = [];
  const exactEligible = candidates.filter((candidate) => {
    if (!context.excludedMealIds.has(candidate.id)) return true;
    diagnostics.push({
      mealId: candidate.id,
      baseItemGroup: candidate.base_item_group,
      reason: "exactMealExcluded",
    });
    return false;
  });

  if (context.temporaryExcludedBaseGroups.size === 0) {
    return { candidates: exactEligible, diagnostics, relaxed: false };
  }

  const preferred: T[] = [];
  const suppressed: T[] = [];
  for (const candidate of exactEligible) {
    if (context.temporaryExcludedBaseGroups.has(candidate.base_item_group)) {
      suppressed.push(candidate);
      diagnostics.push({
        mealId: candidate.id,
        baseItemGroup: candidate.base_item_group,
        reason: "suppressedBecauseRecentGroup",
      });
    } else {
      preferred.push(candidate);
    }
  }

  if (preferred.length === 0) {
    return {
      candidates: suppressed,
      diagnostics: diagnostics.map((diagnostic) =>
        diagnostic.reason === "suppressedBecauseRecentGroup"
          ? { ...diagnostic, relaxedByFallback: true }
          : diagnostic,
      ),
      relaxed: suppressed.length > 0,
    };
  }

  // Different groups lead the immediate replacement. Suppressed candidates
  // remain at the end as an explicit batch-fill fallback.
  return {
    candidates: [...preferred, ...suppressed],
    diagnostics,
    relaxed: false,
  };
}

export function diversifyMeals<T extends DiversityCandidate>(
  candidates: readonly T[],
  desiredCount: number,
  maxPerBaseItemGroup: number = DIVERSITY_CONFIG.maxPerBaseItemGroup,
): Omit<DiverseSelection<T>, "temporaryGroupSuppressionRelaxed"> {
  const selected: T[] = [];
  const deferredByLimit: T[] = [];
  const diagnostics: DiversityDiagnostic[] = [];
  const groupCounts = new Map<string, number>();
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  for (const candidate of candidates) {
    if (selected.length >= desiredCount) break;
    const normalizedName = candidate.base_component.trim().toLocaleLowerCase();
    if (seenIds.has(candidate.id) || seenNames.has(normalizedName)) {
      diagnostics.push({
        mealId: candidate.id,
        baseItemGroup: candidate.base_item_group,
        reason: "duplicateMeal",
      });
      continue;
    }
    seenIds.add(candidate.id);
    seenNames.add(normalizedName);

    const groupCount = groupCounts.get(candidate.base_item_group) ?? 0;
    if (groupCount >= maxPerBaseItemGroup) {
      deferredByLimit.push(candidate);
      diagnostics.push({
        mealId: candidate.id,
        baseItemGroup: candidate.base_item_group,
        reason: "diversityLimit",
        diversityLimit: maxPerBaseItemGroup,
      });
      continue;
    }
    selected.push(candidate);
    groupCounts.set(candidate.base_item_group, groupCount + 1);
  }

  // The cap is a diversity preference, not a reason to return an undersized
  // result when the catalogue contains no adequate category alternatives.
  const diversityLimitRelaxed = selected.length < desiredCount && deferredByLimit.length > 0;
  const relaxedMealIds = new Set<string>();
  if (diversityLimitRelaxed) {
    for (const candidate of deferredByLimit) {
      if (selected.length >= desiredCount) break;
      selected.push(candidate);
      relaxedMealIds.add(candidate.id);
    }
  }

  return {
    meals: selected,
    diagnostics: diagnostics.map((diagnostic) =>
      relaxedMealIds.has(diagnostic.mealId)
        ? { ...diagnostic, relaxedByFallback: true }
        : diagnostic,
    ),
    diversityLimitRelaxed,
  };
}

export function selectDiverseMeals<T extends DiversityCandidate>(
  rankedCandidates: readonly T[],
  context: RecommendationSelectionContext,
  desiredCount: number,
  maxPerBaseItemGroup?: number,
): DiverseSelection<T> {
  const suppression = applyTemporaryGroupExclusions(rankedCandidates, context);
  const diverse = diversifyMeals(suppression.candidates, desiredCount, maxPerBaseItemGroup);
  const selectedMealIds = new Set(diverse.meals.map((meal) => meal.id));
  const suppressionRelaxed =
    suppression.relaxed ||
    diverse.meals.some((meal) => context.temporaryExcludedBaseGroups.has(meal.base_item_group));
  return {
    ...diverse,
    diagnostics: [
      ...suppression.diagnostics.map((diagnostic) =>
        diagnostic.reason === "suppressedBecauseRecentGroup" && selectedMealIds.has(diagnostic.mealId)
          ? { ...diagnostic, relaxedByFallback: true }
          : diagnostic,
      ),
      ...diverse.diagnostics,
    ],
    temporaryGroupSuppressionRelaxed: suppressionRelaxed,
  };
}
