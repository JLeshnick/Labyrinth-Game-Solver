import { describe, it, expect } from "vitest";
import { toSolverBoard, fromSolverGrid, fromSolverSpare, toSolverSpare } from "./solverAdapter";
import type { TileData } from "../types";
import { DEFAULT_PAWN_POSITIONS } from "../constants";

describe("solverAdapter", () => {
  it("represents empty cells as non-passable rather than vertical straights", () => {
    const grid: (TileData | null)[][] = Array.from({ length: 7 }, () => Array(7).fill(null));
    const board = toSolverBoard(grid, DEFAULT_PAWN_POSITIONS);
    expect(board[3][3].shape).toBe("");
    expect(board[0][0].pawns).toContain("red");
  });

  it("round-trips a spare tile", () => {
    const spare: TileData = {
      id: "spare",
      shape: "t-junction",
      rotation: 90,
      isFixed: false,
      treasure: { id: "bat", name: "Bat" },
    };
    const solverSpare = toSolverSpare(spare);
    const back = fromSolverSpare(solverSpare, "1");
    expect(back.shape).toBe("t-junction");
    expect(back.rotation).toBe(90);
    expect(back.treasure?.id).toBe("bat");
  });

  it("fromSolverGrid leaves empty solver cells empty", () => {
    const grid: (TileData | null)[][] = Array.from({ length: 7 }, () => Array(7).fill(null));
    const solverBoard = toSolverBoard(grid, DEFAULT_PAWN_POSITIONS);
    const next = fromSolverGrid(grid, solverBoard, () => "new");
    expect(next[2][2]).toBeNull();
  });
});
