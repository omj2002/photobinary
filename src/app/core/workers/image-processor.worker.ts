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
    mode: 'digits' | 'alphanumeric' | 'reverse-digits' | 'random' | 'binary' | 'custom';
    customSequence: string;
    mappingMode: 'brightness' | 'contrast' | 'edge-aware' | 'random-texture' | 'adaptive-density';
    facialDetail: number;
    edgeIntensity: number;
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

// Ordered from visually lightest/thinnest to visually densest/heaviest glyphs
const RAMP_DIGITS = '1742356908';
const RAMP_REVERSE = '8096532471';
const RAMP_ALPHANUM = '174I235TVS6908ABEGHMNW';

function pickChar(
  mode: WorkerRequest['numbers']['mode'],
  mappingMode: WorkerRequest['numbers']['mappingMode'],
  customSeq: string,
  tone: number,
  edge: number,
  seed: number
): string {
  const t = clamp(tone, 0, 0.999);
  if (mode === 'binary') {
    if (mappingMode === 'random-texture') return seed > 0.5 ? '1' : '0';
    return t > 0.45 || edge > 0.38 ? '0' : '1';
  }
  if (mode === 'random') {
    return RAMP_DIGITS[Math.floor(seed * RAMP_DIGITS.length) % RAMP_DIGITS.length];
  }
  if (mode === 'reverse-digits') {
    return RAMP_REVERSE[Math.floor(t * RAMP_REVERSE.length)];
  }
  if (mode === 'alphanumeric') {
    if (mappingMode === 'random-texture') {
      return RAMP_ALPHANUM[Math.floor(seed * RAMP_ALPHANUM.length)];
    }
    return RAMP_ALPHANUM[Math.floor(t * RAMP_ALPHANUM.length)];
  }
  if (mode === 'custom') {
    const seq = (customSeq || '0123456789').replace(/\s+/g, '');
    if (!seq.length) return '0';
    if (mappingMode === 'random-texture') {
      return seq[Math.floor(seed * seq.length) % seq.length];
    }
    return seq[Math.floor(t * seq.length) % seq.length];
  }
  // Default: density-ordered digits 0-9
  if (mappingMode === 'random-texture') {
    return RAMP_DIGITS[Math.floor(seed * RAMP_DIGITS.length) % RAMP_DIGITS.length];
  }
  if (mappingMode === 'edge-aware' && edge > 0.48) {
    return ['8', '0', '9', '6'][Math.floor(seed * 4) % 4];
  }
  return RAMP_DIGITS[Math.floor(t * RAMP_DIGITS.length)];
}

addEventListener('message', ({ data }: MessageEvent<WorkerRequest>) => {
  const { id, imageData, width, height, canvasWidth, canvasHeight, cols, rows, numbers, image } = data;
  const totalPixels = width * height;

  const adjR = new Float32Array(totalPixels);
  const adjG = new Float32Array(totalPixels);
  const adjB = new Float32Array(totalPixels);
  const lumArr = new Float32Array(totalPixels);

  // Build luminance histogram for percentile normalization (prevents black silhouettes & washout)
  const hist = new Uint32Array(256);
  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    const rawLum = 0.299 * imageData[p] + 0.587 * imageData[p + 1] + 0.114 * imageData[p + 2];
    hist[clamp(Math.round(rawLum), 0, 255)]++;
  }
  const lowCut = Math.floor(totalPixels * 0.02);
  const highCut = Math.floor(totalPixels * 0.98);
  let acc = 0;
  let minL = 0;
  let maxL = 255;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= lowCut) { minL = i; break; }
  }
  acc = 0;
  for (let i = 255; i >= 0; i--) {
    acc += hist[i];
    if (acc >= totalPixels - highCut) { maxL = i; break; }
  }
  const rangeL = Math.max(24, maxL - minL);

  const exposureMul = Math.pow(2, image.exposure / 55);
  const brightShift = image.brightness * 2.1;
  const cVal = image.contrast * 2.1;
  const contrastFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));
  const invGamma = 1 / Math.max(0.15, image.gamma);
  const satFactor = 1 + image.saturation / 100;

  for (let i = 0; i < totalPixels; i++) {
    const p = i * 4;
    let r = imageData[p];
    let g = imageData[p + 1];
    let b = imageData[p + 2];

    // Gentle auto-level stretch (blend 50% normalized + 50% original for natural look)
    const rawLum = 0.299 * r + 0.587 * g + 0.114 * b;
    const normLum = clamp(((rawLum - minL) / rangeL) * 255, 0, 255);
    const scaleNorm = rawLum > 1 ? (normLum / rawLum) * 0.5 + 0.5 : 1;
    r = r * scaleNorm;
    g = g * scaleNorm;
    b = b * scaleNorm;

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

  // Unsharp mask on luminance for crisp eyes/brows/nose/lips
  const sharpAmt = clamp(image.sharpness / 100, 0, 1);
  const sharpLum = sharpAmt > 0.02 ? new Float32Array(totalPixels) : lumArr;
  if (sharpAmt > 0.02) {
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
        sharpLum[idx] = clamp(
          lumArr[idx] * (1 - sharpAmt * 0.45) + (center - neighbors) * (sharpAmt * 0.45),
          0,
          1
        );
      }
    }
  }

  const cellWidth = canvasWidth / cols;
  const cellHeight = canvasHeight / rows;
  const sampleW = width / cols;
  const sampleH = height / rows;
  const detailBoost = clamp(numbers.facialDetail / 100, 0, 1);
  const edgeStrength = clamp(numbers.edgeIntensity / 100, 0, 1.5);

  const cells = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x0 = clamp(Math.floor(col * sampleW), 0, width - 1);
      const y0 = clamp(Math.floor(row * sampleH), 0, height - 1);
      const x1 = clamp(Math.floor((col + 1) * sampleW), x0 + 1, width);
      const y1 = clamp(Math.floor((row + 1) * sampleH), y0 + 1, height);

      // Area-averaged sampling (much cleaner & less noisy than single-pixel sampling)
      let sumL = 0, sumR = 0, sumG = 0, sumB = 0, count = 0;
      for (let sy = y0; sy < y1; sy++) {
        const rowOff = sy * width;
        for (let sx = x0; sx < x1; sx++) {
          const i = rowOff + sx;
          sumL += sharpLum[i];
          sumR += adjR[i];
          sumG += adjG[i];
          sumB += adjB[i];
          count++;
        }
      }

      let brightness = count > 0 ? sumL / count : 0;
      const rAvg = count > 0 ? sumR / count : 0;
      const gAvg = count > 0 ? sumG / count : 0;
      const bAvg = count > 0 ? sumB / count : 0;

      // Sobel edge detection at cell center
      const cx = clamp(Math.floor((col + 0.5) * sampleW), 1, Math.max(1, width - 2));
      const cy = clamp(Math.floor((row + 0.5) * sampleH), 1, Math.max(1, height - 2));
      let edge = 0;
      if (width > 3 && height > 3) {
        const tl = sharpLum[(cy - 1) * width + (cx - 1)];
        const tc = sharpLum[(cy - 1) * width + cx];
        const tr = sharpLum[(cy - 1) * width + (cx + 1)];
        const ml = sharpLum[cy * width + (cx - 1)];
        const mr = sharpLum[cy * width + (cx + 1)];
        const bl = sharpLum[(cy + 1) * width + (cx - 1)];
        const bc = sharpLum[(cy + 1) * width + cx];
        const br = sharpLum[(cy + 1) * width + (cx + 1)];

        const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        edge = clamp(Math.sqrt(gx * gx + gy * gy) * (0.9 + edgeStrength * 1.15), 0, 1);
      }

      // Blend local edge detail to sharpen facial features (eyes, eyebrows, nose, lips)
      let tone = brightness;
      if (numbers.mappingMode === 'contrast') {
        tone = clamp((brightness - 0.5) * 1.32 + 0.5, 0, 1);
      } else if (numbers.mappingMode === 'edge-aware') {
        tone = clamp(brightness * 0.85 + edge * 0.45 * detailBoost, 0, 1);
      } else if (numbers.mappingMode === 'adaptive-density') {
        tone = clamp(brightness * 0.92 + edge * 0.30 * detailBoost, 0, 1);
      }

      const seed = hash2D(col, row);
      const char = pickChar(
        numbers.mode,
        numbers.mappingMode,
        numbers.customSequence,
        tone,
        edge,
        seed
      );

      // Gentle adaptive scale strictly bounded to prevent overlap
      const scale =
        numbers.mappingMode === 'adaptive-density'
          ? clamp(0.72 + tone * 0.30 + edge * 0.14 * detailBoost, 0.65, 1.08)
          : clamp(0.9 + edge * 0.12, 0.85, 1.06);

      const angle = seed * Math.PI * 2;
      const dist = (0.28 + hash2D(col + 17, row + 31) * 0.65) * Math.max(canvasWidth, canvasHeight) * 0.38;

      cells.push({
        col,
        row,
        x: (col + 0.5) * cellWidth,
        y: (row + 0.5) * cellHeight,
        brightness: tone,
        edge,
        r: Math.round(rAvg),
        g: Math.round(gAvg),
        b: Math.round(bAvg),
        char,
        seed,
        scatterX: Math.cos(angle) * dist,
        scatterY: Math.sin(angle) * dist,
        fallOffset: hash2D(col * 3, row * 7),
        scale,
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
