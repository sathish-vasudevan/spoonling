"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/src/lib/supabase/client";
import { availableSavedCuisineIds } from "@/src/core/preferences/cuisine-selection";

type AvailableCuisine = { id: string };

export function useCuisinePreferences(
  availableCuisines: AvailableCuisine[],
  cuisinesLoading: boolean,
) {
  const [selectedCuisineIds, setSelectedCuisineIds] = useState<string[]>([]);
  const [preferredCuisineIds, setPreferredCuisineIds] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [saveError, setSaveError] = useState("");
  const appliedSavedCuisines = useRef(false);
  const preferencesUserId = useRef<string | null | undefined>(undefined);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;

    async function load(accessToken: string, userId: string) {
      if (preferencesUserId.current === userId) return;
      preferencesUserId.current = userId;
      appliedSavedCuisines.current = false;
      setLoading(true);
      try {
        const response = await fetch("/api/preferences/cuisines", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!response.ok) throw new Error("preference request failed");
        const payload = await response.json() as { cuisineIds: string[] };
        if (active && preferencesUserId.current === userId) setPreferredCuisineIds(payload.cuisineIds);
      } catch {
        if (active && preferencesUserId.current === userId) {
          preferencesUserId.current = undefined;
          setPreferredCuisineIds([]);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    function applySession(session: Awaited<ReturnType<typeof supabase.auth.getSession>>["data"]["session"]) {
      if (session) {
        void load(session.access_token, session.user.id);
      } else {
        preferencesUserId.current = null;
        appliedSavedCuisines.current = false;
        setPreferredCuisineIds([]);
        setLoading(false);
      }
    }

    void supabase.auth.getSession().then(({ data }) => applySession(data.session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => applySession(session));
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (appliedSavedCuisines.current || preferredCuisineIds === null ||
        cuisinesLoading || availableCuisines.length === 0) return;
    setSelectedCuisineIds(availableSavedCuisineIds(
      preferredCuisineIds,
      availableCuisines.map((cuisine) => cuisine.id),
    ));
    appliedSavedCuisines.current = true;
  }, [preferredCuisineIds, availableCuisines, cuisinesLoading]);

  function save(cuisineIds: string[]) {
    setSaveError("");
    saveQueue.current = saveQueue.current
      .catch(() => undefined)
      .then(async () => {
        const { data } = await supabase.auth.getSession();
        if (!data.session) return;
        const response = await fetch("/api/preferences/cuisines", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${data.session.access_token}`,
          },
          body: JSON.stringify({ cuisineIds }),
        });
        if (!response.ok) throw new Error("cuisine preference save failed");
      })
      .catch(() => setSaveError("Your cuisine selection was not saved."));
  }

  function toggle(cuisineId: string) {
    setSelectedCuisineIds((current) => {
      const next = current.includes(cuisineId)
        ? current.filter((id) => id !== cuisineId)
        : [...current, cuisineId];
      save(next);
      return next;
    });
  }

  const availableIds = availableCuisines.map((cuisine) => cuisine.id);
  const allSelected = availableIds.length > 0 && availableIds.every((id) => selectedCuisineIds.includes(id));
  const someSelected = availableIds.some((id) => selectedCuisineIds.includes(id));

  function toggleAll() {
    const next = allSelected ? [] : availableIds;
    setSelectedCuisineIds(next);
    save(next);
  }

  return {
    selectedCuisineIds,
    setSelectedCuisineIds,
    loading,
    saveError,
    toggle,
    toggleAll,
    allSelected,
    selectionIsMixed: someSelected && !allSelected,
    retry: () => save(selectedCuisineIds),
  };
}
