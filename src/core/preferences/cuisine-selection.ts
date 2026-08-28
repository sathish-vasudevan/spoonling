export function availableSavedCuisineIds(
  savedIds: readonly string[],
  availableIds: readonly string[],
): string[] {
  const available = new Set(availableIds);
  return savedIds.filter((id) => available.has(id));
}
