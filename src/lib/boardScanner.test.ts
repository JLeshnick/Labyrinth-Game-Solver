import { describe, it, expect } from "vitest";
import {
  detectTileShape,
  matchTreasure,
  warpBoardToCanvas,
  normalizedCorrelation,
  isFixedCell,
  type TileTemplate,
} from "./boardScanner";

function makeImageData(
  width: number,
  height: number,
  fill: (x: number, y: number) => [number, number, number]
): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = fill(x, y);
      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  return new ImageData(data, width, height);
}

function paintCorridorCell(kind: "straight-v" | "corner-ne" | "t-no-south"): ImageData {
  const size = 96;
  return makeImageData(size, size, (x, y) => {
    const nx = x / size;
    const ny = y / size;
    const inNorth = ny < 0.25 && nx > 0.35 && nx < 0.65;
    const inSouth = ny > 0.75 && nx > 0.35 && nx < 0.65;
    const inWest = nx < 0.25 && ny > 0.35 && ny < 0.65;
    const inEast = nx > 0.75 && ny > 0.35 && ny < 0.65;
    const inCenter = nx > 0.3 && nx < 0.7 && ny > 0.3 && ny < 0.7;
    let open = inCenter;
    if (kind === "straight-v") open = open || inNorth || inSouth;
    if (kind === "corner-ne") open = open || inNorth || inEast;
    if (kind === "t-no-south") open = open || inNorth || inEast || inWest;
    return open ? [230, 220, 190] : [40, 30, 20];
  });
}

describe("detectTileShape", () => {
  it("detects a vertical straight corridor", () => {
    const result = detectTileShape(paintCorridorCell("straight-v"));
    expect(result.shape).toBe("straight");
    expect(result.rotation).toBe(0);
  });

  it("detects a north-east corner", () => {
    const result = detectTileShape(paintCorridorCell("corner-ne"));
    expect(result.shape).toBe("corner");
    expect(result.rotation).toBe(0);
  });

  it("detects a T-junction with the south exit closed", () => {
    const result = detectTileShape(paintCorridorCell("t-no-south"));
    expect(result.shape).toBe("t-junction");
    expect(result.rotation).toBe(0);
  });
});

describe("normalizedCorrelation (ZNCC)", () => {
  it("returns ~1 for identical images and near 0 for inverted brightness patterns", () => {
    const a = makeImageData(8, 8, (x) => (x < 4 ? [20, 20, 20] : [220, 220, 220]));
    const b = makeImageData(8, 8, (x) => (x < 4 ? [20, 20, 20] : [220, 220, 220]));
    const inverted = makeImageData(8, 8, (x) => (x < 4 ? [220, 220, 220] : [20, 20, 20]));
    expect(normalizedCorrelation(a, b)).toBeGreaterThan(0.99);
    expect(normalizedCorrelation(a, inverted)).toBeLessThan(-0.99);
  });
});

describe("matchTreasure", () => {
  it("matches a template even when the cell icon is rotated", () => {
    const icon = makeImageData(64, 64, (x, y) => (x < 20 && y < 20 ? [10, 10, 10] : [200, 190, 160]));
    const rotated = makeImageData(64, 64, (x, y) => (x > 43 && y < 20 ? [10, 10, 10] : [200, 190, 160]));
    const templates: TileTemplate[] = [
      { treasureId: "bat", shape: "t-junction", data: icon },
      { treasureId: null, shape: "t-junction", data: makeImageData(64, 64, () => [200, 190, 160]) },
    ];
    const cell = makeImageData(96, 96, (x, y) => {
      const sx = Math.min(63, Math.floor((x / 96) * 64));
      const sy = Math.min(63, Math.floor((y / 96) * 64));
      const i = (sy * 64 + sx) * 4;
      return [rotated.data[i], rotated.data[i + 1], rotated.data[i + 2]];
    });
    const result = matchTreasure(cell, "t-junction", templates);
    expect(result.treasureId).toBe("bat");
  });

  it("returns null treasure when the blank template wins", () => {
    const blank = makeImageData(64, 64, () => [210, 200, 170]);
    const treasure = makeImageData(64, 64, (x, y) => (x > 24 && x < 40 && y > 24 && y < 40 ? [20, 20, 20] : [210, 200, 170]));
    const templates: TileTemplate[] = [
      { treasureId: "owl", shape: "corner", data: treasure },
      { treasureId: null, shape: "corner", data: blank },
    ];
    const cell = makeImageData(96, 96, () => [210, 200, 170]);
    const result = matchTreasure(cell, "corner", templates);
    expect(result.treasureId).toBeNull();
  });
});

describe("warpBoardToCanvas", () => {
  it("samples the source image into a square canvas", () => {
    const canvas = document.createElement("canvas");
    canvas.width = 20;
    canvas.height = 20;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#cc3333";
    ctx.fillRect(0, 0, 20, 20);
    const warped = warpBoardToCanvas(
      canvas,
      [
        { x: 0, y: 0 },
        { x: 19, y: 0 },
        { x: 19, y: 19 },
        { x: 0, y: 19 },
      ],
      14
    );
    expect(warped.width).toBe(14);
    expect(warped.height).toBe(14);
    const pixel = warped.getContext("2d")!.getImageData(7, 7, 1, 1).data;
    expect(pixel[0]).toBeGreaterThan(150);
  });
});

describe("isFixedCell", () => {
  it("marks even-even coordinates as fixed", () => {
    expect(isFixedCell(0, 0)).toBe(true);
    expect(isFixedCell(1, 1)).toBe(false);
    expect(isFixedCell(2, 4)).toBe(true);
  });
});
