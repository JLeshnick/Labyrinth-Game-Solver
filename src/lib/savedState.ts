import type { AppGameState, Rotation, Shape, TileData } from "../types";

const SHAPES: Shape[] = ["corner", "straight", "t-junction"];
const ROTATIONS: Rotation[] = [0, 90, 180, 270];

function isTileLike(value: unknown): value is TileData {
  if (!value || typeof value !== "object") return false;
  const tile = value as Partial<TileData>;
  return (
    typeof tile.id === "string" &&
    SHAPES.includes(tile.shape as Shape) &&
    ROTATIONS.includes(tile.rotation as Rotation)
  );
}

function isBoard7x7(board: unknown): board is (TileData | null)[][] {
  if (!Array.isArray(board) || board.length !== 7) return false;
  return board.every(
    (row) =>
      Array.isArray(row) &&
      row.length === 7 &&
      row.every((cell) => cell === null || isTileLike(cell))
  );
}

/** Accept previously saved games while rejecting obviously corrupt autosave payloads. */
export function isHydratableAutosave(value: unknown): value is Partial<AppGameState> {
  if (!value || typeof value !== "object") return false;
  const saved = value as Partial<AppGameState>;
  if (saved.board !== undefined && Array.isArray(saved.board) && saved.board.length > 0 && !isBoard7x7(saved.board)) {
    return false;
  }
  if (saved.spareTile !== undefined && saved.spareTile !== null && !isTileLike(saved.spareTile)) {
    return false;
  }
  return true;
}
