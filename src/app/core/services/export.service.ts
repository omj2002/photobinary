import { Injectable } from '@angular/core';
import {
  ExportOptions,
  ProcessedGrid,
  StudioSettings,
} from '../../shared/models/studio.models';
import { NumberEngineService } from './number-engine.service';

@Injectable({ providedIn: 'root' })
export class ExportService {
  constructor(private numberEngine: NumberEngineService) {}

  exportPng(
    grid: ProcessedGrid,
    settings: StudioSettings,
    progress: number,
    options: Pick<ExportOptions, 'scale' | 'transparentBackground'>,
    fileName = 'number-portrait.png'
  ): void {
    const scale = options.scale || 2;
    const offscreen = document.createElement('canvas');
    offscreen.width = grid.canvasWidth * scale;
    offscreen.height = grid.canvasHeight * scale;
    const ctx = offscreen.getContext('2d');
    if (!ctx) return;

    ctx.scale(scale, scale);
    this.numberEngine.renderFrame(ctx, grid, settings, progress, performance.now() / 1000, {
      transparentBackground: options.transparentBackground,
    });

    const link = document.createElement('a');
    link.download = fileName;
    link.href = offscreen.toDataURL('image/png');
    link.click();
  }

  async exportVideo(
    grid: ProcessedGrid,
    settings: StudioSettings,
    options: ExportOptions,
    onProgress?: (pct: number) => void
  ): Promise<void> {
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('MediaRecorder API is not supported in this browser.');
    }

    const scale = Math.min(2, options.scale || 1);
    const canvas = document.createElement('canvas');
    canvas.width = grid.canvasWidth * scale;
    canvas.height = grid.canvasHeight * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to create recording canvas.');

    const fps = options.fps || 30;
    const stream = canvas.captureStream(fps);
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : 'video/webm';

    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: Math.round(4_000_000 * (options.quality || 0.9)),
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const done = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new Error('Video recording failed.'));
    });

    recorder.start();
    const durationMs = Math.max(1000, (options.duration || 5) * 1000);
    const start = performance.now();

    await new Promise<void>((resolve) => {
      const renderStep = () => {
        const elapsed = performance.now() - start;
        const p = Math.min(1, elapsed / durationMs);

        ctx.save();
        ctx.scale(scale, scale);
        this.numberEngine.renderFrame(ctx, grid, settings, p, elapsed / 1000, {
          transparentBackground: false,
        });
        ctx.restore();

        onProgress?.(Math.round(p * 100));

        if (elapsed < durationMs) {
          requestAnimationFrame(renderStep);
        } else {
          recorder.stop();
          resolve();
        }
      };
      requestAnimationFrame(renderStep);
    });

    await done;
    const blob = new Blob(chunks, { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `number-portrait-${settings.animation.preset}.webm`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}
