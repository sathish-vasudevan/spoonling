export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type InteractionType = "ACCEPTED" | "REJECTED" | "SIDE_CHANGED";
export type RecommendationInput = {
  sessionToken?: string;
  locationId: string;
  cuisineIds: string[];
  diets: Array<"VEG" | "NON_VEG" | "EGG" | "VEGAN">;
  mealSlot: "BREAKFAST" | "LUNCH" | "DINNER" | "EVENING_SNACK";
  kids: boolean;
  seniors: boolean;
  excludedMealIds?: string[];
  selectionMode?: "single" | "expanded";
};

export type InteractionInput = {
  type: InteractionType;
  mealId: string;
  recommendationId: string;
  locationId: string;
  sides: string[];
};

const interactionTypes = new Set<InteractionType>(["ACCEPTED", "REJECTED", "SIDE_CHANGED"]);
const diets = new Set(["VEG", "NON_VEG", "EGG", "VEGAN"]);
const mealSlots = new Set(["BREAKFAST", "LUNCH", "DINNER", "EVENING_SNACK"]);

export function parseRecommendationInput(value: unknown): RecommendationInput | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Partial<RecommendationInput>;
  if ((input.sessionToken !== undefined &&
        (typeof input.sessionToken !== "string" || !UUID_PATTERN.test(input.sessionToken))) ||
      typeof input.locationId !== "string" || !UUID_PATTERN.test(input.locationId) ||
      !Array.isArray(input.cuisineIds) || input.cuisineIds.length > 50 ||
      !input.cuisineIds.every((id) => typeof id === "string" && UUID_PATTERN.test(id)) ||
      !Array.isArray(input.diets) || input.diets.length === 0 || input.diets.length > 4 ||
      !input.diets.every((diet) => diets.has(diet)) ||
      typeof input.mealSlot !== "string" || !mealSlots.has(input.mealSlot) ||
      typeof input.kids !== "boolean" || typeof input.seniors !== "boolean" ||
      (input.excludedMealIds !== undefined &&
        (!Array.isArray(input.excludedMealIds) || input.excludedMealIds.length > 100 ||
          !input.excludedMealIds.every((id) => typeof id === "string" && UUID_PATTERN.test(id)))) ||
      (input.selectionMode !== undefined && input.selectionMode !== "single" && input.selectionMode !== "expanded")) {
    return null;
  }
  return input as RecommendationInput;
}

export function parseInteractionInput(value: unknown): InteractionInput | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Partial<InteractionInput>;
  if (!interactionTypes.has(input.type as InteractionType) ||
      typeof input.mealId !== "string" || !UUID_PATTERN.test(input.mealId) ||
      typeof input.recommendationId !== "string" || !UUID_PATTERN.test(input.recommendationId) ||
      typeof input.locationId !== "string" || !UUID_PATTERN.test(input.locationId) ||
      !Array.isArray(input.sides) || input.sides.length > 10 ||
      !input.sides.every((side) => typeof side === "string" && side.length > 0 && side.length <= 150)) {
    return null;
  }
  return { ...input, type: input.type as InteractionType } as InteractionInput;
}

export async function readJson(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
