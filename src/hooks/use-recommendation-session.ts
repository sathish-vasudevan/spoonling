"use client";

import { useRef } from "react";
import { supabase } from "@/src/lib/supabase/client";

export type RecommendationViewMode = "single" | "expanded";
export type FeedbackAction = {
  type: "ACCEPTED" | "REJECTED" | "SIDE_CHANGED";
  mealId: string;
  recommendationId: string;
  sides: string[];
};

type RecommendationFilters = {
  sessionToken: string;
  locationId?: string;
  cuisineIds: string[];
  diets: string[];
  mealSlot: string;
  kids: boolean;
  seniors: boolean;
};

export function useRecommendationSession(filters: RecommendationFilters) {
  const pendingInteractions = useRef(new Set<string>());

  async function recommendations<T>(options?: {
    excludedMealIds?: string[];
    selectionMode?: RecommendationViewMode;
  }): Promise<T[]> {
    if (!filters.sessionToken) return [];
    const { data: authData } = await supabase.auth.getSession();
    const response = await fetch("/api/recommendations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authData.session ? { Authorization: `Bearer ${authData.session.access_token}` } : {}),
      },
      body: JSON.stringify({
        sessionToken: filters.sessionToken,
        locationId: filters.locationId,
        cuisineIds: filters.cuisineIds,
        diets: filters.diets,
        mealSlot: filters.mealSlot,
        kids: filters.kids,
        seniors: filters.seniors,
        excludedMealIds: options?.excludedMealIds ?? [],
        selectionMode: options?.selectionMode ?? "single",
      }),
    });
    if (!response.ok) throw new Error("Recommendation request failed");
    const payload = await response.json() as { meals: T[] };
    return payload.meals;
  }

  async function record(action: FeedbackAction) {
    const key = `${action.type}:${action.recommendationId}`;
    if (pendingInteractions.current.has(key)) return;
    pendingInteractions.current.add(key);
    try {
      const { data: authData } = await supabase.auth.getSession();
      const response = await fetch("/api/interactions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authData.session ? { Authorization: `Bearer ${authData.session.access_token}` } : {}),
        },
        body: JSON.stringify({ ...action, locationId: filters.locationId }),
      });
      if (!response.ok) throw new Error("Interaction request failed");
    } finally {
      pendingInteractions.current.delete(key);
    }
  }

  return { recommendations, record };
}
