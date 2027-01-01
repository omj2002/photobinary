import { AnimationPreset, StudioPreset } from './studio.models';

export const ANIMATION_PRESETS: Array<{
  id: AnimationPreset;
  name: string;
  description: string;
  tag: string;
}> = [
  {
    id: 'matrix-rain',
    name: 'Matrix Rain',
    description: 'Numbers fall vertically and lock into the portrait.',
    tag: 'Vertical',
  },
  {
    id: 'digital-reveal',
    name: 'Digital Reveal',
    description: 'Progressive fade-in revealing the numeric silhouette.',
    tag: 'Smooth',
  },
  {
    id: 'particle-explosion',
    name: 'Particle Explosion',
    description: 'Numbers scatter outward and reconstruct the face.',
    tag: 'Dynamic',
  },
  {
    id: 'numeric-wave',
    name: 'Numeric Wave',
    description: 'Harmonic sine waves ripple across the portrait.',
    tag: 'Fluid',
  },
  {
    id: 'glitch-reveal',
    name: 'Glitch Reveal',
    description: 'Digital scanline distortion and RGB offset reveal.',
    tag: 'Cyber',
  },
  {
    id: 'floating-numbers',
    name: 'Floating Numbers',
    description: 'Gentle continuous drift preserving portrait structure.',
    tag: 'Ambient',
  },
  {
    id: 'dissolve',
    name: 'Dissolve',
    description: 'Image dissolves into drifting digits and reforms.',
    tag: 'Loop',
  },
];

export const BUILTIN_PRESETS: StudioPreset[] = [
  {
    id: 'matrix-green',
    name: 'Matrix Green',
    description: 'Controlled phosphor green digits on deep obsidian.',
    accent: '#22c55e',
    settings: {
      numbers: { mode: 'digits', density: 82, fontSize: 10, mappingMode: 'edge-aware', facialDetail: 78, edgeIntensity: 60 },
      color: { mode: 'matrix-green', backgroundColor: '#050a06' },
      image: { contrast: 24, brightness: 4, sharpness: 30, invert: false },
      animation: { preset: 'matrix-rain', speed: 1.0, revealDuration: 6, movement: 20 },
    },
  },
  {
    id: 'digital-white',
    name: 'Digital White',
    description: 'Clean architectural typography in crisp white.',
    accent: '#f4f4f5',
    settings: {
      numbers: { mode: 'digits', density: 78, fontSize: 10, mappingMode: 'adaptive-density' },
      color: { mode: 'white', backgroundColor: '#09090b' },
      image: { contrast: 28, brightness: 8, sharpness: 25, grayscale: true },
      animation: { preset: 'digital-reveal', speed: 1.0, revealDuration: 5 },
    },
  },
  {
    id: 'cyber-blue',
    name: 'Cyber Blue',
    description: 'Electric cyan & deep slate neural scan aesthetic.',
    accent: '#22d3ee',
    settings: {
      numbers: { mode: 'binary', density: 74, fontSize: 11, mappingMode: 'edge-aware' },
      color: { mode: 'cyan', backgroundColor: '#040914' },
      image: { contrast: 26, brightness: 10, sharpness: 35 },
      animation: { preset: 'numeric-wave', speed: 1.0, revealDuration: 5 },
    },
  },
  {
    id: 'neon-purple',
    name: 'Neon Purple',
    description: 'Futuristic violet glow with drifting numeric particles.',
    accent: '#a855f7',
    settings: {
      numbers: { mode: 'digits', density: 72, fontSize: 11, mappingMode: 'adaptive-density' },
      color: { mode: 'purple', backgroundColor: '#0a0514' },
      image: { contrast: 25, brightness: 8, sharpness: 25 },
      animation: { preset: 'floating-numbers', speed: 1.0, revealDuration: 5 },
    },
  },
  {
    id: 'minimal-mono',
    name: 'Minimal Monochrome',
    description: 'High-contrast gallery-grade numeric portrait.',
    accent: '#a1a1aa',
    settings: {
      numbers: { mode: 'digits', density: 84, fontSize: 9, mappingMode: 'contrast' },
      color: { mode: 'monochrome', backgroundColor: '#0c0c0e' },
      image: { contrast: 38, brightness: 5, grayscale: true, sharpness: 40 },
      animation: { preset: 'digital-reveal', speed: 0.9, revealDuration: 4 },
    },
  },
  {
    id: 'rgb-glitch',
    name: 'RGB Glitch',
    description: 'Full-color photo reconstruction with glitch transitions.',
    accent: '#f43f5e',
    settings: {
      numbers: { mode: 'random', density: 70, fontSize: 11, mappingMode: 'brightness' },
      color: { mode: 'rgb', backgroundColor: '#050507' },
      image: { contrast: 20, brightness: 6, saturation: 25, sharpness: 20 },
      animation: { preset: 'glitch-reveal', speed: 1.2, revealDuration: 5 },
    },
  },
  {
    id: 'golden-numbers',
    name: 'Golden Numbers',
    description: 'Warm amber & gold editorial portrait on dark charcoal.',
    accent: '#f59e0b',
    settings: {
      numbers: { mode: 'digits', density: 76, fontSize: 11, mappingMode: 'adaptive-density' },
      color: { mode: 'gold', backgroundColor: '#0d0904' },
      image: { contrast: 30, brightness: 8, sharpness: 30 },
      animation: { preset: 'particle-explosion', speed: 0.95, revealDuration: 6 },
    },
  },
  {
    id: 'cinematic-black',
    name: 'Cinematic Black',
    description: 'Moody dissolve animation with deep shadows.',
    accent: '#60a5fa',
    settings: {
      numbers: { mode: 'digits', density: 80, fontSize: 10, mappingMode: 'edge-aware' },
      color: { mode: 'custom', customColor: '#93c5fd', backgroundColor: '#020203' },
      image: { contrast: 42, brightness: -4, gamma: 1.15, sharpness: 45 },
      animation: { preset: 'dissolve', speed: 0.85, revealDuration: 7 },
    },
  },
];

export const FONT_FAMILIES = [
  { label: 'JetBrains Mono', value: "'JetBrains Mono', monospace" },
  { label: 'Courier New', value: "'Courier New', monospace" },
  { label: 'Space Grotesk', value: "'Space Grotesk', sans-serif" },
  { label: 'Inter', value: "'Inter', sans-serif" },
  { label: 'System Mono', value: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
];
