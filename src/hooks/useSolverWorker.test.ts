import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";

type WorkerMessage = {
  success: boolean;
  solutions: unknown[];
  requestId?: number;
};

class ControllableWorker {
  static instances: ControllableWorker[] = [];
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  posted: unknown[] = [];

  constructor() {
    ControllableWorker.instances.push(this);
  }

  postMessage(data: unknown) {
    this.posted.push(data);
  }

  emit(data: WorkerMessage) {
    this.onmessage?.({ data } as MessageEvent);
  }

  terminate() {}
}

vi.stubGlobal("Worker", ControllableWorker);

import { useSolverWorker } from "./useSolverWorker";
import { DEFAULT_PAWN_POSITIONS, EMPTY_PLAYER_HANDS, EMPTY_PLAYER_TARGETS } from "../constants";
import type { TileData } from "../types";

const spare: TileData = {
  id: "spare",
  shape: "straight",
  rotation: 0,
  isFixed: false,
};

const stableGrid: (TileData | null)[][] = Array.from({ length: 7 }, (_, r) =>
  Array.from({ length: 7 }, (_, c) => ({
    id: `t_${r}_${c}`,
    shape: "straight" as const,
    rotation: 0 as const,
    isFixed: r % 2 === 0 && c % 2 === 0,
  }))
);
const showToast = () => {};
const switchToNextPawn = () => {};
const getSolverFormattedBoard = (g: (TileData | null)[][]) => g;
const getSolverFormattedSpare = (s: TileData) => s;
const playerHands = { ...EMPTY_PLAYER_HANDS, red: ["map"] };
const activePlayers = ["red", "blue"];
const remainingCoopTreasures: string[] = [];

beforeEach(() => {
  ControllableWorker.instances = [];
  vi.stubGlobal("Worker", ControllableWorker as unknown as typeof Worker);
});

describe("useSolverWorker", () => {
  it("ignores stale worker responses after a newer request", async () => {
    const { result, rerender } = renderHook(
      (props: { depth: number }) =>
        useSolverWorker({
          isGameStarted: true,
          grid: stableGrid,
          spareTile: spare,
          activePawn: "red",
          activePlayers,
          pawnPositions: DEFAULT_PAWN_POSITIONS,
          playerHands,
          playerActiveTargets: EMPTY_PLAYER_TARGETS,
          lastShiftArrowId: null,
          gameMode: "standard",
          remainingCoopTreasures,
          customTargetCoords: null,
          solverDepth: props.depth,
          getSolverFormattedBoard,
          getSolverFormattedSpare,
          showToast,
          switchToNextPawn,
        }),
      { initialProps: { depth: 1 } }
    );

    await waitFor(() => {
      expect(ControllableWorker.instances[0]?.posted.length).toBe(1);
    });

    const firstId = (ControllableWorker.instances[0].posted[0] as { requestId: number }).requestId;

    rerender({ depth: 2 });

    await waitFor(() => {
      expect(ControllableWorker.instances[0].posted.length).toBe(2);
    });

    const secondId = (ControllableWorker.instances[0].posted[1] as { requestId: number }).requestId;
    expect(secondId).not.toBe(firstId);

    act(() => {
      ControllableWorker.instances[0].emit({
        success: true,
        requestId: firstId,
        solutions: [[{ arrowId: "row-1-left", rotation: 0, endPos: { r: 0, c: 0 } }]],
      });
    });

    expect(result.current.solutions).toEqual([]);
    expect(result.current.isLoadingSolutions).toBe(true);

    act(() => {
      ControllableWorker.instances[0].emit({
        success: true,
        requestId: secondId,
        solutions: [[{ arrowId: "col-1-top", rotation: 0, endPos: { r: 1, c: 1 } }]],
      });
    });

    await waitFor(() => {
      expect(result.current.isLoadingSolutions).toBe(false);
    });
    expect(result.current.solutions).toHaveLength(1);
  });

  it("does not re-solve when only the spare tile rotation changes", async () => {
    const { rerender } = renderHook(
      (props: { rotation: TileData["rotation"] }) =>
        useSolverWorker({
          isGameStarted: true,
          grid: stableGrid,
          spareTile: { ...spare, rotation: props.rotation },
          activePawn: "red",
          activePlayers,
          pawnPositions: DEFAULT_PAWN_POSITIONS,
          playerHands,
          playerActiveTargets: EMPTY_PLAYER_TARGETS,
          lastShiftArrowId: null,
          gameMode: "standard",
          remainingCoopTreasures,
          customTargetCoords: null,
          solverDepth: 2,
          getSolverFormattedBoard,
          getSolverFormattedSpare,
          showToast,
          switchToNextPawn,
        }),
      { initialProps: { rotation: 0 as TileData["rotation"] } }
    );

    await waitFor(() => {
      expect(ControllableWorker.instances[0]?.posted.length).toBe(1);
    });

    rerender({ rotation: 90 });

    await act(async () => {
      await Promise.resolve();
    });

    expect(ControllableWorker.instances[0].posted.length).toBe(1);
  });
});
