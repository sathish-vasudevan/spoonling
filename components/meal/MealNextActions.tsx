"use client";

import { useEffect, useRef, useState } from "react";
import type { GeneratedRecipe, RecipeApiResponse } from "@/src/core/recipe/types";

type MealNextActionsProps = {
  mealName: string;
  cuisine: string;
  sides: string[];
  preferences: string[];
  childFriendly: boolean;
  seniorFriendly: boolean;
  onClose: () => void;
};

export function MealNextActions({
  mealName,
  cuisine,
  sides,
  preferences,
  childFriendly,
  seniorFriendly,
  onClose,
}: MealNextActionsProps) {
  const [view, setView] = useState<"actions" | "recipe">("actions");
  const [recipe, setRecipe] = useState<GeneratedRecipe | null>(null);
  const [recipeError, setRecipeError] = useState("");
  const [recipeLoading, setRecipeLoading] = useState(false);
  const recipeRequestInFlight = useRef(false);
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab" || !dialogRef.current) return;
      const controls = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (!controls.length) return;
      const first = controls[0];
      const last = controls.at(-1)!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [onClose]);

  const searchQuery = [cuisine, mealName, sides[0], "recipe"]
    .filter(Boolean)
    .join(" ");
  const videoUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;

  async function requestRecipe() {
    if (recipeRequestInFlight.current) return;
    recipeRequestInFlight.current = true;
    setView("recipe");
    setRecipeLoading(true);
    setRecipeError("");
    try {
      const response = await fetch("/api/recipe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meal: mealName,
          sides,
          servings: 3,
          cuisine,
          childFriendly,
          seniorFriendly,
        }),
      });
      const result = await response.json() as RecipeApiResponse;
      if (!response.ok || !result.success) throw new Error("recipe request failed");
      setRecipe(result.recipe);
    } catch {
      setRecipeError("Couldn&apos;t generate the recipe right now.");
    } finally {
      recipeRequestInFlight.current = false;
      setRecipeLoading(false);
    }
  }

  return (
    <div
      className="meal-actions-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="meal-actions-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="meal-actions-title"
        ref={dialogRef}
        tabIndex={-1}
      >
        <button className="meal-actions-close" type="button" onClick={onClose} aria-label="Close">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></svg>
        </button>

        {view === "actions" ? (
          <>
            <p className="eyebrow">Meal selected</p>
            <h2 id="meal-actions-title">What&apos;s next?</h2>
            <p className="meal-actions-meal">{mealName}</p>
            {sides.length > 0 && <p className="meal-actions-sides">With {sides.join(" + ")}</p>}

            <div className="meal-actions-list">
              <button className="meal-action-option primary" type="button" onClick={() => void requestRecipe()} disabled={recipeLoading}>
                <span className="meal-action-icon" aria-hidden="true">
                  <img src="/assets/gemini-logo.png" alt="" />
                </span>
                <span><strong>How to cook this - Recipe</strong><small>Build it around your selected meal</small></span>
                <span aria-hidden="true">&#8594;</span>
              </button>
              <a className="meal-action-option" href={videoUrl} target="_blank" rel="noopener noreferrer">
                <span className="meal-action-icon" aria-hidden="true">
                  <img src="/assets/youtube-logo.png" alt="" />
                </span>
                <span><strong>Find a video</strong><small>Search YouTube for this meal</small></span>
                <span aria-hidden="true">&#8599;</span>
              </a>
              <button className="meal-action-option unavailable" type="button" disabled>
                <span className="meal-action-icon" aria-hidden="true">
                  <img src="/assets/google-maps-logo.png" alt="" />
                </span>
                <span><strong>Find in nearby restaurant</strong><small>Coming soon</small></span>
              </button>
              <button className="meal-action-option unavailable" type="button" disabled>
                <span className="meal-action-icon delivery-icon" aria-hidden="true">
                  <img src="/assets/zomato-delivery.png" alt="" />
                </span>
                <span><strong>Deliver to home</strong><small>Coming soon</small></span>
              </button>
            </div>
          </>
        ) : (
          <>
            <button className="meal-recipe-back" type="button" onClick={() => setView("actions")}>
              <span aria-hidden="true">&#8592;</span> Back
            </button>
            <p className="eyebrow">Quick recipe</p>
            {recipeLoading ? (
              <div className="recipe-loading" role="status" aria-live="polite">
                <img src="/assets/gemini-logo.png" alt="" />
                <strong>Preparing your recipe...</strong>
                <span className="recipe-loading-bar"><i /></span>
              </div>
            ) : recipeError ? (
              <div className="recipe-error" role="alert">
                <h2 id="meal-actions-title">Recipe unavailable</h2>
                <p>Couldn&apos;t generate the recipe right now.</p>
                <button type="button" onClick={() => void requestRecipe()}>Retry</button>
              </div>
            ) : recipe ? (
              <article className="generated-recipe">
                <h2 id="meal-actions-title">{recipe.title}</h2>
                {recipe.description && <p className="recipe-description">{recipe.description}</p>}
                <div className="recipe-facts" aria-label="Recipe timing and servings">
                  <span><small>Prep</small><strong>{recipe.prepTime}</strong></span>
                  <span><small>Cook</small><strong>{recipe.cookTime}</strong></span>
                  <span><small>Serves</small><strong>{recipe.servings}</strong></span>
                </div>
                <section>
                  <h3>Ingredients</h3>
                  <ul className="recipe-ingredients">
                    {recipe.ingredients.map((ingredient, index) => (
                      <li key={`${ingredient.item}-${index}`}>
                        <span>{ingredient.item}{ingredient.preparation ? `, ${ingredient.preparation}` : ""}</span>
                        <strong>{ingredient.quantity}</strong>
                      </li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h3>Method</h3>
                  <ol className="recipe-steps">
                    {recipe.steps.map((step) => <li key={step.step}>{step.instruction}</li>)}
                  </ol>
                </section>
                {recipe.tips && recipe.tips.length > 0 && (
                  <section className="recipe-note"><h3>Tips</h3><ul>{recipe.tips.map((tip) => <li key={tip}>{tip}</li>)}</ul></section>
                )}
                {recipe.servingSuggestion && <p className="recipe-serving"><strong>Serve:</strong> {recipe.servingSuggestion}</p>}
              </article>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
