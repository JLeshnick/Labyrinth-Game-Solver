import type { PawnPositions } from "../types";

export interface ShiftArrow {
  type: string;
  index: number;
  dir: string;
}

/** Move every pawn that sits on the slid row/column, wrapping off-board pawns to the opposite edge. */
export function shiftPawnPositions(
  positions: PawnPositions,
  arrow: ShiftArrow
): PawnPositions {
  const nextPositions: PawnPositions = { ...positions };

  Object.entries(positions).forEach(([color, pos]) => {
    let nr = pos.r;
    let nc = pos.c;
    if (arrow.type === "row" && arrow.index === pos.r) {
      nc =
        arrow.dir === "left"
          ? pos.c === 6
            ? 0
            : pos.c + 1
          : pos.c === 0
            ? 6
            : pos.c - 1;
    } else if (arrow.type === "col" && arrow.index === pos.c) {
      nr =
        arrow.dir === "top"
          ? pos.r === 6
            ? 0
            : pos.r + 1
          : pos.r === 0
            ? 6
            : pos.r - 1;
    }
    nextPositions[color] = { r: nr, c: nc };
  });

  return nextPositions;
}
