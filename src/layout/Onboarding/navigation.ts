//! URL query routing for the first-run onboarding wizard (`?onboarding=1&onboardingStep=...`).
//! Always produces full `url.href` values so clearing query parameters works on Tauri desktop
//! origins (`tauri://localhost`) whose pathname is empty.

import { useSyncExternalStore } from "react";

export const ONBOARDING_STEPS = ["appearance", "typography", "projects", "ready"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export interface OnboardingRouteState {
  open: boolean;
  step: OnboardingStep;
}

const STEP_SET = new Set<string>(ONBOARDING_STEPS);

export function parseOnboardingStep(value: string | null): OnboardingStep {
  return value && STEP_SET.has(value) ? (value as OnboardingStep) : "appearance";
}

export function readOnboardingRoute(search = window.location.search): OnboardingRouteState {
  const params = new URLSearchParams(search);
  const open = params.get("onboarding") === "1";
  const step = parseOnboardingStep(params.get("onboardingStep"));
  return { open, step };
}

export function onboardingUrl(open: boolean, step?: OnboardingStep): string {
  const url = new URL(window.location.href);
  if (open) {
    url.searchParams.set("onboarding", "1");
    if (step && step !== "appearance") {
      url.searchParams.set("onboardingStep", step);
    } else {
      url.searchParams.delete("onboardingStep");
    }
  } else {
    url.searchParams.delete("onboarding");
    url.searchParams.delete("onboardingStep");
  }
  return url.href;
}

export function navigateOnboarding(open: boolean, step?: OnboardingStep, replace = false): void {
  const href = onboardingUrl(open, step);
  if (href === window.location.href) return;
  if (replace) window.history.replaceState(window.history.state, "", href);
  else window.history.pushState(null, "", href);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function openOnboardingWizard(step: OnboardingStep = "appearance"): void {
  navigateOnboarding(true, step);
}

export function closeOnboardingRoute(): void {
  navigateOnboarding(false);
}

function subscribeLocation(callback: () => void): () => void {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

function getLocationSearch(): string {
  return window.location.search;
}

export function useOnboardingLocation(): string {
  return useSyncExternalStore(subscribeLocation, getLocationSearch, getLocationSearch);
}
