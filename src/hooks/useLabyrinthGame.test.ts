import { describe, it, expect, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useLabyrinthGame } from "./useLabyrinthGame";

const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => { store[key] = String(value); },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { store = {}; },
  };
})();

Object.defineProperty(window, "localStorage", { value: localStorageMock, writable: true });
Object.defineProperty(global, "localStorage", { value: localStorageMock, writable: true });

function renderGame() {
  return renderHook(() => useLabyrinthGame({ isMuted: true, onToast: () => {} }));
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("useLabyrinthGame — switchToNextPawn", () => {
  it("advances activePawn to the next player in activePlayers order", () => {
    const { result } = renderGame();
    expect(result.current.activePawn).toBe("red");

    act(() => {
      result.current.switchToNextPawn();
    });

    expect(result.current.activePawn).toBe("blue");
  });

  it("wraps around to the first player after the last", () => {
    const { result } = renderGame();

    act(() => {
      result.current.setActivePawn("yellow");
    });
    act(() => {
      result.current.switchToNextPawn();
    });

    expect(result.current.activePawn).toBe("red");
  });

  it("clears customTargetCoords on turn advance", () => {
    const { result } = renderGame();

    act(() => {
      result.current.setCustomTargetCoords({ r: 2, c: 3 });
    });
    expect(result.current.customTargetCoords).toEqual({ r: 2, c: 3 });

    act(() => {
      result.current.switchToNextPawn();
    });

    expect(result.current.customTargetCoords).toBeNull();
  });
});

describe("useLabyrinthGame — setup state (Pawns placement removed)", () => {
  it("setupTab only takes 'tiles', 'players', or 'cards'", () => {
    const { result } = renderGame();
    expect(result.current.setupTab).toBe("tiles");

    act(() => {
      result.current.setSetupTab("players");
    });
    expect(result.current.setupTab).toBe("players");

    act(() => {
      result.current.setSetupTab("cards");
    });
    expect(result.current.setupTab).toBe("cards");
  });

  it("does not expose pawn-placement state (activePawnPlacementColor)", () => {
    const { result } = renderGame();
    expect((result.current as Record<string, unknown>).activePawnPlacementColor).toBeUndefined();
  });

  it("resetBoardToInitialPresets assigns pawns to their default home corners", () => {
    const { result } = renderGame();

    act(() => {
      result.current.resetBoardToInitialPresets();
    });

    expect(result.current.pawnPositions).toEqual({
      red: { r: 0, c: 0 },
      blue: { r: 6, c: 6 },
      green: { r: 6, c: 0 },
      yellow: { r: 0, c: 6 },
    });
  });
});

describe("useLabyrinthGame — auto mode", () => {
  it("initializes board treasures pool when auto mode game is started", () => {
    const { result } = renderGame();

    act(() => {
      result.current.resetBoardToInitialPresets();
      result.current.handleRandomizeBoard();
      result.current.setGameMode("auto");
    });

    act(() => {
      result.current.handleStartGame();
    });

    expect(result.current.isGameStarted).toBe(true);
    expect(result.current.gameMode).toBe("auto");
    expect(result.current.remainingCoopTreasures.length).toBeGreaterThan(0);
    expect(result.current.coopObtainedTreasures).toEqual([]);
  });

  it("claims treasures in auto mode when executing a solution", () => {
    const { result } = renderGame();

    act(() => {
      result.current.resetBoardToInitialPresets();
      result.current.handleRandomizeBoard();
      result.current.setGameMode("auto");
    });

    act(() => {
      result.current.handleStartGame();
    });

    const initialRemaining = result.current.remainingCoopTreasures;
    const targetTreasureId = initialRemaining[0];

    // Find coordinate of the target treasure
    let targetPos = { r: 2, c: 0 };
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        if (result.current.grid[r][c]?.treasure?.id === targetTreasureId) {
          targetPos = { r, c };
        }
      }
    }

    act(() => {
      result.current.handleExecuteSolution({
        steps: [
          {
            arrowId: "row-1-left",
            rotation: 0,
            endPos: targetPos,
          },
        ],
        safetyScore: 50,
        algorithmScore: 50,
        scoreBreakdown: {
          reachabilityScore: 0,
          fixedSpaceBonus: 0,
          tileExitsBonus: 0,
          wrapPenalty: 0,
          walkBonus: 0,
          turnsPenalty: 0,
          totalScore: 50,
        },
        isFallback: false,
      });
    });

    expect(result.current.coopObtainedTreasures).toContain(targetTreasureId);
    expect(result.current.remainingCoopTreasures).not.toContain(targetTreasureId);
    expect(result.current.totalShifts).toBe(1);
  });
});

describe("useLabyrinthGame — resetAllDefaults and executeSolution pawn shifts", () => {
  it("resetAllDefaults removes the real autosave key", () => {
    const { result } = renderGame();
    window.localStorage.setItem("labyrinth_strategist_state", JSON.stringify({ board: [] }));
    window.localStorage.setItem("labyrinth_autosave", "stale");

    act(() => {
      result.current.resetAllDefaults();
    });

    const raw = window.localStorage.getItem("labyrinth_strategist_state");
    // Reset clears the previous save; the setup autosave then writes the fresh default board.
    expect(raw).not.toBe(JSON.stringify({ board: [] }));
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!);
    expect(parsed.board?.[0]?.[0]?.id).toBe("fixed_0_0");
    expect(window.localStorage.getItem("labyrinth_autosave")).toBe("stale");
  });

  it("handleExecuteSolution shifts and wraps other pawns on the slid row", () => {
    const { result } = renderGame();

    act(() => {
      result.current.resetBoardToInitialPresets();
      result.current.handleRandomizeBoard();
      result.current.setGameMode("standard");
    });

    act(() => {
      result.current.handleStartGame();
    });

    act(() => {
      result.current.setPawnPositions({
        ...result.current.pawnPositions,
        red: { r: 1, c: 2 },
        blue: { r: 1, c: 6 },
      });
    });

    act(() => {
      result.current.handleExecuteSolution({
        steps: [
          {
            arrowId: "row-1-left",
            rotation: 0,
            endPos: { r: 1, c: 4 },
          },
        ],
        safetyScore: 50,
        algorithmScore: 50,
        scoreBreakdown: {
          reachabilityScore: 0,
          fixedSpaceBonus: 0,
          tileExitsBonus: 0,
          wrapPenalty: 0,
          walkBonus: 0,
          turnsPenalty: 0,
          totalScore: 50,
        },
        isFallback: false,
      });
    });

    // Spare inserts at col 0 and pushes right: blue at (1,6) wraps to (1,0)
    expect(result.current.pawnPositions.blue).toEqual({ r: 1, c: 0 });
    expect(result.current.pawnPositions.red).toEqual({ r: 1, c: 4 });
  });

  it("switchToNextPawn advances from an explicit pawn after a coop color change", () => {
    const { result } = renderGame();

    act(() => {
      result.current.setActivePawn("red");
    });
    act(() => {
      result.current.switchToNextPawn("blue");
    });

    expect(result.current.activePawn).toBe("green");
  });
});

