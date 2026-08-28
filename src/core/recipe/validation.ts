import type { GeneratedRecipe, RecipeRequest } from "./types.ts";

function cleanText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  return text && text.length <= maxLength ? text : undefined;
}

export function parseRecipeRequest(value: unknown): RecipeRequest | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  const meal = cleanText(input.meal, 150);
  if (!meal) return null;
  const rawSides = input.sides ?? [];
  if (!Array.isArray(rawSides) || rawSides.length > 8) return null;
  const sides = rawSides.map((side) => cleanText(side, 150));
  if (sides.some((side) => !side)) return null;
  const servings = input.servings ?? 3;
  if (!Number.isInteger(servings) || Number(servings) < 1 || Number(servings) > 20) return null;
  const cuisine = input.cuisine === undefined ? undefined : cleanText(input.cuisine, 100);
  const spicePreference = input.spicePreference === undefined
    ? undefined
    : cleanText(input.spicePreference, 50);
  if ((input.cuisine !== undefined && !cuisine) ||
      (input.spicePreference !== undefined && !spicePreference) ||
      (input.childFriendly !== undefined && typeof input.childFriendly !== "boolean") ||
      (input.seniorFriendly !== undefined && typeof input.seniorFriendly !== "boolean")) return null;
  return {
    meal,
    sides: sides as string[],
    servings: Number(servings),
    cuisine,
    spicePreference,
    childFriendly: input.childFriendly === true,
    seniorFriendly: input.seniorFriendly === true,
  };
}

export function parseGeneratedRecipe(value: unknown): GeneratedRecipe | null {
  if (!value || typeof value !== "object") return null;
  const input = value as Record<string, unknown>;
  const title = cleanText(input.title, 180);
  const prepTime = cleanText(input.prepTime, 50);
  const cookTime = cleanText(input.cookTime, 50);
  const servings = input.servings;
  if (!title || !prepTime || !cookTime || !Number.isInteger(servings) || Number(servings) < 1 || Number(servings) > 20) return null;
  if (!Array.isArray(input.ingredients) || input.ingredients.length < 1 || input.ingredients.length > 60) return null;
  const ingredients = input.ingredients.map((entry) => {
    if (!entry || typeof entry !== "object") return null;
    const item = cleanText((entry as Record<string, unknown>).item, 150);
    const quantity = cleanText((entry as Record<string, unknown>).quantity, 100);
    const preparation = (entry as Record<string, unknown>).preparation;
    if (!item || !quantity) return null;
    const cleanPreparation = preparation === undefined ? undefined : cleanText(preparation, 180);
    return preparation !== undefined && !cleanPreparation ? null : { item, quantity, preparation: cleanPreparation };
  });
  if (ingredients.some((entry) => !entry)) return null;
  if (!Array.isArray(input.steps) || input.steps.length < 1 || input.steps.length > 30) return null;
  const steps = input.steps.map((entry, index) => {
    if (!entry || typeof entry !== "object") return null;
    const instruction = cleanText((entry as Record<string, unknown>).instruction, 700);
    const step = (entry as Record<string, unknown>).step;
    return instruction && Number.isInteger(step) && Number(step) === index + 1 ? { step: Number(step), instruction } : null;
  });
  if (steps.some((entry) => !entry)) return null;
  const description = input.description === undefined ? undefined : cleanText(input.description, 400);
  const servingSuggestion = input.servingSuggestion === undefined ? undefined : cleanText(input.servingSuggestion, 300);
  if ((input.description !== undefined && !description) || (input.servingSuggestion !== undefined && !servingSuggestion)) return null;
  let tips: string[] | undefined;
  if (input.tips !== undefined) {
    if (!Array.isArray(input.tips) || input.tips.length > 8) return null;
    const cleanTips = input.tips.map((tip) => cleanText(tip, 250));
    if (cleanTips.some((tip) => !tip)) return null;
    tips = cleanTips as string[];
  }
  return {
    title, description, servings: Number(servings), prepTime, cookTime,
    ingredients: ingredients as GeneratedRecipe["ingredients"],
    steps: steps as GeneratedRecipe["steps"], tips, servingSuggestion,
  };
}
