//! First-run detection and route gate for the onboarding wizard.
//!
//! Opens automatically only for genuinely fresh workspaces (no user projects, no sessions, and
//! `vlx-onboarding-completed` unset after backend settings reconciliation completes). Existing users
//! who upgrade are silently marked completed without interrupting their workflow. Visiting
//! `?onboarding=1` opens the wizard on demand for any user (except shared guest links and mobile).

import { useEffect, useSyncExternalStore } from "react";
import {
  isOnboardingCompleted,
  markOnboardingCompleted,
  subscribeOnboardingCompleted,
} from "../../ipc/onboarding";
import { isShareSurface } from "../../ipc/shareBase";
import * as transport from "../../ipc/transport";
import { isMobileView } from "../../mobile/detect";
import * as settingsWatch from "../../store/settingsWatch";
import { useTermStore } from "../../store/termStore";
import { isVirtualProject } from "../../types";
import { readOnboardingRoute, useOnboardingLocation, type OnboardingStep } from "./navigation";

const NOOP_UNSUBSCRIBE = () => {};

function subscribeSettingsPending(listener: () => void): () => void {
  return typeof settingsWatch.subscribeInitialSettingsPending === "function"
    ? settingsWatch.subscribeInitialSettingsPending(listener)
    : NOOP_UNSUBSCRIBE;
}

function getSettingsPending(): boolean {
  return typeof settingsWatch.isInitialSettingsPending === "function"
    ? settingsWatch.isInitialSettingsPending()
    : false;
}

export interface OnboardingGateState {
  open: boolean;
  /** True when opened explicitly through `?onboarding=1` (e.g. re-run from Settings). */
  explicit: boolean;
  step: OnboardingStep;
}

export function useOnboardingGate(): OnboardingGateState {
  const search = useOnboardingLocation();
  const completed = useSyncExternalStore(
    subscribeOnboardingCompleted,
    isOnboardingCompleted,
    () => true,
  );
  const settingsPending = useSyncExternalStore(
    subscribeSettingsPending,
    getSettingsPending,
    () => true,
  );
  const treeLoaded = useTermStore((s) => s.treeLoaded);
  const projects = useTermStore((s) => s.projects);
  const sessions = useTermStore((s) => s.sessions);

  const disabled = isShareSurface || isMobileView();
  const route = readOnboardingRoute(search);
  const explicit = !disabled && route.open;

  const hasExistingWorkspaceData =
    projects.some((p) => !isVirtualProject(p)) || sessions.length > 0;

  // Upgrading users already have projects or sessions in SQLite; record completion quietly so they
  // are never interrupted by a first-run wizard.
  useEffect(() => {
    if (disabled || !treeLoaded || settingsPending || completed || explicit) return;
    if (hasExistingWorkspaceData) {
      markOnboardingCompleted();
    }
  }, [completed, disabled, explicit, hasExistingWorkspaceData, settingsPending, treeLoaded]);

  const autoOpen =
    !disabled &&
    !transport.isRemoteWindow &&
    treeLoaded &&
    !settingsPending &&
    !completed &&
    !hasExistingWorkspaceData;

  return {
    open: explicit || autoOpen,
    explicit,
    step: route.step,
  };
}
