class TestImageData {
  data: Uint8ClampedArray;
  width: number;
  height: number;
  colorSpace = "srgb";

  constructor(dataOrWidth: Uint8ClampedArray | number, widthOrHeight: number, maybeHeight?: number) {
    if (typeof dataOrWidth === "number") {
      this.width = dataOrWidth;
      this.height = widthOrHeight;
      this.data = new Uint8ClampedArray(this.width * this.height * 4);
    } else {
      this.data = dataOrWidth;
      this.width = widthOrHeight;
      this.height = maybeHeight ?? dataOrWidth.length / 4 / widthOrHeight;
    }
  }
}

if (typeof globalThis.ImageData === "undefined") {
  // jsdom does not provide ImageData.
  (globalThis as unknown as { ImageData: typeof TestImageData }).ImageData = TestImageData;
}

type CanvasLike = {
  width: number;
  height: number;
  getContext: (type: string) => CanvasRenderingContext2D | null;
};

function createFakeContext(canvas: CanvasLike): CanvasRenderingContext2D {
  const store = {
    pixels: new Uint8ClampedArray(Math.max(1, canvas.width) * Math.max(1, canvas.height) * 4),
  };

  const ensureSize = () => {
    const needed = Math.max(1, canvas.width) * Math.max(1, canvas.height) * 4;
    if (store.pixels.length !== needed) {
      store.pixels = new Uint8ClampedArray(needed);
    }
  };

  const ctx = {
    canvas,
    fillStyle: "#000",
    fillRect(x: number, y: number, w: number, h: number) {
      ensureSize();
      const color = String(this.fillStyle);
      const r = color.startsWith("#") ? parseInt(color.slice(1, 3), 16) : 0;
      const g = color.startsWith("#") ? parseInt(color.slice(3, 5), 16) : 0;
      const b = color.startsWith("#") ? parseInt(color.slice(5, 7), 16) : 0;
      for (let py = y; py < y + h; py++) {
        for (let px = x; px < x + w; px++) {
          if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) continue;
          const i = (py * canvas.width + px) * 4;
          store.pixels[i] = r;
          store.pixels[i + 1] = g;
          store.pixels[i + 2] = b;
          store.pixels[i + 3] = 255;
        }
      }
    },
    drawImage(image: CanvasImageSource, ...args: number[]) {
      ensureSize();
      let sx = 0, sy = 0, sw = canvas.width, sh = canvas.height;
      let dx = 0, dy = 0, dw = canvas.width, dh = canvas.height;
      if (args.length === 2) {
        dx = args[0]; dy = args[1];
      } else if (args.length === 4) {
        dx = args[0]; dy = args[1]; dw = args[2]; dh = args[3];
        sw = dw; sh = dh;
      } else if (args.length >= 8) {
        sx = args[0]; sy = args[1]; sw = args[2]; sh = args[3];
        dx = args[4]; dy = args[5]; dw = args[6]; dh = args[7];
      }

      const srcCanvas = image as unknown as { width: number; height: number; __pixels?: Uint8ClampedArray };
      const srcW = srcCanvas.width || sw;
      const srcH = srcCanvas.height || sh;
      const srcPixels = srcCanvas.__pixels;
      if (!srcPixels) {
        for (let y = 0; y < dh; y++) {
          for (let x = 0; x < dw; x++) {
            const i = ((dy + y) * canvas.width + (dx + x)) * 4;
            if (i < 0 || i + 3 >= store.pixels.length) continue;
            store.pixels[i] = 200;
            store.pixels[i + 1] = 40;
            store.pixels[i + 2] = 40;
            store.pixels[i + 3] = 255;
          }
        }
        return;
      }
      for (let y = 0; y < dh; y++) {
        for (let x = 0; x < dw; x++) {
          const srcX = Math.min(srcW - 1, Math.max(0, Math.round(sx + (x / dw) * sw)));
          const srcY = Math.min(srcH - 1, Math.max(0, Math.round(sy + (y / dh) * sh)));
          const si = (srcY * srcW + srcX) * 4;
          const di = ((dy + y) * canvas.width + (dx + x)) * 4;
          if (di < 0 || di + 3 >= store.pixels.length) continue;
          store.pixels[di] = srcPixels[si];
          store.pixels[di + 1] = srcPixels[si + 1];
          store.pixels[di + 2] = srcPixels[si + 2];
          store.pixels[di + 3] = srcPixels[si + 3] ?? 255;
        }
      }
    },
    createImageData(w: number, h: number) {
      return new ImageData(w, h);
    },
    getImageData(x: number, y: number, w: number, h: number) {
      ensureSize();
      const data = new Uint8ClampedArray(w * h * 4);
      for (let py = 0; py < h; py++) {
        for (let px = 0; px < w; px++) {
          const si = ((y + py) * canvas.width + (x + px)) * 4;
          const di = (py * w + px) * 4;
          data[di] = store.pixels[si] ?? 0;
          data[di + 1] = store.pixels[si + 1] ?? 0;
          data[di + 2] = store.pixels[si + 2] ?? 0;
          data[di + 3] = store.pixels[si + 3] ?? 255;
        }
      }
      return new ImageData(data, w, h);
    },
    putImageData(imageData: ImageData, dx: number, dy: number) {
      ensureSize();
      for (let y = 0; y < imageData.height; y++) {
        for (let x = 0; x < imageData.width; x++) {
          const si = (y * imageData.width + x) * 4;
          const di = ((dy + y) * canvas.width + (dx + x)) * 4;
          if (di < 0 || di + 3 >= store.pixels.length) continue;
          store.pixels[di] = imageData.data[si];
          store.pixels[di + 1] = imageData.data[si + 1];
          store.pixels[di + 2] = imageData.data[si + 2];
          store.pixels[di + 3] = imageData.data[si + 3];
        }
      }
      (canvas as unknown as { __pixels: Uint8ClampedArray }).__pixels = store.pixels;
    },
  };

  (canvas as unknown as { __pixels: Uint8ClampedArray }).__pixels = store.pixels;
  return ctx as unknown as CanvasRenderingContext2D;
}

const contextCache = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();

HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement, type: string) {
  if (type !== "2d") return null;
  const cached = contextCache.get(this);
  if (cached) return cached;
  const ctx = createFakeContext(this as unknown as CanvasLike);
  contextCache.set(this, ctx);
  return ctx;
} as typeof HTMLCanvasElement.prototype.getContext;

class SetupFakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  postMessage() {}
  terminate() {}
}

if (typeof globalThis.Worker === "undefined" || process.env.VITEST) {
  (globalThis as unknown as { Worker: typeof SetupFakeWorker }).Worker = SetupFakeWorker;
}
