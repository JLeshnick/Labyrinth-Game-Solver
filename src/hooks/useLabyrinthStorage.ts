import { useCallback } from "react";
import type { AppGameState } from "../types";
import { safeGetItem, safeSetItem } from "../utils/safeStorage";
import { isHydratableAutosave } from "../lib/savedState";

export const AUTOSAVE_KEY = "labyrinth_strategist_state";

export function useLabyrinthStorage() {
  const saveAutosave = useCallback((stateData: Partial<AppGameState>) => {
    try {
      const existing = safeGetItem(AUTOSAVE_KEY);
      const existingState = existing ? JSON.parse(existing) : {};
      const newState = { ...existingState, ...stateData, lastSavedAt: Date.now() };
      safeSetItem(AUTOSAVE_KEY, JSON.stringify(newState));
    } catch (e) {
      console.warn("Autosave failed (storage may be full or blocked):", e);
    }
  }, []);

  const loadAutosave = useCallback((): Partial<AppGameState> | null => {
    try {
      const raw = safeGetItem(AUTOSAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as unknown;
      return isHydratableAutosave(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }, []);

  return { saveAutosave, loadAutosave };
}
