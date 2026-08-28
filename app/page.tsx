"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AuthControl } from "@/components/auth/AuthControl";
import { MealNextActions } from "@/components/meal/MealNextActions";
import { CuisineSkeletons, Skeleton } from "@/components/ui/Skeleton";
import { supabase } from "@/src/lib/supabase/client";
import { useCuisinePreferences } from "@/src/hooks/use-cuisine-preferences";
import {
  useRecommendationSession,
  type RecommendationViewMode,
} from "@/src/hooks/use-recommendation-session";
import {
  rejectCurrentMeal,
  restorePreviousMeal,
} from "@/src/core/recommendation/session-state";

type Screen = "setup" | "loading" | "results";
type Diet = "VEG" | "NON_VEG" | "EGG";
type MealSlot = "Breakfast" | "Lunch" | "Dinner" | "Snack";

type Location = {
  id: string;
  locationId: string;
  country: string;
  state: string;
  district: string;
  city: string;
  cuisines: Cuisine[];
};

type Cuisine = {
  id: string;
  name: string;
  relationship: "NATIVE" | "REGIONAL" | "POPULAR" | "AVAILABLE";
  featured: boolean;
};

type AvailableCuisine = Pick<Cuisine, "id" | "name"> & { mealCount: number };

type RankedMeal = {
  id: string;
  recommendation_id: string;
  base_component: string;
  side_components: string[];
  base_item_group: string;
  cuisine_tag: string;
  primary_mood: "Clean" | "Comfort" | "Indulge";
  score: number;
};

type RecommendationFlowState = {
  viewMode: RecommendationViewMode;
  consecutiveRejectCount: number;
  viewedRecommendationIds: string[];
  rejectedRecommendationIds: string[];
};

const initialRecommendationFlow: RecommendationFlowState = {
  viewMode: "single",
  consecutiveRejectCount: 0,
  viewedRecommendationIds: [],
  rejectedRecommendationIds: [],
};

const moodPresentation = {
  Clean: { accent: "#5f7747", icon: "🥗" },
  Comfort: { accent: "#dc5f35", icon: "🍛" },
  Indulge: { accent: "#d18b29", icon: "🥘" },
};

const loadingSteps = [
  "BOOTING LOCATION MODULE",
  "ACCESSING LOCAL CUISINE MAPS",
  "INITIALIZING PROBABILISTIC PRIORITIZER",
  "APPLYING SESSION BEHAVIOR ADAPTOR",
  "CALCULATING DISH WEIGHTS",
  "FINALIZING SMART SHUFFLE",
];

const mealSlots: MealSlot[] = ["Breakfast", "Lunch", "Dinner", "Snack"];
const dietOptions: Array<{ value: Diet; label: string }> = [
  { value: "VEG", label: "Veg" },
  { value: "NON_VEG", label: "Non-Veg" },
  { value: "EGG", label: "Egg" },
];

const taglines = [
  "Knows your taste.",
  "Think less. Eat better.",
  "Good food. Better mood.",
  "Helping you decide, one meal at a time.",
  "Your everyday food companion.",
  "One less decision today.",
  "Every meal shapes tomorrow.",
  "Food that fits you.",
  "Better choices. Better life.",
  "Learns what you love.",
  "Meals you'll look forward to.",
  "Remembers your favorites.",
  "Eat well. Feel well.",
  "Thoughtfully chosen.",
  "Every meal leaves an echo.",
  "Food shapes more than hunger.",
  "Small choices. Big impact.",
  "Discover your next favorite meal.",
  "Home is sometimes just one meal away.",
  "Your plate shapes your day.",
  "Your next bite, decided.",
  "One spin. Zero decisions.",
  "What to eat, sorted.",
  "Food, matched to your mood.",
  'End the "what should we eat" fight.',
  "Hungry? We'll take it from here.",
  "A little nudge toward your next meal.",
  "Made for the moment you're hungry.",
  "Less scrolling, more eating.",
  "Your appetite's best friend.",
  "The caring spoon that knows your taste buds.",
  "What goes in, lovingly comes out as your best self",
  "Your affectionate food companion",
  "Gentle intelligence for your plate and peace of mind",
  "She remembers. She understands. She nourishes",
];

function mealSlot(date = new Date()): MealSlot {
  const value = date.getHours() + date.getMinutes() / 60;
  if (value >= 6 && value <= 10.5) return "Breakfast";
  if (value >= 12 && value <= 15.5) return "Lunch";
  if (value >= 19 && value <= 22.5) return "Dinner";
  return "Snack";
}

function Mark() {
  return (
    <img
      className="mark"
      src="/assets/spoonling-mark.png"
      alt=""
      aria-hidden="true"
    />
  );
}

function Header({
  onReset,
  compact = false,
}: {
  onReset: () => void;
  compact?: boolean;
}) {
  return (
    <header className={compact ? "header compact" : "header"}>
      <button className="brand" onClick={onReset} aria-label="Spoonling home">
        <Mark />
        <span className="brand-copy">
          <span className="brand-name">spoonling</span>
          <span className="brand-tagline">Your everyday food companion.</span>
        </span>
      </button>
      <div className="header-note">
        <span className="live-dot" />
        Chennai pilot
      </div>
      <AuthControl />
      <button className="icon-button" aria-label="Open preferences">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h10M18 7h2M4 17h2M10 17h10M4 12h4M12 12h8" />
          <circle cx="16" cy="7" r="2" />
          <circle cx="8" cy="17" r="2" />
          <circle cx="10" cy="12" r="2" />
        </svg>
      </button>
    </header>
  );
}

function Pill({
  active,
  children,
  onClick,
  detail,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
  detail?: string;
}) {
  return (
    <button
      type="button"
      className={`pill ${active ? "active" : ""}`}
      aria-pressed={active}
      onClick={onClick}
    >
      <span>{children}</span>
      {detail && <small>{detail}</small>}
    </button>
  );
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("setup");
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocation, setSelectedLocation] = useState("");
  const previousSelectedLocation = useRef("");
  const [selectedMealSlot, setSelectedMealSlot] = useState<MealSlot>(() =>
    mealSlot(),
  );
  const [availableCuisines, setAvailableCuisines] = useState<AvailableCuisine[]>([]);
  const [cuisinesLoading, setCuisinesLoading] = useState(false);
  const {
    selectedCuisineIds: selectedCuisines,
    setSelectedCuisineIds: setSelectedCuisines,
    loading: preferencesLoading,
    saveError: preferenceSaveError,
    toggle: toggleCuisine,
    toggleAll: toggleAllCuisines,
    allSelected: allCuisinesSelected,
    selectionIsMixed: cuisineSelectionIsMixed,
    retry: retryCuisineSave,
  } = useCuisinePreferences(availableCuisines, cuisinesLoading);
  const [cuisineError, setCuisineError] = useState("");
  const [selectedDiets, setSelectedDiets] = useState<Diet[]>(["VEG"]);
  const [kids, setKids] = useState(false);
  const [seniors, setSeniors] = useState(false);
  const [step, setStep] = useState(0);
  const [sideIndex, setSideIndex] = useState(0);
  const [meals, setMeals] = useState<RankedMeal[]>([]);
  const [mealHistory, setMealHistory] = useState<RankedMeal[]>([]);
  const [refillingRecommendations, setRefillingRecommendations] = useState(false);
  const [recommendationFlow, setRecommendationFlow] = useState<RecommendationFlowState>(initialRecommendationFlow);
  const viewedMealIds = useRef(new Set<string>());
  const refillInFlight = useRef(false);
  const heldRejectedMealId = useRef<string | null>(null);
  const lastVisibleMeal = useRef<RankedMeal | null>(null);
  const [sessionToken, setSessionToken] = useState("");
  const [requestError, setRequestError] = useState("");
  const [locationError, setLocationError] = useState("");
  const [notice, setNotice] = useState("");
  const [acceptedMeal, setAcceptedMeal] = useState<{ meal: RankedMeal; sides: string[] } | null>(null);
  const [tagline, setTagline] = useState(taglines[0]);
  const taglineHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    setTagline(taglines[Math.floor(Math.random() * taglines.length)]);
    void fetch("/api/session", { method: "POST" })
      .then((response) => { if (!response.ok) throw new Error("session creation failed"); return response.json() as Promise<{sessionId:string}>; })
      .then(({ sessionId }) => { window.localStorage.setItem("session_id", sessionId); setSessionToken(sessionId); })
      .catch(() => setRequestError("We couldn't start a secure session. Please reload."));
  }, []);

  useLayoutEffect(() => {
    const headingElement = taglineHeading.current as HTMLHeadingElement | null;
    if (!headingElement) return;
    const heading = headingElement;

    function fitTagline() {
      heading.style.fontSize = "";
      heading.style.whiteSpace = "nowrap";
      const availableWidth = heading.clientWidth;
      const textWidth = heading.scrollWidth;
      if (textWidth <= availableWidth) return;

      const styles = window.getComputedStyle(heading);
      const baseFontSize = Number.parseFloat(styles.fontSize);
      const context = document.createElement("canvas").getContext("2d");
      if (!context) {
        heading.style.whiteSpace = "normal";
        return;
      }
      context.font = `${styles.fontWeight} ${baseFontSize}px ${styles.fontFamily}`;
      const lastWord = heading.textContent?.trim().split(/\s+/).at(-1) ?? "";
      const lastWordWidth = context.measureText(lastWord).width;
      const overflowWidth = textWidth - availableWidth;

      if (overflowWidth < lastWordWidth) {
        heading.style.fontSize = `${Math.floor(baseFontSize * availableWidth / textWidth * 100) / 100}px`;
      } else {
        heading.style.whiteSpace = "normal";
      }
    }

    fitTagline();
    const resizeObserver = new ResizeObserver(fitTagline);
    resizeObserver.observe(heading);
    void document.fonts.ready.then(fitTagline);
    return () => resizeObserver.disconnect();
  }, [tagline]);

  useEffect(() => {
    async function loadLocations() {
      try {
        const response = await fetch("/api/locations", { cache: "no-store" });
        if (!response.ok) throw new Error("location request failed");
        const { locations } = await response.json() as { locations: Location[] };
        if (!locations.length) throw new Error("no locations available");
        const preferred = locations.find((location) => location.city === "Chennai") ?? locations[0];
        setLocations(locations);
        setSelectedLocation((current) => current || preferred.id);
        setLocationError("");
      } catch {
        setLocationError("Locations and cuisines could not be loaded. Please refresh.");
      }
    }
    void loadLocations();
  }, []);

  const currentLocation =
    locations.find((location) => location.id === selectedLocation) ??
    locations[0];
  const locationsLoading = locations.length === 0 && !locationError;
  const cuisineValuesLoading = locationsLoading || cuisinesLoading || preferencesLoading;
  const recommendationSession = useRecommendationSession({
    sessionToken,
    locationId: currentLocation?.locationId,
    cuisineIds: selectedCuisines,
    diets: selectedDiets,
    mealSlot: selectedMealSlot === "Snack" ? "EVENING_SNACK" : selectedMealSlot.toUpperCase(),
    kids,
    seniors,
  });

  useEffect(() => {
    if (previousSelectedLocation.current && previousSelectedLocation.current !== selectedLocation) {
      setSelectedCuisines([]);
    }
    previousSelectedLocation.current = selectedLocation;
  }, [selectedLocation]);

  useEffect(() => {
    if (!currentLocation || selectedDiets.length === 0) {
      setAvailableCuisines([]);
      return;
    }
    const controller = new AbortController();
    const params = new URLSearchParams({
      locationId: currentLocation.locationId,
      mealSlot: selectedMealSlot === "Snack" ? "EVENING_SNACK" : selectedMealSlot.toUpperCase(),
      kids: String(kids),
      seniors: String(seniors),
    });
    selectedDiets.forEach((diet) => params.append("diet", diet));
    setCuisinesLoading(true);
    setCuisineError("");
    void fetch(`/api/cuisines?${params}`, { cache: "no-store", signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("cuisine availability request failed");
        return response.json() as Promise<{ cuisines: AvailableCuisine[] }>;
      })
      .then(({ cuisines }) => {
        setAvailableCuisines(cuisines);
        const availableIds = new Set(cuisines.map((cuisine) => cuisine.id));
        setSelectedCuisines((selected) => selected.filter((id) => availableIds.has(id)));
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setAvailableCuisines([]);
        setCuisineError("Cuisine availability could not be checked. Please retry.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setCuisinesLoading(false);
      });
    return () => controller.abort();
  }, [currentLocation, selectedMealSlot, selectedDiets, kids, seniors]);

  useEffect(() => {
    if (screen !== "loading") return;

    setStep(0);
    const interval = window.setInterval(() => {
      setStep((value) => Math.min(value + 1, loadingSteps.length - 1));
    }, 60);

    return () => {
      window.clearInterval(interval);
    };
  }, [screen]);

  function reset() {
    setScreen("setup");
    setAcceptedMeal(null);
    setSideIndex(0);
    setMealHistory([]);
    setRefillingRecommendations(false);
    refillInFlight.current = false;
    heldRejectedMealId.current = null;
    lastVisibleMeal.current = null;
    viewedMealIds.current.clear();
    setRecommendationFlow(initialRecommendationFlow);
    setRequestError("");
    setNotice("");
  }

  function toggleDiet(value: Diet) {
    setSelectedDiets((current) => {
      if (current.includes(value)) {
        return current.filter((item) => item !== value);
      }
      if (value === "NON_VEG") {
        return current.includes("EGG")
          ? [...current, value]
          : [...current, value, "EGG"];
      }
      return [...current, value];
    });
  }

  async function requestRecommendations(
    options?: { excludedMealIds?: string[]; selectionMode?: RecommendationViewMode },
  ) {
    return recommendationSession.recommendations<RankedMeal>(options);
  }

  async function startRecommendation() {
    setScreen("loading");
    setRequestError("");
    const minimumLoading = new Promise((resolve) =>
      window.setTimeout(resolve, 400),
    );

    try {
      const [ranked] = await Promise.all([
        requestRecommendations(),
        minimumLoading,
      ]);
      setMeals(ranked);
      lastVisibleMeal.current = ranked[0] ?? null;
      setMealHistory([]);
      viewedMealIds.current = new Set(ranked[0] ? [ranked[0].id] : []);
      setRecommendationFlow({
        ...initialRecommendationFlow,
        viewedRecommendationIds: ranked[0] ? [ranked[0].id] : [],
      });
    } catch {
      await minimumLoading;
      setMeals([]);
      setRequestError("We couldn't calculate your meal list. Please try again.");
    } finally {
      setScreen("results");
    }
  }

  async function refillRecommendationQueue() {
    if (refillInFlight.current) return;
    refillInFlight.current = true;
    try {
      const ranked = await requestRecommendations({
        excludedMealIds: Array.from(viewedMealIds.current),
        selectionMode: "single",
      });
      setMeals((currentMeals) => {
        const heldMealId = heldRejectedMealId.current;
        const activeMeals = heldMealId
          ? currentMeals.filter((candidate) => candidate.id !== heldMealId)
          : currentMeals;
        const queuedIds = new Set(activeMeals.map((candidate) => candidate.id));
        const freshMeals = ranked.filter((candidate) =>
          !queuedIds.has(candidate.id) && !viewedMealIds.current.has(candidate.id)
        );
        const nextMeals = [...activeMeals, ...freshMeals];
        if (nextMeals.length === 0 && heldMealId) return currentMeals;
        heldRejectedMealId.current = null;
        if (nextMeals[0]) viewedMealIds.current.add(nextMeals[0].id);
        return nextMeals;
      });
    } catch {
      setNotice("Could not load more choices. Your current meal is still available.");
    } finally {
      refillInFlight.current = false;
      setRefillingRecommendations(false);
    }
  }

  function rejectCurrent() {
    const transition = rejectCurrentMeal({ meals, history: mealHistory });
    const meal = transition.rejected;
    if (!meal || refillingRecommendations) return;

    setNotice("");
    const remainingMeals = transition.meals;
    setMealHistory(transition.history);
    viewedMealIds.current.add(meal.id);
    if (remainingMeals[0]) viewedMealIds.current.add(remainingMeals[0].id);
    const needsRefillBeforeAdvance = remainingMeals.length === 0;
    if (needsRefillBeforeAdvance) {
      heldRejectedMealId.current = meal.id;
      setRefillingRecommendations(true);
    } else {
      setMeals(remainingMeals);
    }
    void recommendationSession.record({
      type: "REJECTED",
      mealId: meal.id,
      recommendationId: meal.recommendation_id,
      sides: meal.side_components,
    }).catch(() => setNotice("The meal changed, but your feedback was not saved."));
    setSideIndex(0);
    setRecommendationFlow((current) => ({
      ...current,
      viewMode: "single",
      consecutiveRejectCount: current.consecutiveRejectCount + 1,
      viewedRecommendationIds: Array.from(new Set([
        ...current.viewedRecommendationIds,
        meal.id,
        ...(remainingMeals[0] ? [remainingMeals[0].id] : []),
      ])),
      rejectedRecommendationIds: Array.from(new Set([...current.rejectedRecommendationIds, meal.id])),
    }));
    if (remainingMeals.length <= 2) void refillRecommendationQueue();
  }

  function showPreviousMeal() {
    const restored = restorePreviousMeal({ meals, history: mealHistory });
    if (restored.history.length === mealHistory.length) return;
    setMealHistory(restored.history);
    setMeals(restored.meals);
    setSideIndex(0);
    setNotice("");
  }

  async function acceptMeal(meal: RankedMeal, selectedSides = meal.side_components) {
    setAcceptedMeal({ meal, sides: selectedSides });
    try {
      await recommendationSession.record({
        type: "ACCEPTED",
        mealId: meal.id,
        recommendationId: meal.recommendation_id,
        sides: selectedSides,
      });
      setRecommendationFlow((current) => ({ ...current, consecutiveRejectCount: 0 }));
      setNotice(`${meal.base_component} saved for today.`);
    } catch {
      setNotice("Could not save this meal. Try again.");
    }
  }

  function changeSides() {
    const meal = meals[0];
    if (!meal) return;
    const next = sideIndex + 1;
    setSideIndex(next);
    void recommendationSession.record({
      type: "SIDE_CHANGED",
      mealId: meal.id,
      recommendationId: meal.recommendation_id,
      sides:
        meal.side_components.length > 1
          ? [
              ...meal.side_components.slice(
                next % meal.side_components.length,
              ),
              ...meal.side_components.slice(
                0,
                next % meal.side_components.length,
              ),
            ]
          : meal.side_components,
    }).catch(() => setNotice("Could not save the side change. Try again."));
  }

  if (screen === "loading") {
    return (
      <main className="app-shell loading-shell">
        <Header onReset={reset} compact />
        <section className="loading-panel" aria-live="polite">
          <div className="orbit">
            <Mark />
            <i />
          </div>
          <p className="eyebrow">Building your shortlist</p>
          <h1>One good answer,<br />coming right up.</h1>
          <div className="timeline">
            {loadingSteps.map((label, index) => (
              <div
                className={`timeline-row ${
                  index === step ? "current" : index < step ? "done" : ""
                }`}
                key={label}
              >
                <span>{index < step ? "✓" : String(index + 1).padStart(2, "0")}</span>
                {label}
              </div>
            ))}
          </div>
          <div className="progress">
            <span style={{ width: `${((step + 1) / loadingSteps.length) * 100}%` }} />
          </div>
        </section>
      </main>
    );
  }

  if (screen === "results") {
    const queuedMeal = meals[0];
    if (queuedMeal) lastVisibleMeal.current = queuedMeal;
    const meal = queuedMeal ?? (refillInFlight.current ? lastVisibleMeal.current : null);

    if (!meal) {
      return (
        <main className="app-shell results-shell">
          <Header onReset={reset} compact />
          <section className="empty-state">
            <span>🍽️</span>
            <p className="eyebrow">No eligible meals</p>
            <h1>That filter mix is a little too specific.</h1>
            <p>
              {requestError ||
                "Every active pill was respected. Remove a cuisine or household filter and try again."}
            </p>
            <button className="primary-action" onClick={reset}>
              Adjust filters
            </button>
          </section>
        </main>
      );
    }

    if (recommendationFlow.viewMode === "expanded") {
      return (
        <main className="app-shell results-shell">
          <Header onReset={reset} compact />
          <section className="result-intro expanded-intro">
            <div>
              <p className="eyebrow">A little more choice</p>
              <h1>Let&apos;s widen the choice.</h1>
            </div>
            <button className="text-button" onClick={reset}>Edit filters</button>
          </section>
          <section className="expanded-choice" aria-label="Three meal recommendations">
            {meals.map((option) => {
              const optionPresentation = moodPresentation[option.primary_mood];
              return (
                <button type="button" className="expanded-option" key={option.recommendation_id}
                  onClick={() => void acceptMeal(option)}
                  style={{ "--meal-accent": optionPresentation.accent } as React.CSSProperties}>
                  <span className="expanded-option-art" aria-hidden="true">{optionPresentation.icon}</span>
                  <span className="expanded-option-copy">
                    <small>{option.cuisine_tag} · {option.base_item_group}</small>
                    <strong>{option.base_component}</strong>
                    <span>{option.side_components.length ? `With ${option.side_components.join(" + ")}` : "No side selected"}</span>
                    <em>Choose this meal</em>
                  </span>
                </button>
              );
            })}
          </section>
          {notice && <p className="notice" role="status">{notice}</p>}
        </main>
      );
    }

    const presentation = moodPresentation[meal.primary_mood];
    const rotation = sideIndex % Math.max(meal.side_components.length, 1);
    const sides = [
      ...meal.side_components.slice(rotation),
      ...meal.side_components.slice(0, rotation),
    ];

    return (
      <main className="app-shell results-shell">
        <Header onReset={reset} compact />
        <section className="result-intro">
          <div>
            <p className="eyebrow">Tonight&apos;s pick</p>
            <h1>This feels right.</h1>
          </div>
          <button className="text-button" onClick={reset}>Edit filters</button>
        </section>

        <section className="meal-stage single-meal-stage">
          <article className="meal-card" style={{ "--meal-accent": presentation.accent } as React.CSSProperties}>
            <div className="meal-art">
              <span>{presentation.icon}</span>
              <div className="score">
                <strong>{Math.round(meal.score * 100)}</strong>
                <small>PPL</small>
              </div>
            </div>
            <div className="meal-copy">
              <div className="meal-meta">
                <span>{meal.primary_mood}</span>
                <span>{meal.base_item_group}</span>
              </div>
              <p>{meal.cuisine_tag}</p>
              <h2>{meal.base_component}</h2>
              <div className="sides">
                <span>With</span>
                <strong>{sides.length ? sides.join(" + ") : "No side selected"}</strong>
                <button
                  type="button"
                  onClick={changeSides}
                  aria-label="Change side dishes"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                    <path d="M20 7v5h-5" />
                    <path d="M4 17v-5h5" />
                    <path d="M6.1 9a7 7 0 0 1 11.5-2.6L20 9" />
                    <path d="M17.9 15a7 7 0 0 1-11.5 2.6L4 15" />
                  </svg>
                  <span>Change sides</span>
                </button>
              </div>
            </div>
          </article>
        </section>

        <div className={`result-actions${mealHistory.length ? " with-back" : ""}`}>
          {mealHistory.length > 0 && (
            <button className="back-action" onClick={showPreviousMeal} aria-label="Show previous meal">
              <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                <path d="m15 18-6-6 6-6" />
              </svg>
            </button>
          )}
          <button
            className="secondary-action"
            onClick={rejectCurrent}
            disabled={refillingRecommendations}
          >
            Not this one
          </button>
          <button
            className="primary-action"
            onClick={() => void acceptMeal(meal, sides)}
          >
            I&apos;m cooking this
          </button>
        </div>
        {notice && <p className="notice" role="status">{notice}</p>}
        {acceptedMeal && (
          <MealNextActions
            mealName={acceptedMeal.meal.base_component}
            cuisine={acceptedMeal.meal.cuisine_tag}
            sides={acceptedMeal.sides}
            preferences={[
              ...selectedDiets.map((diet) => diet === "NON_VEG" ? "Non-veg" : diet === "VEG" ? "Vegetarian" : "Egg"),
              ...(kids ? ["Child-friendly"] : []),
              ...(seniors ? ["Senior-friendly"] : []),
            ]}
            childFriendly={kids}
            seniorFriendly={seniors}
            onClose={() => setAcceptedMeal(null)}
          />
        )}
      </main>
    );
  }

  return (
    <main className="app-shell">
      <Header onReset={reset} />
      <section className="setup-heading">
        <div>
          <p className="eyebrow">Meal decision, simplified</p>
          <h1 ref={taglineHeading}>{tagline}</h1>
        </div>
      </section>

      <form
        className="setup-grid"
        onSubmit={(event) => {
          event.preventDefault();
          void startRecommendation();
        }}
      >
        <section className="location-card">
          <div className="section-title">
            <span>01</span>
            <div>
              <h2>Your table</h2>
              <p>Detected location and meal slot</p>
            </div>
          </div>
          <div className="location-fields">
            <label aria-busy={locationsLoading}>
              City
              {locationsLoading ? <Skeleton className="field-value-skeleton" width="58%" height={16} /> : (
                <select value={selectedLocation} onChange={(event) => setSelectedLocation(event.target.value)}>
                  {locations.map((location) => (
                    <option value={location.id} key={location.id}>{location.city}</option>
                  ))}
                </select>
              )}
            </label>
            <div className="location-value">
              <small>Region</small>
              {locationsLoading ? <Skeleton className="field-value-skeleton" width="72%" height={16} /> : (
                <strong>{currentLocation?.state ?? "Unavailable"}</strong>
              )}
            </div>
            <label className="location-value slot">
              Meal slot
              <select
                value={selectedMealSlot}
                onChange={(event) =>
                  setSelectedMealSlot(event.target.value as MealSlot)
                }
              >
                {mealSlots.map((slot) => (
                  <option value={slot} key={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        {locationError && <p className="notice" role="alert">{locationError}</p>}

        <section className="choice-card cuisine-card">
          <div className="section-title">
            <span>02</span>
            <div>
              <h2>In the mood for</h2>
              <p>Tap any cuisine to include it</p>
            </div>
            {cuisineValuesLoading ? <Skeleton className="selection-count-skeleton" width={116} height={16} /> : (
              <div className="cuisine-selection-tools">
                <small>{selectedCuisines.length} selected</small>
                <label className="select-all-control">
                  <input
                    type="checkbox"
                    checked={allCuisinesSelected}
                    ref={(input) => { if (input) input.indeterminate = cuisineSelectionIsMixed; }}
                    onChange={toggleAllCuisines}
                  />
                  <span>Select all</span>
                </label>
              </div>
            )}
          </div>
          <div aria-live="polite" aria-busy={cuisineValuesLoading}>
            {cuisineValuesLoading ? <CuisineSkeletons /> : (
              <div className="pill-grid">
                {availableCuisines.map((cuisine) => (
                  <Pill key={cuisine.id} active={selectedCuisines.includes(cuisine.id)} onClick={() => toggleCuisine(cuisine.id)}>
                    {cuisine.name}
                  </Pill>
                ))}
                {!cuisineError && availableCuisines.length === 0 && (
                  <p>No cuisines match this meal slot and household combination.</p>
                )}
              </div>
            )}
          </div>
          {cuisineError && <p className="notice" role="alert">{cuisineError}</p>}
          {preferenceSaveError && (
            <p className="notice" role="alert">
              {preferenceSaveError}{" "}
              <button type="button" className="inline-retry" onClick={retryCuisineSave}>
                Retry
              </button>
            </p>
          )}
        </section>

        <section className="choice-card profile-card">
          <div className="section-title">
            <span>03</span>
            <div>
              <h2>Set the table</h2>
              <p>Diet and household</p>
            </div>
          </div>
          <div className="profile-row">
            <div className="segmented" aria-label="Diet preference">
              {dietOptions.map(({ value, label }) => (
                <Pill
                  key={value}
                  active={selectedDiets.includes(value)}
                  onClick={() => toggleDiet(value)}
                >
                  {label}
                </Pill>
              ))}
            </div>
            <div className="household">
              <Pill active={kids} onClick={() => setKids(!kids)}>Kids under 5</Pill>
              <Pill active={seniors} onClick={() => setSeniors(!seniors)}>Seniors 70+</Pill>
            </div>
          </div>
        </section>

        <button
          className="submit-button"
          type="submit"
          disabled={
            !sessionToken ||
            !currentLocation ||
            cuisinesLoading ||
            availableCuisines.length === 0 ||
            selectedDiets.length === 0
          }
        >
          <span>Find my meal</span>
          <span>→</span>
        </button>
      </form>
    </main>
  );
}
