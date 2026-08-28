export type MealArm = {
  id: string;
  base_component: string;
  side_components: string[];
  base_item_group: string;
  base_carb_type: string;
  cooking_methods: string[];
  cuisine_tag: string;
  diet_preference: string;
  primary_mood: "Clean" | "Comfort" | "Indulge";
  meal_slots: string[];
  child_friendly: boolean;
  senior_friendly: boolean;
  popularity_score: number | string;
};

export type LearningState = {
  meal_id: string;
  alpha: number | string;
  beta: number | string;
  last_shown_at: string | null;
};

export type RankContext = {
  trends: string[];
  rejectedBases: Set<string>;
  rejectedMoods: Set<string>;
  oilAverse: boolean;
  acceptedMealIds: Set<string>;
  now?: Date;
  random?: () => number;
};

export type RankedMeal = MealArm & {
  score: number;
  score_breakdown: {
    prior: number;
    trend: number;
    sampled_preference: number;
    fatigue: number;
    base: number;
    mood: number;
    cooking_method: number;
  };
};

function gammaSample(shape: number, random: () => number): number {
  if (shape < 1) {
    return gammaSample(shape + 1, random) * Math.pow(random(), 1 / shape);
  }

  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);

  for (;;) {
    let x: number;
    let v: number;

    do {
      const u1 = Math.max(Number.EPSILON, random());
      const u2 = random();
      x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      v = 1 + c * x;
    } while (v <= 0);

    v = v ** 3;
    const u = random();
    if (
      u < 1 - 0.0331 * x ** 4 ||
      Math.log(u) < 0.5 * x ** 2 + d * (1 - v + Math.log(v))
    ) {
      return d * v;
    }
  }
}

function betaSample(alpha: number, beta: number, random: () => number): number {
  const x = gammaSample(alpha, random);
  const y = gammaSample(beta, random);
  return x / (x + y);
}

export function fatiguePenalty(
  lastShownAt: string | null | undefined,
  now = new Date(),
): number {
  if (!lastShownAt) return 1;

  const ageHours =
    (now.getTime() - new Date(lastShownAt).getTime()) / (60 * 60 * 1000);
  if (ageHours >= 48 || ageHours < 0) return 1;

  return Math.max(0.05, ageHours / 48);
}

function matchesTrend(meal: MealArm, trends: string[]): boolean {
  const cuisine = meal.cuisine_tag.toLocaleLowerCase();
  const name = meal.base_component.toLocaleLowerCase();
  return trends.some((trend) => {
    const normalized = trend.toLocaleLowerCase();
    return normalized.includes(cuisine) || name.includes(normalized);
  });
}

export function rankMeals(
  meals: MealArm[],
  learningRows: LearningState[],
  context: RankContext,
): RankedMeal[] {
  const learning = new Map(learningRows.map((row) => [row.meal_id, row]));
  const now = context.now ?? new Date();
  const random = context.random ?? Math.random;

  return meals
    .filter((meal) => !context.acceptedMealIds.has(meal.id))
    .map((meal) => {
      const state = learning.get(meal.id);
      const prior = Number(meal.popularity_score) / 100;
      const trend = matchesTrend(meal, context.trends) ? 1.35 : 1;
      // Do not randomize a meal until we have actual learning for it. Sampling
      // Beta(1, 1) for every new meal would overwhelm the deterministic
      // inventory/applicability score on a user's first request.
      const sampledPreference = state
        ? betaSample(Number(state.alpha), Number(state.beta), random)
        : 1;
      const fatigue = fatiguePenalty(state?.last_shown_at, now);
      const base = context.rejectedBases.has(meal.base_item_group) ? 0.1 : 1;
      const mood = context.rejectedMoods.has(meal.primary_mood) ? 0.1 : 1;
      const cookingMethod =
        context.oilAverse &&
        (meal.base_carb_type === "Refined" ||
          meal.cooking_methods.includes("Deep-Fried"))
          ? 0.1
          : 1;

      return {
        ...meal,
        score:
          prior *
          trend *
          sampledPreference *
          fatigue *
          base *
          mood *
          cookingMethod,
        score_breakdown: {
          prior,
          trend,
          sampled_preference: sampledPreference,
          fatigue,
          base,
          mood,
          cooking_method: cookingMethod,
        },
      };
    })
    .sort((left, right) => right.score - left.score);
}

/** Keep the highest-ranked occurrence of a meal base across cuisine mappings. */
export function uniqueMealBases(meals: RankedMeal[]): RankedMeal[] {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();

  return meals.filter((meal) => {
    const normalizedName = meal.base_component.trim().toLocaleLowerCase();
    if (seenIds.has(meal.id) || seenNames.has(normalizedName)) return false;
    seenIds.add(meal.id);
    seenNames.add(normalizedName);
    return true;
  });
}
