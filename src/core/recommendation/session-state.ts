export type RecommendationQueue<T> = {
  meals: T[];
  history: T[];
};

export function rejectCurrentMeal<T>(state: RecommendationQueue<T>): RecommendationQueue<T> & { rejected?: T } {
  const [rejected, ...meals] = state.meals;
  return {
    meals,
    history: rejected ? [...state.history, rejected] : state.history,
    rejected,
  };
}

export function restorePreviousMeal<T extends { id: string }>(state: RecommendationQueue<T>): RecommendationQueue<T> {
  const previous = state.history.at(-1);
  if (!previous) return state;
  return {
    history: state.history.slice(0, -1),
    meals: [previous, ...state.meals.filter((meal) => meal.id !== previous.id)],
  };
}
