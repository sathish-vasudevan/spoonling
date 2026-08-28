export type RecipeRequest = {
  meal: string;
  sides: string[];
  servings: number;
  cuisine?: string;
  spicePreference?: string;
  childFriendly: boolean;
  seniorFriendly: boolean;
};

export type GeneratedRecipe = {
  title: string;
  description?: string;
  servings: number;
  prepTime: string;
  cookTime: string;
  ingredients: Array<{
    item: string;
    quantity: string;
    preparation?: string;
  }>;
  steps: Array<{
    step: number;
    instruction: string;
  }>;
  tips?: string[];
  servingSuggestion?: string;
};

export type RecipeApiResponse =
  | { success: true; recipe: GeneratedRecipe }
  | { success: false; error: string };
