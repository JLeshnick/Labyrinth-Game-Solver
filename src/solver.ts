/**
 * Labyrinth Strategist Solver
 * Contains the pure mathematical and search functions for grid connectivity,
 * board state shifts, BFS reachability, and multi-turn optimization.
 */

import type { ScoreBreakdown, SolverSolution, SolverSolutionStep } from "./types";
import { TREASURE_SHORT_NAMES } from "./constants";

export interface SolverTile {
  r?: number;
  c?: number;
  shape: string;
  dir: number;
  treasure?: string | null;
  isFixed?: boolean;
  pawns?: string[];
}

export type SolverBoard = SolverTile[][];

interface Coord {
  r: number;
  c: number;
}

type PathStep = SolverSolutionStep & {
  startPos?: Coord;
  minDistance?: number;
  reachableCount?: number;
  isFallback?: boolean;
  targetCoord?: Coord;
};

type InternalPath = PathStep[] & {
  cardId?: string;
  pawnColor?: string;
  isFallback?: boolean;
  safetyScore?: number;
  algorithmScore?: number;
  scoreBreakdown?: ScoreBreakdown;
  explanation?: { slide: string; walk: string; safety: string };
};

// Directions: 0 = North, 1 = East, 2 = South, 3 = West
export const DIRECTIONS = {
  NORTH: 0,
  EAST: 1,
  SOUTH: 2,
  WEST: 3
};

export const DELTAS = [
  { r: -1, c: 0 }, // 0: North
  { r: 0, c: 1 },  // 1: East
  { r: 1, c: 0 },  // 2: South
  { r: 0, c: -1 }  // 3: West
];

/**
 * Returns the open exits for a given tile type and rotation.
 * @param {string} shape - 'I' (straight), 'L' (corner), 'T' (junction)
 * @param {number} dir - rotation index (0 = 0°, 1 = 90°, 2 = 180°, 3 = 270°)
 * @returns {number[]} array of open directions (0-3)
 */
function spareRotationCount(spareTile: SolverTile) {
  return spareTile && spareTile.shape === 'I' ? 2 : 4;
}

export function getOpenDirections(shape: string, dir: number) {
  if (shape === 'I') {
    // Default vertical (connects North & South)
    return [(0 + dir) % 4, (2 + dir) % 4];
  } else if (shape === 'L') {
    // Default corner pointing North-East
    return [(0 + dir) % 4, (1 + dir) % 4];
  } else if (shape === 'T') {
    // Default T-junction pointing Left, Up, Right (West, North, East)
    return [(3 + dir) % 4, (0 + dir) % 4, (1 + dir) % 4];
  }
  return [];
}

/**
 * Checks if a connection exists from cell (r1, c1) to cell (r2, c2).
 */
export function areConnected(board: SolverBoard, r1: number, c1: number, r2: number, c2: number) {
  // Bound check
  if (r1 < 0 || r1 >= 7 || c1 < 0 || c1 >= 7 || r2 < 0 || r2 >= 7 || c2 < 0 || c2 >= 7) {
    return false;
  }
  
  const dr = r2 - r1;
  const dc = c2 - c1;
  
  // Adjacency check
  if (Math.abs(dr) + Math.abs(dc) !== 1) {
    return false;
  }
  
  const tileA = board[r1][c1];
  const tileB = board[r2][c2];
  if (!tileA || !tileB) return false;
  
  // Get movement direction from A to B
  let d = 0;
  if (dr === -1 && dc === 0) d = DIRECTIONS.NORTH;
  else if (dr === 0 && dc === 1) d = DIRECTIONS.EAST;
  else if (dr === 1 && dc === 0) d = DIRECTIONS.SOUTH;
  else if (dr === 0 && dc === -1) d = DIRECTIONS.WEST;
  
  const d_opp = (d + 2) % 4; // Opposing direction (from B to A)
  
  const openA = getOpenDirections(tileA.shape, tileA.dir);
  const openB = getOpenDirections(tileB.shape, tileB.dir);
  
  return openA.includes(d) && openB.includes(d_opp);
}

/**
 * Creates a deep clone of the board using fast nested loops.
 */
export function cloneBoard(board: SolverBoard): SolverBoard {
  const len = board.length;
  const nextBoard = new Array(len);
  for (let r = 0; r < len; r++) {
    const row = board[r];
    const rowLen = row.length;
    const nextRow = new Array(rowLen);
    for (let c = 0; c < rowLen; c++) {
      const tile = row[c];
      nextRow[c] = {
        r: tile.r,
        c: tile.c,
        shape: tile.shape,
        dir: tile.dir,
        treasure: tile.treasure,
        isFixed: tile.isFixed,
        pawns: tile.pawns ? [...tile.pawns] : []
      };
    }
    nextBoard[r] = nextRow;
  }
  return nextBoard;
}

/**
 * Helper to parse arrow ID strings like "row-1-left"
 */
export function parseArrowId(arrowId: string) {
  const parts = arrowId.split('-');
  return {
    type: parts[0],             // "row" or "col"
    index: parseInt(parts[1], 10), // 1, 3, or 5
    dir: parts[2]               // "left", "right", "top", "bottom"
  };
}

/**
 * Verifies if arrowId1 is the exact reverse action of arrowId2.
 */
export function isOppositeArrow(arrowId1: string | null, arrowId2: string | null) {
  if (!arrowId1 || !arrowId2) return false;
  const a1 = parseArrowId(arrowId1);
  const a2 = parseArrowId(arrowId2);
  
  if (a1.type !== a2.type || a1.index !== a2.index) return false;
  
  if (a1.dir === 'left' && a2.dir === 'right') return true;
  if (a1.dir === 'right' && a2.dir === 'left') return true;
  if (a1.dir === 'top' && a2.dir === 'bottom') return true;
  if (a1.dir === 'bottom' && a2.dir === 'top') return true;
  
  return false;
}

/**
 * Executes a maze shift on the board. Modifies board in place.
 * Returns the new spare tile that fell off.
 */
export function executeSlideInGrid(board: SolverBoard, spareTile: SolverTile, type: string, index: number, dir: string): { newSpare: SolverTile; fallenTile: SolverTile } {
  let fallenTile: SolverTile = { shape: "I", dir: 0, treasure: null, pawns: [] };
  
  if (type === 'row') {
    const r = index;
    if (dir === 'left') {
      // Shift right: spare inserts at (r,0), pushes out at (r,6)
      fallenTile = { ...board[r][6], shape: board[r][6].shape, dir: board[r][6].dir, pawns: [...(board[r][6].pawns || [])] };
      for (let c = 6; c > 0; c--) {
        board[r][c] = board[r][c - 1];
      }
      board[r][0] = { ...spareTile, pawns: [] };
      if (fallenTile.pawns && fallenTile.pawns.length > 0) {
        board[r][0].pawns = [...(board[r][0].pawns || []), ...fallenTile.pawns];
      }
    } else {
      // Shift left: spare inserts at (r,6), pushes out at (r,0)
      fallenTile = { ...board[r][0], shape: board[r][0].shape, dir: board[r][0].dir, pawns: [...(board[r][0].pawns || [])] };
      for (let c = 0; c < 6; c++) {
        board[r][c] = board[r][c + 1];
      }
      board[r][6] = { ...spareTile, pawns: [] };
      if (fallenTile.pawns && fallenTile.pawns.length > 0) {
        board[r][6].pawns = [...(board[r][6].pawns || []), ...fallenTile.pawns];
      }
    }
  } else if (type === 'col') {
    const c = index;
    if (dir === 'top') {
      // Shift down: spare inserts at (0,c), pushes out at (6,c)
      fallenTile = { ...board[6][c], shape: board[6][c].shape, dir: board[6][c].dir, pawns: [...(board[6][c].pawns || [])] };
      for (let r = 6; r > 0; r--) {
        board[r][c] = board[r - 1][c];
      }
      board[0][c] = { ...spareTile, pawns: [] };
      if (fallenTile.pawns && fallenTile.pawns.length > 0) {
        board[0][c].pawns = [...(board[0][c].pawns || []), ...(fallenTile.pawns || [])];
      }
    } else {
      // Shift up: spare inserts at (6,c), pushes out at (0,c)
      fallenTile = { ...board[0][c], shape: board[0][c].shape, dir: board[0][c].dir, pawns: [...(board[0][c].pawns || [])] };
      for (let r = 0; r < 6; r++) {
        board[r][c] = board[r + 1][c];
      }
      board[6][c] = { ...spareTile, pawns: [] };
      if (fallenTile.pawns && fallenTile.pawns.length > 0) {
        board[6][c].pawns = [...(board[6][c].pawns || []), ...(fallenTile.pawns || [])];
      }
    }
  }
  
  // Clone fallen tile to create the new spare, and strip pawns
  const newSpare = {
    ...fallenTile,
    pawns: [],
    isFixed: false
  };
  
  return {
    newSpare: newSpare,
    fallenTile: fallenTile
  };
}

/**
 * Standard BFS to find all reachable cells from a start position.
 */
export function getReachableCells(board: SolverBoard, sr: number, sc: number) {
  const queue = [{ r: sr, c: sc }];
  const visited = new Set();
  visited.add(`${sr},${sc}`);
  const parentMap: Record<string, Coord> = {};
  
  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const r = curr.r;
    const c = curr.c;
    
    for (let d = 0; d < 4; d++) {
      const delta = DELTAS[d];
      const nr = r + delta.r;
      const nc = c + delta.c;
      
      if (nr >= 0 && nr < 7 && nc >= 0 && nc < 7) {
        const key = `${nr},${nc}`;
        if (!visited.has(key)) {
          if (areConnected(board, r, c, nr, nc)) {
            visited.add(key);
            queue.push({ r: nr, c: nc });
            parentMap[key] = { r, c };
          }
        }
      }
    }
  }
  
  return {
    cells: queue,
    parentMap: parentMap
  };
}

/**
 * Reconstructs the grid traversal path.
 */
function reconstructPath(parentMap: Record<string, Coord>, target: Coord) {
  const path: Coord[] = [];
  let curr: Coord | undefined = target;
  while (curr) {
    path.push({ r: curr.r, c: curr.c });
    const key: string = `${curr.r},${curr.c}`;
    curr = parentMap[key];
  }
  return path.reverse();
}

/**
 * Hashes the configurations of all movable tiles plus the spare tile efficiently.
 */
export function hashBoard(board: SolverBoard, spareTile: SolverTile) {
  const parts: (string | number)[] = [];
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      const t = board[r][c];
      if (!t.isFixed) {
        parts.push(t.shape, t.dir, t.treasure || '');
      }
    }
  }
  parts.push('|', spareTile.shape, spareTile.dir, spareTile.treasure || '');
  return parts.join('');
}

const HOME_POSITIONS: Record<string, Coord> = {
  red:    { r: 0, c: 0 },
  blue:   { r: 6, c: 6 },
  green:  { r: 6, c: 0 },
  yellow: { r: 0, c: 6 }
};

/**
 * Searches for paths to the target treasure.
 * Performs a BFS search over the possible board shift options.
 * Returns an array of paths, where each path is a list of steps.
 */
function solveLabyrinth(board: SolverBoard, spareTile: SolverTile, startPawnPos: Coord, targetTreasure: string, lastShiftArrowId: string | null = null, maxTurns = 3) {
  const solutions: InternalPath[] = [];
  const queue: Array<{
    board: SolverBoard;
    spareTile: SolverTile;
    pawnPos: Coord;
    path: PathStep[];
    lastShift: string;
  }> = [];
  const visited = new Set();
  
  const ARROWS = [
    'row-1-left', 'row-1-right', 'row-3-left', 'row-3-right', 'row-5-left', 'row-5-right',
    'col-1-top', 'col-1-bottom', 'col-3-top', 'col-3-bottom', 'col-5-top', 'col-5-bottom'
  ];
  
  // First Turn Exploration
  for (const arrowId of ARROWS) {
    if (lastShiftArrowId && isOppositeArrow(arrowId, lastShiftArrowId)) {
      continue; // Skip immediate reversal
    }
    
    const { type, index, dir } = parseArrowId(arrowId);
    
    for (let rot = 0; rot < spareRotationCount(spareTile); rot++) {
      const nextBoard = cloneBoard(board);
      const rotatedSpare = { ...spareTile, dir: rot };
      
      const slideResult = executeSlideInGrid(nextBoard, rotatedSpare, type, index, dir);
      const nextSpare = slideResult.newSpare;
      
      // Update active pawn coordinate due to slide
      let newPawnPos = { ...startPawnPos };
      if (type === 'row' && index === startPawnPos.r) {
        if (dir === 'left') newPawnPos.c = (startPawnPos.c === 6) ? 0 : startPawnPos.c + 1;
        else newPawnPos.c = (startPawnPos.c === 0) ? 6 : startPawnPos.c - 1;
      } else if (type === 'col' && index === startPawnPos.c) {
        if (dir === 'top') newPawnPos.r = (startPawnPos.r === 6) ? 0 : startPawnPos.r + 1;
        else newPawnPos.r = (startPawnPos.r === 0) ? 6 : startPawnPos.r - 1;
      }
      
      const reach = getReachableCells(nextBoard, newPawnPos.r, newPawnPos.c);
      
      const targetCell = reach.cells.find(cell => {
          if (targetTreasure && targetTreasure.startsWith("home_")) {
            const color = targetTreasure.substring(5);
            const home = HOME_POSITIONS[color];
            return home && cell.r === home.r && cell.c === home.c;
          }
          if (targetTreasure && (targetTreasure.startsWith("coord:") || targetTreasure.startsWith("empty:"))) {
            const prefixLen = targetTreasure.indexOf(":") + 1;
            const [r, c] = targetTreasure.substring(prefixLen).split(",").map(Number);
            const tile = nextBoard[cell.r][cell.c];
            if (!(tile && tile.r === r && tile.c === c)) return false;

            if (targetTreasure.startsWith("empty:")) {
              let degree = 0;
              for (const delta of DELTAS) {
                const nr = cell.r + delta.r;
                const nc = cell.c + delta.c;
                if (nr >= 0 && nr < 7 && nc >= 0 && nc < 7) {
                  if (areConnected(nextBoard, cell.r, cell.c, nr, nc)) {
                    degree++;
                  }
                }
              }
              if (degree > 1) return false;
            }
            return true;
          }
          return nextBoard[cell.r][cell.c].treasure === targetTreasure;
        });
      if (targetTreasure === "__ALL_EMPTY__") {
        for (const cell of reach.cells) {
          let degree = 0;
          for (const delta of DELTAS) {
            const nr = cell.r + delta.r;
            const nc = cell.c + delta.c;
            if (nr >= 0 && nr < 7 && nc >= 0 && nc < 7) {
              if (areConnected(nextBoard, cell.r, cell.c, nr, nc)) {
                degree++;
              }
            }
          }
          if (degree <= 1 && !nextBoard[cell.r][cell.c].treasure) {
            const tile = nextBoard[cell.r][cell.c];
            if (tile && tile.r !== undefined && tile.c !== undefined) {
              solutions.push([
                {
                  arrowId: arrowId,
                  rotation: rot,
                  pawnPath: reconstructPath(reach.parentMap, cell),
                  startPos: { ...newPawnPos },
                  endPos: { r: cell.r, c: cell.c },
                  targetCoord: { r: tile.r, c: tile.c }
                }
              ]);
            }
          }
        }
      } else if (targetCell) {
        solutions.push([
          {
            arrowId: arrowId,
            rotation: rot,
            pawnPath: reconstructPath(reach.parentMap, targetCell),
            startPos: { ...newPawnPos },
            endPos: { r: targetCell.r, c: targetCell.c }
          }
        ]);
      }
      
      // Enqueue states for Turn 2+
      if (maxTurns > 1 && targetTreasure !== "__ALL_EMPTY__" && solutions.length === 0) {
        const boardHash = hashBoard(nextBoard, nextSpare);
        for (const cell of reach.cells) {
          const stateKey = `${boardHash}|${cell.r},${cell.c}|${arrowId}`;
          if (!visited.has(stateKey)) {
            visited.add(stateKey);
            queue.push({
              board: nextBoard,
              spareTile: nextSpare,
              pawnPos: { r: cell.r, c: cell.c },
              path: [
                {
                  arrowId: arrowId,
                  rotation: rot,
                  pawnPath: reconstructPath(reach.parentMap, cell),
                  startPos: { ...newPawnPos },
                  endPos: { r: cell.r, c: cell.c }
                }
              ],
              lastShift: arrowId
            });
          }
        }
      }
    }
  }
  
  // If we already have 1-turn solutions, return them
  if (solutions.length > 0) {
    return solutions;
  }
  
  // Depth-based BFS for multi-turn paths
  let head = 0;
  while (head < queue.length) {
    const currNode = queue[head++];
    const currentTurns = currNode.path.length;
    
    if (currentTurns >= maxTurns) {
      continue;
    }
    
    for (const arrowId of ARROWS) {
      if (isOppositeArrow(arrowId, currNode.lastShift)) {
        continue;
      }
      
      const { type, index, dir } = parseArrowId(arrowId);
      
      for (let rot = 0; rot < spareRotationCount(currNode.spareTile); rot++) {
        const nextBoard = cloneBoard(currNode.board);
        const rotatedSpare = { ...currNode.spareTile, dir: rot };
        
        const slideResult = executeSlideInGrid(nextBoard, rotatedSpare, type, index, dir);
        const nextSpare = slideResult.newSpare;
        
        // Update active pawn coordinate
        let newPawnPos = { ...currNode.pawnPos };
        if (type === 'row' && index === currNode.pawnPos.r) {
          if (dir === 'left') newPawnPos.c = (currNode.pawnPos.c === 6) ? 0 : currNode.pawnPos.c + 1;
          else newPawnPos.c = (currNode.pawnPos.c === 0) ? 6 : currNode.pawnPos.c - 1;
        } else if (type === 'col' && index === currNode.pawnPos.c) {
          if (dir === 'top') newPawnPos.r = (currNode.pawnPos.r === 6) ? 0 : currNode.pawnPos.r + 1;
          else newPawnPos.r = (currNode.pawnPos.r === 0) ? 6 : currNode.pawnPos.r - 1;
        }
        
        const reach = getReachableCells(nextBoard, newPawnPos.r, newPawnPos.c);
        
        const targetCell = reach.cells.find(cell => {
          if (targetTreasure && targetTreasure.startsWith("home_")) {
            const color = targetTreasure.substring(5);
            const home = HOME_POSITIONS[color];
            return home && cell.r === home.r && cell.c === home.c;
          }
          if (targetTreasure && (targetTreasure.startsWith("coord:") || targetTreasure.startsWith("empty:"))) {
            const prefixLen = targetTreasure.indexOf(":") + 1;
            const [r, c] = targetTreasure.substring(prefixLen).split(",").map(Number);
            const tile = nextBoard[cell.r][cell.c];
            if (!(tile && tile.r === r && tile.c === c)) return false;

            if (targetTreasure.startsWith("empty:")) {
              let degree = 0;
              for (const delta of DELTAS) {
                const nr = cell.r + delta.r;
                const nc = cell.c + delta.c;
                if (nr >= 0 && nr < 7 && nc >= 0 && nc < 7) {
                  if (areConnected(nextBoard, cell.r, cell.c, nr, nc)) {
                    degree++;
                  }
                }
              }
              if (degree > 1) return false;
            }
            return true;
          }
          return nextBoard[cell.r][cell.c].treasure === targetTreasure;
        });
        if (targetCell) {
          const pathSteps = [
            ...currNode.path,
            {
              arrowId: arrowId,
              rotation: rot,
              pawnPath: reconstructPath(reach.parentMap, targetCell),
              startPos: { ...newPawnPos },
              endPos: { r: targetCell.r, c: targetCell.c }
            }
          ];
          solutions.push(pathSteps);
        }
        
        // Continue queueing if we are below maxTurns - 1
        if (currentTurns + 1 < maxTurns && solutions.length === 0) {
          const boardHash = hashBoard(nextBoard, nextSpare);
          for (const cell of reach.cells) {
            const stateKey = `${boardHash}|${cell.r},${cell.c}|${arrowId}`;
            if (!visited.has(stateKey)) {
              visited.add(stateKey);
              queue.push({
                board: nextBoard,
                spareTile: nextSpare,
                pawnPos: { r: cell.r, c: cell.c },
                path: [
                  ...currNode.path,
                  {
                    arrowId: arrowId,
                    rotation: rot,
                    pawnPath: reconstructPath(reach.parentMap, cell),
                    startPos: { ...newPawnPos },
                    endPos: { r: cell.r, c: cell.c }
                  }
                ],
                lastShift: arrowId
              });
            }
          }
        }
      }
    }
    
    // Stop early once we finish exploring the current shortest turn-depth level that has solutions
    if (solutions.length > 0 && queue[head] && queue[head].path.length > currentTurns) {
      break;
    }
  }
  
  return solutions;
}

/**
 * Calculates a fallback recommendation when no path to the target is found.
 * Ranks moves by:
 * 1. Physical proximity to target tile (if target exists on board)
 * 2. Number of reachable tiles (freedom of movement)
 */
function getFallbackSuggestions(board: SolverBoard, spareTile: SolverTile, startPawnPos: Coord, targetTreasure: string, lastShiftArrowId: string | null = null) {
  const suggestions: Array<PathStep & { minDistance: number; reachableCount: number }> = [];
  const ARROWS = [
    'row-1-left', 'row-1-right', 'row-3-left', 'row-3-right', 'row-5-left', 'row-5-right',
    'col-1-top', 'col-1-bottom', 'col-3-top', 'col-3-bottom', 'col-5-top', 'col-5-bottom'
  ];

  for (const arrowId of ARROWS) {
    if (lastShiftArrowId && isOppositeArrow(arrowId, lastShiftArrowId)) {
      continue;
    }
    
    const { type, index, dir } = parseArrowId(arrowId);
    
    for (let rot = 0; rot < spareRotationCount(spareTile); rot++) {
      const nextBoard = cloneBoard(board);
      const rotatedSpare = { ...spareTile, dir: rot };
      
      executeSlideInGrid(nextBoard, rotatedSpare, type, index, dir);
      
      // Find current pawn position after slide
      let newPawnPos = { ...startPawnPos };
      if (type === 'row' && index === startPawnPos.r) {
        if (dir === 'left') newPawnPos.c = (startPawnPos.c === 6) ? 0 : startPawnPos.c + 1;
        else newPawnPos.c = (startPawnPos.c === 0) ? 6 : startPawnPos.c - 1;
      } else if (type === 'col' && index === startPawnPos.c) {
        if (dir === 'top') newPawnPos.r = (startPawnPos.r === 6) ? 0 : startPawnPos.r + 1;
        else newPawnPos.r = (startPawnPos.r === 0) ? 6 : startPawnPos.r - 1;
      }
      
      const reach = getReachableCells(nextBoard, newPawnPos.r, newPawnPos.c);
      
      // Locate target treasure on the new board
      let targetPos = null;
      if (targetTreasure && targetTreasure.startsWith("home_")) {
        const color = targetTreasure.substring(5);
        targetPos = HOME_POSITIONS[color] || null;
      } else {
        if (targetTreasure && (targetTreasure.startsWith("coord:") || targetTreasure.startsWith("empty:"))) {
        const prefixLen = targetTreasure.indexOf(":") + 1;
        const [r, c] = targetTreasure.substring(prefixLen).split(",").map(Number);
        targetPos = { r, c };
      } else {
        for (let r = 0; r < 7; r++) {
          for (let c = 0; c < 7; c++) {
            if (nextBoard[r][c].treasure === targetTreasure) {
              targetPos = { r, c };
              break;
            }
          }
        }
      }
      }
      
      // Calculate min distance from any reachable cell to target
      let minDistance = 999;
      let closestPawnPos = null;
      let closestPawnPath: Coord[] = [];
      
      if (targetPos) {
        for (const cell of reach.cells) {
          const dist = Math.abs(cell.r - targetPos.r) + Math.abs(cell.c - targetPos.c);
          if (dist < minDistance) {
            minDistance = dist;
            closestPawnPos = cell;
          }
        }
        if (closestPawnPos) {
          closestPawnPath = reconstructPath(reach.parentMap, closestPawnPos);
        }
      } else {
        // Target is not on board (must be on the spare tile)
        minDistance = 999; // Set distance high
        closestPawnPos = newPawnPos;
        closestPawnPath = [newPawnPos];
      }
      
      suggestions.push({
        arrowId: arrowId,
        rotation: rot,
        pawnPath: closestPawnPath,
        startPos: { ...newPawnPos },
        endPos: closestPawnPos || newPawnPos,
        minDistance: minDistance,
        reachableCount: reach.cells.length
      });
    }
  }
  
  // Sort suggestions: closest distance first, then most reachable cells as a tie breaker
  suggestions.sort((a, b) => {
    if (a.minDistance !== b.minDistance) {
      return a.minDistance - b.minDistance;
    }
    return b.reachableCount - a.reachableCount;
  });
  
  return suggestions.slice(0, 5).map(s => [
    {
      arrowId: s.arrowId,
      rotation: s.rotation,
      pawnPath: s.pawnPath,
      startPos: s.startPos,
      endPos: s.endPos,
      isFallback: true,
      minDistance: s.minDistance,
      reachableCount: s.reachableCount
    }
  ]);
}

function generateActionExplanation(_board: SolverBoard, _spareTile: SolverTile, path: InternalPath) {
  if (path.length === 0) return { slide: "", walk: "", safety: "" };
  const step1 = path[0];
  const { type, index, dir } = parseArrowId(step1.arrowId);
  const targetId = path.cardId;
  let targetName = "Target";
  if (targetId === "__ALL_EMPTY__") {
    targetName = `empty cell (${path[path.length - 1].endPos.r}, ${path[path.length - 1].endPos.c})`;
  } else if (targetId && (targetId.startsWith("coord:") || targetId.startsWith("empty:"))) {
    const prefixLen = targetId.indexOf(":") + 1;
    const [r, c] = targetId.substring(prefixLen).split(",");
    targetName = targetId.startsWith("empty:") ? `empty cell (${r}, ${c})` : `cell (${r}, ${c})`;
  } else if (targetId && targetId.startsWith("home_")) {
    targetName = "Home Corner";
  } else {
    targetName = (targetId && TREASURE_SHORT_NAMES[targetId]) || "Target";
  }
  
  const insertFrom = dir === 'left' ? 'Left' : dir === 'right' ? 'Right' : dir === 'top' ? 'Top' : 'Bottom';
  const label = type === 'row' ? `Row ${index + 1}` : `Column ${index + 1}`;
  const rotDegrees = step1.rotation * 90;
  
  const slideDesc = `Rotate spare to ${rotDegrees}° and slide into ${insertFrom} of ${label}`;
  
  let walkDesc = "";
  if (path.isFallback) {
    const endPos = step1.endPos;
    const finalDist = path[path.length - 1].minDistance;
    walkDesc = `Walks to (${endPos.r}, ${endPos.c}) getting you within ${finalDist} spaces of ${targetName}`;
  } else {
    if (path.length === 1) {
      walkDesc = `Walks ${(step1.pawnPath?.length ?? 1) - 1} spaces to land directly on ${targetName}!`;
    } else {
      walkDesc = `Prepares a route that reaches ${targetName} in ${path.length} turns`;
    }
  }

  // Safety explanation
  const safety = path.safetyScore ?? 0;
  let safetyDesc = `${safety}% (`;
  if (safety >= 75) {
    safetyDesc += "Highly secure, ";
  } else if (safety >= 45) {
    safetyDesc += "Moderate safety, ";
  } else {
    safetyDesc += "Vulnerable, ";
  }

  const isFixed = step1.endPos.r % 2 === 0 && step1.endPos.c % 2 === 0;
  if (isFixed) {
    safetyDesc += "lands on a fixed tile immune to shifts)";
  } else {
    safetyDesc += "lands on a movable tile)";
  }

  return {
    slide: slideDesc,
    walk: walkDesc,
    safety: safetyDesc
  };
}

function calculateSafetyScore(board: SolverBoard, spareTile: SolverTile, pawnPos: Coord, playerShiftArrowId: string | null = null) {
  const ARROWS = [
    'row-1-left', 'row-1-right', 'row-3-left', 'row-3-right', 'row-5-left', 'row-5-right',
    'col-1-top', 'col-1-bottom', 'col-3-top', 'col-3-bottom', 'col-5-top', 'col-5-bottom'
  ];
  
  let totalReachable = 0;
  let count = 0;
  let wrapsCount = 0;
  
  for (const arrowId of ARROWS) {
    if (playerShiftArrowId && isOppositeArrow(arrowId, playerShiftArrowId)) {
      continue; // Opponent cannot reverse the player's shift immediately
    }
    
    const { type, index, dir } = parseArrowId(arrowId);
    for (let rot = 0; rot < spareRotationCount(spareTile); rot++) {
      const nextBoard = cloneBoard(board);
      const rotatedSpare = { ...spareTile, dir: rot };
      
      executeSlideInGrid(nextBoard, rotatedSpare, type, index, dir);

      let newPawnPos = { ...pawnPos };
      let wrapped = false;
      if (type === 'row' && index === pawnPos.r) {
        if (dir === 'left') {
          if (pawnPos.c === 6) wrapped = true;
          newPawnPos.c = (pawnPos.c === 6) ? 0 : pawnPos.c + 1;
        } else {
          if (pawnPos.c === 0) wrapped = true;
          newPawnPos.c = (pawnPos.c === 0) ? 6 : pawnPos.c - 1;
        }
      } else if (type === 'col' && index === pawnPos.c) {
        if (dir === 'top') {
          if (pawnPos.r === 6) wrapped = true;
          newPawnPos.r = (pawnPos.r === 6) ? 0 : pawnPos.r + 1;
        } else {
          if (pawnPos.r === 0) wrapped = true;
          newPawnPos.r = (pawnPos.r === 0) ? 6 : pawnPos.r - 1;
        }
      }
      
      if (wrapped) {
        wrapsCount++;
      }
      
      const reach = getReachableCells(nextBoard, newPawnPos.r, newPawnPos.c);
      totalReachable += reach.cells.length;
      count++;
    }
  }
  
  const average = totalReachable / count;
  // Heuristic 1: Reachability size (up to 50 points)
  const reachabilityScore = Math.min(50, Math.round((average / 15) * 50));
  
  // Heuristic 2: Fixed space bonus (15 points)
  const isFixedSpace = pawnPos.r % 2 === 0 && pawnPos.c % 2 === 0;
  const fixedSpaceBonus = isFixedSpace ? 15 : 0;
  
  // Heuristic 3: Exits of the landing tile (10-15 points)
  const landingTile = board[pawnPos.r]?.[pawnPos.c];
  let exits = 2;
  if (landingTile) {
    if (landingTile.shape === 'T') exits = 3;
    else if (landingTile.shape === 'I' || landingTile.shape === 'L') exits = 2;
  }
  const tileExitsBonus = (exits === 3) ? 15 : 10;
  
  // Heuristic 4: Wrap penalty (up to 10 points deducted)
  const wrapRate = wrapsCount / count;
  const wrapPenalty = Math.round(wrapRate * 10);
  
  let score = reachabilityScore + fixedSpaceBonus + tileExitsBonus - wrapPenalty;
  
  const totalScore = Math.max(0, Math.min(100, score));
  
  return {
    safetyScore: totalScore,
    scoreBreakdown: {
      reachabilityScore,
      fixedSpaceBonus,
      tileExitsBonus,
      wrapPenalty,
      walkBonus: 0,
      turnsPenalty: 0,
      totalScore
    }
  };
}

/**
 * Calculates full algorithm score for a solution path incorporating turn count, walk distance, and positional safety.
 */
function calculateAlgorithmScore(path: InternalPath, safetyRes: { safetyScore: number; scoreBreakdown: ScoreBreakdown }) {
  const breakdown = { ...(safetyRes.scoreBreakdown || {}) };
  const numTurns = path.length;
  
  // Penalty for extra turns needed: 0 penalty for 1 turn, -15 per extra turn
  const turnsPenalty = (numTurns - 1) * 15;
  breakdown.turnsPenalty = turnsPenalty;
  
  // Bonus for concise walk paths: up to 10 bonus points for short walks
  let walkDist = 0;
  for (const step of path) {
    if (step.pawnPath) walkDist += Math.max(0, step.pawnPath.length - 1);
  }
  const walkBonus = Math.max(0, 10 - walkDist);
  breakdown.walkBonus = walkBonus;
  
  let total = (breakdown.reachabilityScore || 0) + 
              (breakdown.fixedSpaceBonus || 0) + 
              (breakdown.tileExitsBonus || 0) + 
              walkBonus - 
              (breakdown.wrapPenalty || 0) - 
              turnsPenalty;
              
  breakdown.totalScore = Math.max(0, Math.min(100, total));
  return {
    algorithmScore: breakdown.totalScore,
    scoreBreakdown: breakdown
  };
}

/**
 * Normalizes rotation for straight pieces (shape 'I').
 * For straight pieces: 0° and 180° are identical, as are 90° and 270°.
 * Returns the normalized rotation (0 or 1 for straight pieces, 0-3 for others).
 */
function getNormalizedRotation(shape: string, rotation: number) {
  if (shape === 'I') {
    // For straight pieces, only 0 and 1 matter (vertical vs horizontal)
    return rotation % 2;
  }
  return rotation;
}

function scoreSolutionPath(path: InternalPath, board: SolverBoard, spareTile: SolverTile, safetyCache: Map<string, { safetyScore: number; scoreBreakdown: ScoreBreakdown }>) {
  path.isFallback = path.isFallback || false;
  if (path.length > 0) {
    const step1 = path[0];
    const normalizedRot = getNormalizedRotation(spareTile.shape, step1.rotation);
    const cacheKey = `${step1.arrowId}-${normalizedRot}-${step1.endPos.r},${step1.endPos.c}`;
    let safetyRes = safetyCache.get(cacheKey);
    if (!safetyRes) {
      const { type, index, dir } = parseArrowId(step1.arrowId);
      const tempBoard = cloneBoard(board);
      const tempSpare = { ...spareTile, dir: step1.rotation };
      const slideResult = executeSlideInGrid(tempBoard, tempSpare, type, index, dir);
      safetyRes = calculateSafetyScore(tempBoard, slideResult.newSpare, step1.endPos, step1.arrowId);
      safetyCache.set(cacheKey, safetyRes);
    }
    const algRes = calculateAlgorithmScore(path, safetyRes);
    path.safetyScore = safetyRes.safetyScore;
    path.algorithmScore = algRes.algorithmScore;
    path.scoreBreakdown = algRes.scoreBreakdown;
  } else {
    path.safetyScore = 100;
    path.algorithmScore = 100;
    path.scoreBreakdown = {
      reachabilityScore: 50,
      fixedSpaceBonus: 15,
      tileExitsBonus: 15,
      wrapPenalty: 0,
      walkBonus: 10,
      turnsPenalty: 0,
      totalScore: 100
    };
  }
}

function wrapSolution(path: InternalPath): SolverSolution {
  return {
    steps: [...path],
    cardId: path.cardId,
    pawnColor: path.pawnColor,
    safetyScore: path.safetyScore ?? 0,
    algorithmScore: path.algorithmScore ?? path.safetyScore ?? 0,
    scoreBreakdown: path.scoreBreakdown ?? {
      reachabilityScore: 0,
      fixedSpaceBonus: 0,
      tileExitsBonus: 0,
      wrapPenalty: 0,
      walkBonus: 0,
      turnsPenalty: 0,
      totalScore: 0,
    },
    explanation: path.explanation,
    isFallback: !!path.isFallback,
  };
}

export function solveAllHand(board: SolverBoard, spareTile: SolverTile, startPawnPos: Coord, handCards: string[], lastShiftArrowId: string | null = null, maxTurns = 3): SolverSolution[] {
   let allPaths: InternalPath[] = [];
   const safetyCache = new Map<string, { safetyScore: number; scoreBreakdown: ScoreBreakdown }>();
   
   if (!handCards || handCards.length === 0) {
     return [];
   }
   
   for (const cardId of handCards) {
     let paths: InternalPath[] = solveLabyrinth(board, spareTile, startPawnPos, cardId, lastShiftArrowId, maxTurns) as InternalPath[];
     let isFallback = false;
     
     if (paths.length === 0) {
       paths = getFallbackSuggestions(board, spareTile, startPawnPos, cardId, lastShiftArrowId) as unknown as InternalPath[];
       isFallback = true;
     }
     
     for (const path of paths) {
       path.cardId = cardId;
       path.isFallback = isFallback;
       scoreSolutionPath(path, board, spareTile, safetyCache);
     }
     
     allPaths.push(...paths);
   }
   
   // Sort aggregated solutions across all hand cards
   allPaths.sort((a, b) => {
     if (a.isFallback !== b.isFallback) {
       return a.isFallback ? 1 : -1;
     }
     
     if (a.length !== b.length) {
       return a.length - b.length;
     }
     
     if (a.isFallback && b.isFallback) {
       const aDist = a[a.length - 1].minDistance ?? 0;
       const bDist = b[b.length - 1].minDistance ?? 0;
       if (aDist !== bDist) {
         return aDist - bDist;
       }
     }

     // Prioritize avoiding trapped/dead ends on the 0–100 safety scale
     const aTrapped = (a.safetyScore ?? 0) <= 20;
     const bTrapped = (b.safetyScore ?? 0) <= 20;
     if (aTrapped !== bTrapped) {
       return aTrapped ? 1 : -1;
     }

     // Prioritize fewer walk spaces (more direct)
     const getWalkDist = (p: InternalPath) => {
       let d = 0;
       for (const step of p) {
         if (step.pawnPath) d += step.pawnPath.length - 1;
       }
       return d;
     };
     const aWalk = getWalkDist(a);
     const bWalk = getWalkDist(b);
     if (aWalk !== bWalk) {
       return aWalk - bWalk;
     }
     
     return (b.safetyScore ?? 0) - (a.safetyScore ?? 0);
   });
   
   // Deduplicate sorted suggestions by keeping only the best suggestion for each unique first-turn action
   // For straight pieces, normalize rotation since 0°/180° and 90°/270° are identical
   const uniquePaths = [];
   const seenAction = new Set();
   for (const path of allPaths) {
     if (path.length > 0) {
       const step1 = path[0];
       const normalizedRot = getNormalizedRotation(spareTile.shape, step1.rotation);
       // For __ALL_EMPTY__, we want to return all possible empty cells, so include the target tile coordinates in the deduplication key
       const actionKey = path.cardId === "__ALL_EMPTY__" 
         ? `${step1.arrowId}-${normalizedRot}-${step1.targetCoord?.r}-${step1.targetCoord?.c}`
         : `${step1.arrowId}-${normalizedRot}`;
       if (!seenAction.has(actionKey)) {
         seenAction.add(actionKey);
         uniquePaths.push(path);
       }
     }
   }
  
  // Generate natural language explanations for top suggestions
  for (const path of uniquePaths) {
    if (path.length > 0) {
      path.explanation = generateActionExplanation(board, spareTile, path);
    }
  }
  
  return uniquePaths.map(wrapSolution);
}

// ── Multi-card sequence optimizer ─────────────────────────────────────────────

function findTreasurePos(board: SolverBoard, treasureId: string) {
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      if (board[r][c] && board[r][c].treasure === treasureId) return { r, c };
    }
  }
  return null;
}

/**
 * Compatibility wrapper: hand-card suggestions are ranked globally by solveAllHand.
 */
export function solveAllHandOrdered(board: SolverBoard, spareTile: SolverTile, startPawnPos: Coord, handCards: string[], lastShiftArrowId: string | null = null, maxTurns = 3): SolverSolution[] {
  // solveAllHand already searches every card and ranks globally. The previous
  // permutation pass recomputed 1-turn BFS up to 24 times and then discarded
  // the chosen order, so the extra work never affected the returned suggestions.
  return solveAllHand(board, spareTile, startPawnPos, handCards, lastShiftArrowId, maxTurns);
}

/**
 * Cooperative multi-pawn solver step.
 * Finds the single best action (slide + walk) among all active pawns and remaining treasures.
 * If all treasures are collected, plans the route home for each pawn.
 */
export function solveCoopStep(board: SolverBoard, spareTile: SolverTile, pawnPositions: Record<string, Coord>, activePawns: string[], remainingTreasures: string[], lastShiftArrowId: string | null = null, maxTurns = 3): SolverSolution[] {
  if (!activePawns || activePawns.length === 0) return [];

  let pawnTargets = [];
  // If a target card is explicitly selected, only search for that specific target
  if (remainingTreasures && remainingTreasures.length === 1 && remainingTreasures[0] !== "custom_target" && !remainingTreasures[0].startsWith("home_")) {
    const selectedTid = remainingTreasures[0];
    for (const pawn of activePawns) {
      if (pawnPositions[pawn]) {
        pawnTargets.push({ pawn, target: selectedTid });
      }
    }
  } else if (!remainingTreasures || remainingTreasures.length === 0) {
    // Phase 2: Get all pawns home
    for (const pawn of activePawns) {
      const home = HOME_POSITIONS[pawn];
      const pPos = pawnPositions[pawn];
      if (pPos && home && (pPos.r !== home.r || pPos.c !== home.c)) {
        pawnTargets.push({ pawn, target: `home_${pawn}` });
      }
    }
  } else {
    // Phase 1: Collect remaining treasures
    for (const pawn of activePawns) {
      const pPos = pawnPositions[pawn];
      if (!pPos) continue;

      const treasuresWithDist = remainingTreasures.map(tid => {
        const tPos = findTreasurePos(board, tid);
        const dist = tPos ? (Math.abs(pPos.r - tPos.r) + Math.abs(pPos.c - tPos.c)) : 8;
        return { id: tid, dist };
      });

      // Sort by distance and only search top 3 closest treasures to keep performance high
      treasuresWithDist.sort((a, b) => a.dist - b.dist);
      const topTreasures = treasuresWithDist.slice(0, 3).map(x => x.id);

      for (const tid of topTreasures) {
        pawnTargets.push({ pawn, target: tid });
      }
    }
  }

  if (pawnTargets.length === 0) {
    // Everything collected and all active pawns are home!
    return [];
  }

  const allCandidates: InternalPath[] = [];
  const safetyCache = new Map<string, { safetyScore: number; scoreBreakdown: ScoreBreakdown }>();

  for (const { pawn, target } of pawnTargets) {
    const pawnPos = pawnPositions[pawn];
    if (!pawnPos) continue;

    // Try standard BFS search (direct paths)
    let paths: InternalPath[] = solveLabyrinth(board, spareTile, pawnPos, target, lastShiftArrowId, maxTurns) as InternalPath[];
    let isFallback = false;

    if (paths.length === 0) {
      // If no direct paths, get fallback proximity recommendations
      paths = getFallbackSuggestions(board, spareTile, pawnPos, target, lastShiftArrowId) as unknown as InternalPath[];
      isFallback = true;
    }

    for (const path of paths) {
      path.cardId = target;
      path.pawnColor = pawn;
      path.isFallback = isFallback;
      scoreSolutionPath(path, board, spareTile, safetyCache);
    }

    allCandidates.push(...paths);
  }

  // Sort candidates globally
  allCandidates.sort((a, b) => {
    // 1. Direct solutions before fallbacks
    if (a.isFallback !== b.isFallback) {
      return a.isFallback ? 1 : -1;
    }

    // 2. Shorter turn depth first
    if (a.length !== b.length) {
      return a.length - b.length;
    }

    // 3. Proximity distance for fallbacks
    if (a.isFallback && b.isFallback) {
      const aDist = a[a.length - 1].minDistance ?? 0;
      const bDist = b[b.length - 1].minDistance ?? 0;
      if (aDist !== bDist) {
        return aDist - bDist;
      }
    }

    // 4. Prioritize avoiding trapped/dead ends on the 0–100 safety scale
    const aTrapped = (a.safetyScore ?? 0) <= 20;
    const bTrapped = (b.safetyScore ?? 0) <= 20;
    if (aTrapped !== bTrapped) {
      return aTrapped ? 1 : -1;
    }

    // 5. Prioritize fewer walk spaces (more direct)
    const getWalkDist = (p: InternalPath) => {
      let d = 0;
      for (const step of p) {
        if (step.pawnPath) d += step.pawnPath.length - 1;
      }
      return d;
    };
    const aWalk = getWalkDist(a);
    const bWalk = getWalkDist(b);
    if (aWalk !== bWalk) {
      return aWalk - bWalk;
    }

    // 6. Safety score higher first
    return (b.safetyScore ?? 0) - (a.safetyScore ?? 0);
  });

  // Deduplicate sorted suggestions by keeping only the best suggestion for each unique pawn + action
  const uniquePaths = [];
  const seenAction = new Set();
  for (const path of allCandidates) {
    if (path.length > 0) {
      const step1 = path[0];
      const normalizedRot = getNormalizedRotation(spareTile.shape, step1.rotation);
      const actionKey = `${path.pawnColor}-${step1.arrowId}-${normalizedRot}`;
      if (!seenAction.has(actionKey)) {
        seenAction.add(actionKey);
        uniquePaths.push(path);
      }
    }
  }

  // Generate explanations
  for (const path of uniquePaths) {
    if (path.length > 0) {
      path.explanation = generateActionExplanation(board, spareTile, path);
    }
  }

  return uniquePaths.map(wrapSolution);
}

/**
 * Quickly estimates the minimum number of turns needed to reach a given treasure.
 * Returns 1 if reachable in one turn, 2 if within 2 turns, or null if not found within maxTurns.
 */
export function quickSolveMinTurns(board: SolverBoard, spareTile: SolverTile, startPawnPos: Coord, targetTreasure: string, lastShiftArrowId: string | null = null, maxTurns = 3) {
  const paths = solveLabyrinth(board, spareTile, startPawnPos, targetTreasure, lastShiftArrowId, Math.min(maxTurns, 3));
  if (paths.length > 0) {
    return Math.min(...paths.map(p => p.length));
  }
  return null; // Not reachable within maxTurns
}

