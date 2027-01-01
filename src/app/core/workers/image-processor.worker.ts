/// <reference lib="webworker" />

interface WorkerRequest {
  id: number;
  imageData: Uint8ClampedArray;
  width: number;
  height: number;
  canvasWidth: number;
  canvasHeight: number;
  cols: number;
  rows: number;
  numbers: {
    mode: 'digits' | 'random' | 'binary' | 'custom';
    customSequence: string;
    mappingMode: 'brightness' | 'contrast' | 'edge-aware' | 'random-texture' | 'adaptive-density';
  };
  image: {
    brightness: number;
    contrast: number;
    exposure: number;
    gamma: number;
    saturation: number;
    grayscale: boolean;
    sharpness: number;
    invert: boolean;
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

const BRIGHTNESS_RAMP = '0123456789';

function pickChar(
  mode: WorkerRequest['numbers']['mode'],
  mappingMode: WorkerRequest['numbers']['mappingMode'],
  customSeq: string,
  brightness: number,
  edge: number,
  col: number,
  row: number,
  seed: number
): string {
  if (mode === 'binary') {
    if (mappingMode === 'random-texture') return seed > 0.5 ? '1' : '0';
    return brightness > 0.48 || edge > 0.42 ? '1' : '0';
  }
  if (mode === 'random') {
    return BRIGHTNESS_RAMP[Math.floor(seed * 10) % 10];
  }
  if (mode === 'custom') {
    const seq = (customSeq || '0123456789').replace(/\s+/g, '');
    if (!seq.length) return '0';
    const idx = Math.floor(clamp(brightness, 0, 0.999) * seq.length);
    return mappingMode === 'random-texture'
      ? seq[Math.floor(seed * seq.length) % seq.length]
      : seq[(idx + (col + row) % seq.length) % seq.length];
  }
  // digits mode: map brightness to digits 0-9 (dense-looking digits for highlights/edges)
  if (mappingMode === 'random-texture') {
    return BRIGHTNESS_RAMP[Math.floor(seed * 10) % 10];
  }
  if (mappingMode === 'edge-aware' && edge > 0.45) {
    return ['8', '0', '9', '6'][Math.floor(seed * 4) % 4];
  }
  const idx = Math.floor(clamp(brightness, 0, 0.999) * BRIGHTNESS_RAMP.length);
  return BRIGHTNESS_RAMP[idx];
}

addEventListener('message', ({ data }: MessageEvent<WorkerRequest>) => {
  const { id, imageData, width, height, canvasWidth, canvasHeight, cols, rows, numbers, image } = data;
  const totalPixels = width * height;

  const adjR = new Float32Array(totalPixels);
  const adjG = new Float32Array(totalPixels);
  const adjB = new Float32Array(totalPixels);
  const lumArr = new Float32Array(totalPixels);

  const exposureMul = Math.pow(2, image.exposure / 50);
  const brightShift = image.brightness * 2.55;
  const cVal = image.contrast * 2.55;
  const contrastFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));
  const invGamma = 1 / Math.max(0.1, image.gamma);
  const satFactor = 1 + image.saturation / 100;

  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    let r = imageData[p];
    let g = imageData[p + 1];
    let b = imageData[p + 2];

    // Exposure & brightness
    r = r * exposureMul + brightShift;
    g = g * exposureMul + brightShift;
    b = b * exposureMul + brightShift;

    // Contrast
    r = contrastFactor * (r - 128) + 128;
    g = contrastFactor * (g - 128) + 128;
    b = contrastFactor * (b - 128) + 128;

    // Gamma
    r = 255 * Math.pow(clamp(r / 255, 0, 1), invGamma);
    g = 255 * Math.pow(clamp(g / 255, 0, 1), invGamma);
    b = 255 * Math.pow(clamp(b / 255, 0, 1), invGamma);

    // Grayscale or saturation
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (image.grayscale) {
      r = g = b = lum;
    } else if (satFactor !== 1) {
      r = lum + (r - lum) * satFactor;
      g = lum + (g - lum) * satFactor;
      b = lum + (b - lum) * satFactor;
    }

    if (image.invert) {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    }

    adjR[i] = clamp(r, 0, 255);
    adjG[i] = clamp(g, 0, 255);
    adjB[i] = clamp(b, 0, 255);
    lumArr[i] = (0.299 * adjR[i] + 0.587 * adjG[i] + 0.114 * adjB[i]) / 255;
  }

  // Optional unsharp sharpening on luminance
  const sharpAmt = image.sharpness / 100;
  const sharpLum = sharpAmt > 0.01 ? new Float32Array(totalPixels) : lumArr;
  if (sharpAmt > 0.01) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
          sharpLum[idx] = lumArr[idx];
          continue;
        }
        const center = lumArr[idx] * 5;
        const neighbors =
          lumArr[idx - 1] + lumArr[idx + 1] + lumArr[idx - width] + lumArr[idx + width];
        const sharpened = center - neighbors;
        sharpLum[idx] = clamp(lumArr[idx] * (1 - sharpAmt * 0.55) + sharpened * (sharpAmt * 0.55), 0, 1);
      }
    }
  }

  const cellWidth = canvasWidth / cols;
  const cellHeight = canvasHeight / rows;
  const sampleW = width / cols;
  const sampleH = height / rows;

  const cells = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const sx = clamp(Math.floor((col + 0.5) * sampleW), 0, width - 1);
      const sy = clamp(Math.floor((row + 0.5) * sampleH), 0, height - 1);
      const idx = sy * width + sx;

      let brightness = sharpLum[idx];

      // Sobel edge magnitude
      let edge = 0;
      if (sx > 0 && sx < width - 1 && sy > 0 && sy < height - 1) {
        const tl = sharpLum[(sy - 1) * width + (sx - 1)];
        const tc = sharpLum[(sy - 1) * width + sx];
        const tr = sharpLum[(sy - 1) * width + (sx + 1)];
        const ml = sharpLum[sy * width + (sx - 1)];
        const mr = sharpLum[sy * width + (sx + 1)];
        const bl = sharpLum[(sy + 1) * width + (sx - 1)];
        const bc = sharpLum[(sy + 1) * width + sx];
        const br = sharpLum[(sy + 1) * width + (sx + 1)];

        const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        edge = clamp(Math.sqrt(gx * gx + gy * gy) * 1.4, 0, 1);
      }

      if (numbers.mappingMode === 'contrast') {
        brightness = clamp((brightness - 0.5) * 1.35 + 0.5, 0, 1);
      } else if (numbers.mappingMode === 'edge-aware') {
        brightness = clamp(brightness * 0.86 + edge * 0.42, 0, 1);
      }

      const seed = hash2D(col, row);
      const char = pickChar(
        numbers.mode,
        numbers.mappingMode,
        numbers.customSequence,
        brightness,
        edge,
        col,
        row,
        seed
      );

      const angle = seed * Math.PI * 2;
      const dist = (0.35 + hash2D(col + 17, row + 31) * 0.9) * Math.max(canvasWidth, canvasHeight) * 0.48;

      const adaptiveScale =
        numbers.mappingMode === 'adaptive-density'
          ? 0.58 + brightness * 0.62 + edge * 0.25
          : 0.95 + edge * 0.15;

      cells.push({
        col,
        row,
        x: (col + 0.5) * cellWidth,
        y: (row + 0.5) * cellHeight,
        brightness,
        edge,
        r: Math.round(adjR[idx]),
        g: Math.round(adjG[idx]),
        b: Math.round(adjB[idx]),
        char,
        seed,
        scatterX: Math.cos(angle) * dist,
        scatterY: Math.sin(angle) * dist,
        fallOffset: hash2D(col * 3, row * 7),
        scale: adaptiveScale,
      });
    }
  }

  postMessage({
    id,
    grid: {
      cols,
      rows,
      cellWidth,
      cellHeight,
      canvasWidth,
      canvasHeight,
      cells,
    },
  });
});
