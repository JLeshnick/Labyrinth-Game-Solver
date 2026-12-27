// Web Worker for Labyrinth Strategist Solver
// Offloads pathfinding and BFS iterations from the main React UI thread

import { solveAllHand, solveCoopStep } from "./solver";

self.onmessage = (e: MessageEvent) => {
  const {
    requestId,
    board,
    spareTile,
    pawnPos,
    pawnPositions,
    handCards,
    lastShiftArrowId,
    maxTurns,
    isCoop,
    activePawns,
    remainingTreasures,
  } = e.data;

  try {
    let solutions = [];
    if (isCoop) {
      solutions = solveCoopStep(
        board,
        spareTile,
        pawnPositions,
        activePawns,
        remainingTreasures,
        lastShiftArrowId,
        maxTurns
      );
    } else {
      solutions = solveAllHand(
        board,
        spareTile,
        pawnPos,
        handCards,
        lastShiftArrowId,
        maxTurns
      );
    }
    self.postMessage({ success: true, solutions, requestId });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    self.postMessage({ success: false, error: message, requestId });
  }
};
