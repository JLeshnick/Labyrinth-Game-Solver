import { useState, useCallback, useRef } from "react";
import type { TileData, PlayerMap, PawnPositions, HistoryRecord } from "../types";
export type { HistoryRecord };

const MAX_HISTORY = 50;

// Safe deep-clone using structuredClone with fallback for test/legacy environments
function deepClone<T>(obj: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(obj);
  }
  return JSON.parse(JSON.stringify(obj));
}

interface HistoryState {
  entries: HistoryRecord[];
  index: number;
}

export function useLabyrinthHistory(initialState: HistoryRecord | null) {
  const [historyState, setHistoryState] = useState<HistoryState>(() => {
    if (initialState) {
      return { entries: [deepClone(initialState)], index: 0 };
    }
    return { entries: [], index: -1 };
  });

  const history = historyState.entries;
  const historyIndex = historyState.index;

  const historyIndexRef = useRef(historyIndex);

  const pushStateToHistory = useCallback(
    (
      board: (TileData | null)[][],
      spareTile: TileData,
      lastShift: string | null,
      activePawn: string,
      playerHands: PlayerMap<string[]>,
      playerActiveTargets: PlayerMap<string | null>,
      obtainedTreasures: PlayerMap<string[]>,
      pawnPositions?: PawnPositions,
      label?: string,
      movedPawn?: string,
      pawnPath?: { r: number; c: number }[],
      gameMode?: "standard" | "coop" | "auto",
      remainingCoopTreasures?: string[],
      coopObtainedTreasures?: string[]
    ) => {
      const record: HistoryRecord = deepClone({
        board,
        spareTile,
        lastShiftArrowId: lastShift,
        activePawn,
        playerHands,
        playerActiveTargets,
        obtainedTreasures,
        pawnPositions,
        label,
        movedPawn,
        pawnPath,
        gameMode,
        remainingCoopTreasures,
        coopObtainedTreasures,
      });

      setHistoryState((prev) => {
        const newHistory = prev.entries.slice(0, prev.index + 1);
        const updated = [...newHistory, record];
        if (updated.length > MAX_HISTORY) {
          const trimmed = updated.slice(updated.length - MAX_HISTORY);
          historyIndexRef.current = trimmed.length - 1;
          return { entries: trimmed, index: trimmed.length - 1 };
        }
        historyIndexRef.current = updated.length - 1;
        return { entries: updated, index: updated.length - 1 };
      });
    },
    []
  );

  const resetHistory = useCallback((state: HistoryRecord) => {
    historyIndexRef.current = 0;
    setHistoryState({ entries: [deepClone(state)], index: 0 });
  }, []);

  const undo = useCallback(
    (applyStateCallback: (state: HistoryRecord) => void) => {
      if (historyIndex > 0) {
        const prevIdx = historyIndex - 1;
        applyStateCallback(deepClone(history[prevIdx]));
        historyIndexRef.current = prevIdx;
        setHistoryState((prev) => ({ ...prev, index: prevIdx }));
        return true;
      }
      return false;
    },
    [history, historyIndex]
  );

  const redo = useCallback(
    (applyStateCallback: (state: HistoryRecord) => void) => {
      if (historyIndex < history.length - 1) {
        const nextIdx = historyIndex + 1;
        applyStateCallback(deepClone(history[nextIdx]));
        historyIndexRef.current = nextIdx;
        setHistoryState((prev) => ({ ...prev, index: nextIdx }));
        return true;
      }
      return false;
    },
    [history, historyIndex]
  );

  const jumpToHistory = useCallback(
    (index: number, applyStateCallback: (state: HistoryRecord) => void) => {
      if (history.length === 0) return;
      const clamped = Math.max(0, Math.min(index, history.length - 1));
      applyStateCallback(deepClone(history[clamped]));
      setHistoryState((prev) => ({ ...prev, index: clamped }));
      historyIndexRef.current = clamped;
    },
    [history]
  );

  const hydrateHistory = useCallback((newHistory: HistoryRecord[], newIndex: number) => {
    setHistoryState({ entries: newHistory, index: newIndex });
    historyIndexRef.current = newIndex;
  }, []);

  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  return {
    history,
    pushStateToHistory,
    resetHistory,
    hydrateHistory,
    undo,
    redo,
    jumpToHistory,
    canUndo,
    canRedo,
    historyIndex,
    historyLength: history.length,
  };
}
