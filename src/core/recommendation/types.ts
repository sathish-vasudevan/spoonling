export type DiversityCandidate = {
  id: string;
  base_component: string;
  base_item_group: string;
};

export type RecommendationAction = {
  type: "ACCEPTED" | "REJECTED" | "REFRESHED" | "SIDE_CHANGED";
  mealId: string;
};

export type RecommendationSelectionContext = {
  excludedMealIds: ReadonlySet<string>;
  temporaryExcludedBaseGroups: ReadonlySet<string>;
};

export type RecommendationSelectionMode = "single" | "expanded";

export type DiversityDiagnostic = {
  mealId: string;
  baseItemGroup: string;
  reason: "exactMealExcluded" | "suppressedBecauseRecentGroup" | "duplicateMeal" | "diversityLimit";
  diversityLimit?: number;
  relaxedByFallback?: boolean;
};

export type DiverseSelection<T> = {
  meals: T[];
  diagnostics: DiversityDiagnostic[];
  temporaryGroupSuppressionRelaxed: boolean;
  diversityLimitRelaxed: boolean;
};
