export type NumberMode = 'digits' | 'random' | 'binary' | 'custom';

export type MappingMode =
  | 'brightness'
  | 'contrast'
  | 'edge-aware'
  | 'random-texture'
  | 'adaptive-density';

export type ColorMode =
  | 'monochrome'
  | 'matrix-green'
  | 'white'
  | 'cyan'
  | 'purple'
  | 'rgb'
  | 'gold'
  | 'custom';

export type AnimationPreset =
  | 'matrix-rain'
  | 'digital-reveal'
  | 'particle-explosion'
  | 'numeric-wave'
  | 'glitch-reveal'
  | 'floating-numbers'
  | 'dissolve';

export type AnimationDirection = 'down' | 'up' | 'left' | 'right' | 'center-out';

export type CropPreset = 'free' | '1:1' | '4:5' | '16:9' | '3:4';

export interface NumberSettings {
  mode: NumberMode;
  customSequence: string;
  density: number; // 20..120 columns/scale factor
  fontSize: number; // 6..24 px
  fontFamily: string;
  letterSpacing: number; // -2..8 px
  opacity: number; // 0.1..1
  mappingMode: MappingMode;
}

export interface ImageSettings {
  brightness: number; // -100..100
  contrast: number; // -100..100
  exposure: number; // -100..100
  gamma: number; // 0.2..3.0
  saturation: number; // -100..100
  grayscale: boolean;
  sharpness: number; // 0..100
  invert: boolean;
  cropPreset: CropPreset;
  panX: number; // -100..100
  panY: number; // -100..100
  zoomImage: number; // 1..2.5
}

export interface ColorSettings {
  mode: ColorMode;
  customColor: string;
  backgroundColor: string;
  transparentBackground: boolean;
}

export interface AnimationSettings {
  preset: AnimationPreset;
  speed: number; // 0.2..3
  movement: number; // 0..100
  particleIntensity: number; // 0..100
  revealDuration: number; // 1..12 seconds
  direction: AnimationDirection;
  loop: boolean;
  randomMovement: boolean;
  threeParticles: boolean;
}

export interface StudioSettings {
  numbers: NumberSettings;
  image: ImageSettings;
  color: ColorSettings;
  animation: AnimationSettings;
}

export interface StudioPreset {
  id: string;
  name: string;
  description: string;
  accent: string;
  isCustom?: boolean;
  settings: Partial<{
    numbers: Partial<NumberSettings>;
    image: Partial<ImageSettings>;
    color: Partial<ColorSettings>;
    animation: Partial<AnimationSettings>;
  }>;
}

export interface RecentImage {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  timestamp: number;
}

export interface PortraitCell {
  col: number;
  row: number;
  x: number;
  y: number;
  brightness: number; // 0..1
  edge: number; // 0..1
  r: number;
  g: number;
  b: number;
  char: string;
  seed: number;
  scatterX: number;
  scatterY: number;
  fallOffset: number;
  scale: number;
}

export interface ProcessedGrid {
  cols: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  canvasWidth: number;
  canvasHeight: number;
  cells: PortraitCell[];
}

export interface ExportOptions {
  format: 'png' | 'webm';
  scale: 1 | 2 | 3;
  transparentBackground: boolean;
  duration: number; // seconds
  quality: number; // 0.5..1
  fps: 30 | 60;
}

export const DEFAULT_STUDIO_SETTINGS: StudioSettings = {
  numbers: {
    mode: 'digits',
    customSequence: '0123456789',
    density: 72,
    fontSize: 11,
    fontFamily: "'JetBrains Mono', monospace",
    letterSpacing: 0,
    opacity: 0.96,
    mappingMode: 'adaptive-density',
  },
  image: {
    brightness: 6,
    contrast: 22,
    exposure: 0,
    gamma: 1.0,
    saturation: 0,
    grayscale: false,
    sharpness: 25,
    invert: false,
    cropPreset: 'free',
    panX: 0,
    panY: 0,
    zoomImage: 1.0,
  },
  color: {
    mode: 'cyan',
    customColor: '#22d3ee',
    backgroundColor: '#05070c',
    transparentBackground: false,
  },
  animation: {
    preset: 'digital-reveal',
    speed: 1.0,
    movement: 35,
    particleIntensity: 40,
    revealDuration: 5,
    direction: 'down',
    loop: true,
    randomMovement: true,
    threeParticles: false,
  },
};
