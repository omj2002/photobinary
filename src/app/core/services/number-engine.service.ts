import { Injectable } from '@angular/core';
import {
  ProcessedGrid,
  StudioSettings,
} from '../../shared/models/studio.models';
import {
  clamp,
  easeInOutCubic,
  easeOutCubic,
  resolveCellColor,
} from '../../shared/utilities/image-utils';

@Injectable({ providedIn: 'root' })
export class NumberEngineService {
  renderFrame(
    ctx: CanvasRenderingContext2D,
    grid: ProcessedGrid,
    settings: StudioSettings,
    progress: number, // 0..1 across revealDuration
    timeSeconds: number,
    options?: { transparentBackground?: boolean; sourceImage?: HTMLImageElement | null }
  ): void {
    const { canvasWidth, canvasHeight, cells, cols, rows, cellWidth, cellHeight } = grid;
    const { numbers, image, color, animation } = settings;
    const transparent = options?.transparentBackground ?? color.transparentBackground;

    ctx.save();
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    if (!transparent) {
      ctx.fillStyle = color.backgroundColor;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
    }

    // Optional subtle original-photo blend underneath (does not overpower the digits)
    if (
      options?.sourceImage &&
      image.blendMode !== 'none' &&
      image.originalBlend > 0
    ) {
      ctx.save();
      const blendAlpha = clamp(image.originalBlend / 100, 0, 0.65);
      ctx.globalAlpha = blendAlpha;
      if (image.blendMode === 'highlights') {
        ctx.globalCompositeOperation = 'screen';
      }
      ctx.drawImage(options.sourceImage, 0, 0, canvasWidth, canvasHeight);
      ctx.restore();
    }

    // Clamp rendered font size to cell dimensions to prevent overlapping clutter
    const maxNonOverlapSize = Math.min(cellWidth * 1.18, cellHeight * 1.02);
    const baseFontSize = Math.min(numbers.fontSize, Math.max(5.5, maxNonOverlapSize));
    const moveFactor = animation.movement / 100;
    const particleFactor = animation.particleIntensity / 100;
    const randomMove = animation.randomMovement ? 1 : 0;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${baseFontSize.toFixed(1)}px ${numbers.fontFamily}`;

    const glitchSliceActive =
      animation.preset === 'glitch-reveal' && progress < 0.92;
    const glitchIntensity = glitchSliceActive ? (1 - progress) * (0.4 + moveFactor * 0.9) : 0;

    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i];

      // Skip very dark background cells so portrait floats cleanly out of pure black
      if (cell.brightness < 0.04 && cell.edge < 0.2 && numbers.mappingMode !== 'random-texture') {
        continue;
      }

      // Subtle organic micro-jitter so digits form a natural stipple rather than rigid stripes
      const jitterX = (cell.seed - 0.5) * cellWidth * 0.35;
      const jitterY = (((cell.seed * 7.3) % 1) - 0.5) * cellHeight * 0.35;
      let x = cell.x + jitterX;
      let y = cell.y + jitterY;
      let alpha = numbers.opacity * clamp(0.18 + cell.brightness * 0.92 + cell.edge * 0.18, 0, 1);
      let char = cell.char;
      let scale = cell.scale;

      // Normalized directional delay (0..1)
      let dirOrder = 0;
      switch (animation.direction) {
        case 'down':
          dirOrder = cell.row / Math.max(1, rows - 1);
          break;
        case 'up':
          dirOrder = 1 - cell.row / Math.max(1, rows - 1);
          break;
        case 'left':
          dirOrder = 1 - cell.col / Math.max(1, cols - 1);
          break;
        case 'right':
          dirOrder = cell.col / Math.max(1, cols - 1);
          break;
        case 'center-out': {
          const nx = (cell.col / Math.max(1, cols - 1)) - 0.5;
          const ny = (cell.row / Math.max(1, rows - 1)) - 0.5;
          dirOrder = clamp(Math.sqrt(nx * nx + ny * ny) * 1.45, 0, 1);
          break;
        }
      }

      // Animation presets
      switch (animation.preset) {
        case 'matrix-rain': {
          const colDelay = (cell.col * 0.037 + cell.fallOffset * 0.25) % 0.55;
          const localP = clamp((progress - colDelay * 0.65) / 0.55, 0, 1);
          const eased = easeOutCubic(localP);
          const fallDist = canvasHeight * (0.45 + cell.fallOffset * 0.65) * (1 - eased);
          y -= fallDist;
          alpha *= eased;

          // Subtle trailing shimmer while falling
          if (localP < 0.95 && localP > 0.02) {
            const idx = Math.floor((timeSeconds * 16 + cell.seed * 100) % 10);
            char = numbers.mode === 'binary' ? (idx % 2 === 0 ? '1' : '0') : String(idx);
            scale *= 1.08;
          }
          break;
        }

        case 'digital-reveal': {
          const delay = dirOrder * 0.45 + cell.seed * 0.15;
          const localP = easeOutCubic(clamp((progress - delay) / 0.42, 0, 1));
          alpha *= localP;
          scale *= 0.65 + localP * 0.35;
          if (localP < 0.85 && randomMove) {
            y += (1 - localP) * 14 * moveFactor;
          }
          break;
        }

        case 'particle-explosion': {
          // Starts exploded outward and reconstructs cleanly into the portrait
          const t = easeInOutCubic(clamp((progress - cell.seed * 0.12) / 0.82, 0, 1));
          const spread = (1 - t) * (0.65 + particleFactor * 1.15);
          x += cell.scatterX * spread;
          y += cell.scatterY * spread;
          alpha *= clamp(0.18 + t * 0.88, 0, 1);
          scale *= 0.55 + t * 0.55 + (1 - t) * particleFactor * 0.35;
          break;
        }

        case 'numeric-wave': {
          const wave = Math.sin(cell.col * 0.22 + timeSeconds * 2.8) * Math.cos(cell.row * 0.18 + timeSeconds * 1.9);
          const reveal = easeOutCubic(clamp((progress - dirOrder * 0.35) / 0.45, 0, 1));
          const amp = (4 + moveFactor * 16);
          x += Math.sin(cell.row * 0.2 + timeSeconds * 2.2) * amp * 0.45;
          y += wave * amp;
          scale *= 0.9 + wave * 0.16 * moveFactor;
          alpha *= reveal;
          break;
        }

        case 'glitch-reveal': {
          const band = Math.floor(cell.row / 3);
          const bandNoise = Math.sin(band * 12.9898 + Math.floor(timeSeconds * 18) * 78.233) * 43758.5453;
          const bandRand = bandNoise - Math.floor(bandNoise);
          const reveal = easeOutCubic(clamp((progress - cell.seed * 0.25) / 0.5, 0, 1));

          if (bandRand > 0.72 && glitchIntensity > 0.05) {
            x += (bandRand - 0.86) * 180 * glitchIntensity;
            char = String(Math.floor(bandRand * 10) % 10);
          }
          alpha *= reveal;
          break;
        }

        case 'floating-numbers': {
          const driftX = Math.sin(timeSeconds * 1.4 + cell.seed * 18.0) * (1.5 + moveFactor * 6.5);
          const driftY = Math.cos(timeSeconds * 1.1 + cell.col * 0.3 + cell.row * 0.25) * (1.5 + moveFactor * 6.5);
          x += driftX;
          y += driftY;
          const fadeIn = easeOutCubic(clamp(progress / 0.35, 0, 1));
          alpha *= fadeIn * (0.85 + 0.15 * Math.sin(timeSeconds * 2.6 + cell.seed * 20));
          break;
        }

        case 'dissolve': {
          // 0..0.35 crisp, 0.35..0.68 dissolved outward, 0.68..1.0 reformed
          let scatter = 0;
          if (progress < 0.25) {
            scatter = 0;
          } else if (progress < 0.55) {
            scatter = easeInOutCubic((progress - 0.25) / 0.3);
          } else if (progress < 0.85) {
            scatter = 1 - easeInOutCubic((progress - 0.55) / 0.3);
          } else {
            scatter = 0;
          }
          const mul = scatter * (0.45 + particleFactor * 0.85);
          x += cell.scatterX * mul * 0.55;
          y += cell.scatterY * mul * 0.55;
          alpha *= clamp(1 - scatter * 0.48, 0.12, 1);
          break;
        }
      }

      if (alpha < 0.03) continue;

      if (numbers.letterSpacing !== 0) {
        x += (cell.col - cols / 2) * numbers.letterSpacing * 0.18;
      }

      // Gentle ambient digit flicker when random movement is enabled
      if (randomMove && animation.preset !== 'digital-reveal' && Math.sin(timeSeconds * 6 + cell.seed * 90) > 0.96) {
        char = numbers.mode === 'binary'
          ? (char === '1' ? '0' : '1')
          : String((parseInt(char, 10) + 1 || 1) % 10);
      }

      ctx.fillStyle = resolveCellColor(
        cell.r,
        cell.g,
        cell.b,
        cell.brightness,
        cell.edge,
        color,
        alpha
      );

      if (Math.abs(scale - 1) > 0.08) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        ctx.fillText(char, 0, 0);
        ctx.restore();
      } else {
        ctx.fillText(char, x, y);
      }
    }

    // Optional subtle scanline overlay for glitch preset
    if (animation.preset === 'glitch-reveal' && glitchIntensity > 0.1) {
      ctx.fillStyle = `rgba(34, 211, 238, ${0.06 * glitchIntensity})`;
      const scanY = (timeSeconds * 320) % canvasHeight;
      ctx.fillRect(0, scanY, canvasWidth, 4);
    }

    ctx.restore();
  }
}
