import { NextResponse } from "next/server";
import { readJson } from "@/src/core/api/request-validation";
import { parseRecipeRequest } from "@/src/core/recipe/validation";
import { generateRecipe } from "@/src/services/recipe.service";
import type { RecipeApiResponse } from "@/src/core/recipe/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const input = parseRecipeRequest(await readJson(request));
  if (!input) {
    return NextResponse.json<RecipeApiResponse>(
      { success: false, error: "Invalid recipe request." },
      { status: 400 },
    );
  }
  try {
    const recipe = await generateRecipe(input);
    return NextResponse.json<RecipeApiResponse>({ success: true, recipe });
  } catch (error) {
    console.error("Recipe generation failed", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json<RecipeApiResponse>(
      { success: false, error: "Unable to generate recipe right now." },
      { status: 503 },
    );
  }
}
