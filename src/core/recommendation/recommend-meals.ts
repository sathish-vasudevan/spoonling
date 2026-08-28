import { selectDiverseMeals } from "./diversity.ts";
import type {
  DiverseSelection,
  DiversityCandidate,
  RecommendationAction,
  RecommendationSelectionContext,
  RecommendationSelectionMode,
} from "./types.ts";

export function buildSelectionContext<T extends DiversityCandidate>(
  candidates: readonly T[],
  action?: RecommendationAction,
  excludedMealIds: ReadonlySet<string> = new Set(),
): RecommendationSelectionContext {
  if (!action || action.type === "SIDE_CHANGED") {
    return { excludedMealIds, temporaryExcludedBaseGroups: new Set() };
  }

  const actedOnMeal = candidates.find((candidate) => candidate.id === action.mealId);
  const temporarilySuppressGroup = action.type === "REFRESHED" || action.type === "REJECTED";
  return {
    excludedMealIds: new Set([...excludedMealIds, action.mealId]),
    temporaryExcludedBaseGroups: new Set(
      temporarilySuppressGroup && actedOnMeal ? [actedOnMeal.base_item_group] : [],
    ),
  };
}

/** Selection stage used after ranking and before side composition/persistence. */
export function selectRecommendationBatch<T extends DiversityCandidate>(
  rankedCandidates: readonly T[],
  desiredCount: number,
  action?: RecommendationAction,
  excludedMealIds: ReadonlySet<string> = new Set(),
  mode: RecommendationSelectionMode = "single",
): DiverseSelection<T> {
  return selectDiverseMeals(
    rankedCandidates,
    buildSelectionContext(rankedCandidates, action, excludedMealIds),
    desiredCount,
    mode === "expanded" ? 1 : undefined,
  );
}
