import { Injectable } from '@angular/core';
import {
  CropPreset,
  ImageSettings,
  NumberSettings,
  PortraitCell,
  ProcessedGrid,
} from '../../shared/models/studio.models';
import { clamp, hash2D } from '../../shared/utilities/image-utils';

@Injectable({ providedIn: 'root' })
export class ImageProcessingService {
  private worker: Worker | null = null;
  private requestId = 0;
  private pending = new Map<number, (grid: ProcessedGrid) => void>();

  constructor() {
    this.initWorker();
  }

  private initWorker(): void {
    try {
      if (typeof Worker !== 'undefined') {
        this.worker = new Worker(new URL('../workers/image-processor.worker', import.meta.url), {
          type: 'module',
        });
        this.worker.onmessage = ({ data }) => {
          const resolver = this.pending.get(data.id);
          if (resolver) {
            this.pending.delete(data.id);
            resolver(data.grid as ProcessedGrid);
          }
        };
        this.worker.onerror = () => {
          this.worker?.terminate();
          this.worker = null;
        };
      }
    } catch {
      this.worker = null;
    }
  }

  loadImageElement(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to decode image. Please try another file.'));
      img.src = src;
    });
  }

  computeCanvasSize(
    imgW: number,
    imgH: number,
    cropPreset: CropPreset,
    maxWidth = 960,
    maxHeight = 760
  ): { width: number; height: number } {
    let targetRatio = imgW / Math.max(1, imgH);
    switch (cropPreset) {
      case '1:1':
        targetRatio = 1;
        break;
      case '4:5':
        targetRatio = 4 / 5;
        break;
      case '3:4':
        targetRatio = 3 / 4;
        break;
      case '16:9':
        targetRatio = 16 / 9;
        break;
    }

    let width = maxWidth;
    let height = Math.round(width / targetRatio);
    if (height > maxHeight) {
      height = maxHeight;
      width = Math.round(height * targetRatio);
    }
    return { width: Math.max(240, width), height: Math.max(240, height) };
  }

  async processImage(
    img: HTMLImageElement,
    canvasWidth: number,
    canvasHeight: number,
    numbers: NumberSettings,
    image: ImageSettings
  ): Promise<ProcessedGrid> {
    // Draw cropped/panned/zoomed image into a high-res offscreen sampling canvas
    const maxSampleDim = 640;
    const scale = Math.min(1, maxSampleDim / Math.max(canvasWidth, canvasHeight));
    const sw = Math.max(40, Math.round(canvasWidth * scale));
    const sh = Math.max(40, Math.round(canvasHeight * scale));

    const offscreen = document.createElement('canvas');
    offscreen.width = sw;
    offscreen.height = sh;
    const ctx = offscreen.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context.');
    }

    // Cover-fit + zoom + pan
    const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
    const dstRatio = sw / sh;
    let drawW = sw;
    let drawH = sh;
    if (imgRatio > dstRatio) {
      drawH = sh;
      drawW = sh * imgRatio;
    } else {
      drawW = sw;
      drawH = sw / imgRatio;
    }

    drawW *= image.zoomImage;
    drawH *= image.zoomImage;

    const overflowX = drawW - sw;
    const overflowY = drawH - sh;
    const dx = -overflowX * 0.5 + (image.panX / 100) * Math.max(overflowX * 0.5, sw * 0.25);
    const dy = -overflowY * 0.5 + (image.panY / 100) * Math.max(overflowY * 0.5, sh * 0.25);

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, sw, sh);
    ctx.drawImage(img, dx, dy, drawW, drawH);

    const imgData = ctx.getImageData(0, 0, sw, sh);

    const qualityMultiplier =
      numbers.quality === 'ultra' ? 1.35 : numbers.quality === 'standard' ? 0.72 : 1.0;
    const cols = clamp(Math.round(numbers.density * qualityMultiplier), 32, 240);
    const cellAspect = 0.92; // tight, dense stipple aspect for micro-digits
    const rows = clamp(Math.round((cols * (canvasHeight / canvasWidth)) * cellAspect), 24, 240);

    if (this.worker) {
      const id = ++this.requestId;
      const copy = new Uint8ClampedArray(imgData.data);
      return new Promise<ProcessedGrid>((resolve) => {
        this.pending.set(id, resolve);
        this.worker!.postMessage(
          {
            id,
            imageData: copy,
            width: sw,
            height: sh,
            canvasWidth,
            canvasHeight,
            cols,
            rows,
            numbers: {
              mode: numbers.mode,
              customSequence: numbers.customSequence,
              mappingMode: numbers.mappingMode,
              facialDetail: numbers.facialDetail,
              edgeIntensity: numbers.edgeIntensity,
            },
            image: {
              brightness: image.brightness,
              contrast: image.contrast,
              exposure: image.exposure,
              gamma: image.gamma,
              saturation: image.saturation,
              grayscale: image.grayscale,
              sharpness: image.sharpness,
              invert: image.invert,
            },
          },
          [copy.buffer]
        );
      });
    }

    // Synchronous fallback
    return this.processFallback(imgData.data, sw, sh, canvasWidth, canvasHeight, cols, rows, numbers, image);
  }

  private processFallback(
    data: Uint8ClampedArray,
    width: number,
    height: number,
    canvasWidth: number,
    canvasHeight: number,
    cols: number,
    rows: number,
    numbers: NumberSettings,
    image: ImageSettings
  ): ProcessedGrid {
    const cellWidth = canvasWidth / cols;
    const cellHeight = canvasHeight / rows;
    const sampleW = width / cols;
    const sampleH = height / rows;
    const cells: PortraitCell[] = [];
    const ramp = '0123456789';

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const sx = clamp(Math.floor((col + 0.5) * sampleW), 0, width - 1);
        const sy = clamp(Math.floor((row + 0.5) * sampleH), 0, height - 1);
        const p = (sy * width + sx) * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const brightness = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255 + image.brightness / 200, 0, 1);
        const seed = hash2D(col, row);
        const char =
          numbers.mode === 'binary'
            ? brightness > 0.48 ? '1' : '0'
            : ramp[Math.floor(clamp(brightness, 0, 0.999) * 10)];
        cells.push({
          col,
          row,
          x: (col + 0.5) * cellWidth,
          y: (row + 0.5) * cellHeight,
          brightness,
          edge: 0,
          r,
          g,
          b,
          char,
          seed,
          scatterX: Math.cos(seed * Math.PI * 2) * canvasWidth * 0.4,
          scatterY: Math.sin(seed * Math.PI * 2) * canvasHeight * 0.4,
          fallOffset: hash2D(col * 3, row * 7),
          scale: 0.65 + brightness * 0.55,
        });
      }
    }

    return { cols, rows, cellWidth, cellHeight, canvasWidth, canvasHeight, cells };
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.pending.clear();
  }
}
