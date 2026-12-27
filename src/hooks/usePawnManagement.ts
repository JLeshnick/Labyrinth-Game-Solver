import { useState, useEffect, useRef, useCallback } from "react";
import { DEFAULT_PAWN_POSITIONS } from "../constants";
import type { PawnPositions } from "../types";
import { safeGetItem, safeSetItem } from "../utils/safeStorage";

export type PawnStat = {
  tilesMoved: number;
  shiftsUsed: number;
  treasuresFound: number;
  totalTargets: number;
};

export function usePawnManagement() {
  const [activePawn, setActivePawn] = useState<string>("red");
  const [pawnPositions, setPawnPositions] = useState<PawnPositions>(DEFAULT_PAWN_POSITIONS);
  const [pawnStats, setPawnStats] = useState<Record<string, PawnStat>>({});
  const [customTargetCoords, setCustomTargetCoords] = useState<{
    r: number;
    c: number;
    type?: "coord" | "empty";
  } | null>(null);

  const totalShiftsRef = useRef(0);
  const [totalShifts, setTotalShifts] = useState(0);

  // Active players — stored in localStorage as a preference
  const [activePlayers, setActivePlayers] = useState<string[]>(() => {
    try {
      const saved = safeGetItem("labyrinth_active_players");
      if (!saved) return ["red", "blue", "green", "yellow"];
      const parsed = JSON.parse(saved) as unknown;
      const valid = ["red", "blue", "green", "yellow"];
      if (!Array.isArray(parsed)) return ["red", "blue", "green", "yellow"];
      const filtered = parsed.filter((p): p is string => typeof p === "string" && valid.includes(p));
      return filtered.length > 0 ? filtered : ["red", "blue", "green", "yellow"];
    } catch {
      return ["red", "blue", "green", "yellow"];
    }
  });

  // Sync activePlayers to localStorage; ensure activePawn is in the list
  useEffect(() => {
    try {
      safeSetItem("labyrinth_active_players", JSON.stringify(activePlayers));
    } catch {
      /* storage full/blocked */
    }
    if (!activePlayers.includes(activePawn)) {
      setActivePawn(activePlayers[0] || "red");
    }
  }, [activePlayers, activePawn]);

  const trackPawnMove = useCallback((pawnColor: string, tilesMoved: number = 1) => {
    setPawnStats((prev) => {
      const current =
        prev[pawnColor] ?? {
          tilesMoved: 0,
          shiftsUsed: 0,
          treasuresFound: 0,
          totalTargets: 0,
        };
      return {
        ...prev,
        [pawnColor]: { ...current, tilesMoved: current.tilesMoved + tilesMoved },
      };
    });
  }, []);

  const trackPawnShift = useCallback((pawnColor: string) => {
    setPawnStats((prev) => {
      const current =
        prev[pawnColor] ?? {
          tilesMoved: 0,
          shiftsUsed: 0,
          treasuresFound: 0,
          totalTargets: 0,
        };
      return {
        ...prev,
        [pawnColor]: { ...current, shiftsUsed: current.shiftsUsed + 1 },
      };
    });
  }, []);

  const trackPawnTreasure = useCallback((pawnColor: string) => {
    setPawnStats((prev) => {
      const current =
        prev[pawnColor] ?? {
          tilesMoved: 0,
          shiftsUsed: 0,
          treasuresFound: 0,
          totalTargets: 0,
        };
      return {
        ...prev,
        [pawnColor]: {
          ...current,
          treasuresFound: current.treasuresFound + 1,
        },
      };
    });
  }, []);

  const switchToNextPawn = useCallback((fromPawn?: string) => {
    if (activePlayers.length === 0) return;
    setActivePawn((prev) => {
      const current = fromPawn ?? prev;
      const currentIndex = activePlayers.indexOf(current);
      const idx = currentIndex === -1 ? 0 : currentIndex;
      return activePlayers[(idx + 1) % activePlayers.length] || prev;
    });
    setCustomTargetCoords(null);
  }, [activePlayers]);

  const resetPawnState = useCallback(() => {
    setPawnPositions(DEFAULT_PAWN_POSITIONS);
    setCustomTargetCoords(null);
    setPawnStats({});
    totalShiftsRef.current = 0;
    setTotalShifts(0);
  }, []);

  return {
    activePawn,
    setActivePawn,
    pawnPositions,
    setPawnPositions,
    pawnStats,
    setPawnStats,
    customTargetCoords,
    setCustomTargetCoords,
    activePlayers,
    setActivePlayers,
    totalShiftsRef,
    totalShifts,
    setTotalShifts,
    trackPawnMove,
    trackPawnShift,
    trackPawnTreasure,
    switchToNextPawn,
    resetPawnState,
  };
}
