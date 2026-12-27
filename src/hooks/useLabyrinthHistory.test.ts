import { describe, it, expect } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useLabyrinthHistory } from "./useLabyrinthHistory";
import { EMPTY_PLAYER_HANDS, EMPTY_PLAYER_TARGETS, EMPTY_OBTAINED_TREASURES } from "../constants";
import type { HistoryRecord, TileData } from "../types";

function record(label: string): HistoryRecord {
  const spare: TileData = { id: "spare", shape: "straight", rotation: 0, isFixed: false };
  return {
    board: Array.from({ length: 7 }, () => Array(7).fill(null)),
    spareTile: spare,
    lastShiftArrowId: null,
    activePawn: "red",
    playerHands: EMPTY_PLAYER_HANDS,
    playerActiveTargets: EMPTY_PLAYER_TARGETS,
    obtainedTreasures: EMPTY_OBTAINED_TREASURES,
    label,
  };
}

describe("useLabyrinthHistory", () => {
  it("undoes and redoes cloned snapshots", () => {
    const { result } = renderHook(() => useLabyrinthHistory(record("start")));

    act(() => {
      result.current.pushStateToHistory(
        record("second").board,
        record("second").spareTile,
        null,
        "red",
        EMPTY_PLAYER_HANDS,
        EMPTY_PLAYER_TARGETS,
        EMPTY_OBTAINED_TREASURES,
        undefined,
        "second"
      );
    });

    expect(result.current.historyIndex).toBe(1);

    let seen = "";
    act(() => {
      result.current.undo((state) => {
        seen = state.label ?? "";
        state.label = "mutated";
      });
    });
    expect(seen).toBe("start");
    expect(result.current.history[0].label).toBe("start");

    act(() => {
      result.current.redo((state) => {
        seen = state.label ?? "";
      });
    });
    expect(seen).toBe("second");
  });

  it("does not crash when jumping through empty history", () => {
    const { result } = renderHook(() => useLabyrinthHistory(null));
    expect(() => {
      act(() => {
        result.current.jumpToHistory(0, () => {
          throw new Error("should not apply");
        });
      });
    }).not.toThrow();
  });

  it("trims history to MAX_HISTORY entries", () => {
    const { result } = renderHook(() => useLabyrinthHistory(record("0")));
    act(() => {
      for (let i = 1; i <= 55; i++) {
        const next = record(String(i));
        result.current.pushStateToHistory(
          next.board,
          next.spareTile,
          null,
          "red",
          EMPTY_PLAYER_HANDS,
          EMPTY_PLAYER_TARGETS,
          EMPTY_OBTAINED_TREASURES,
          undefined,
          String(i)
        );
      }
    });
    expect(result.current.history.length).toBe(50);
    expect(result.current.history[0].label).toBe("6");
    expect(result.current.historyIndex).toBe(49);
  });
});
