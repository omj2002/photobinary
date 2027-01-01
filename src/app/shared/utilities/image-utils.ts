import { ColorSettings } from '../models/studio.models';

export function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/** Deterministic pseudo-random number in [0, 1) */
export function hash2D(x: number, y: number): number {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const secs = Math.floor(s % 60);
  const tenths = Math.floor((s % 1) * 10);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map(c => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function resolveCellColor(
  r: number,
  g: number,
  b: number,
  brightness: number,
  edge: number,
  settings: ColorSettings,
  alpha: number
): string {
  const a = clamp(alpha, 0, 1);
  switch (settings.mode) {
    case 'rgb': {
      const boost = edge > 0.35 ? 1.2 : 1.0;
      return `rgba(${clamp(Math.round(r * boost), 0, 255)}, ${clamp(Math.round(g * boost), 0, 255)}, ${clamp(Math.round(b * boost), 0, 255)}, ${a})`;
    }
    case 'matrix-green': {
      const lum = clamp(brightness * 1.15 + edge * 0.25, 0, 1);
      const red = Math.round(lum > 0.82 ? (lum - 0.82) * 5.2 * 180 : lum * 18);
      const green = Math.round(55 + lum * 200);
      const blue = Math.round(lum > 0.85 ? (lum - 0.85) * 6 * 160 : lum * 32);
      return `rgba(${clamp(red, 0, 255)}, ${clamp(green, 0, 255)}, ${clamp(blue, 0, 255)}, ${a})`;
    }
    case 'white': {
      const v = Math.round(clamp(brightness * 255 + edge * 45, 0, 255));
      return `rgba(${v}, ${v}, ${v}, ${a})`;
    }
    case 'monochrome': {
      const v = Math.round(clamp(35 + brightness * 215 + edge * 35, 0, 255));
      return `rgba(${v}, ${v}, ${Math.min(255, v + 4)}, ${a})`;
    }
    case 'cyan': {
      const lum = clamp(brightness + edge * 0.28, 0, 1);
      const red = Math.round(lum * 110);
      const green = Math.round(90 + lum * 165);
      const blue = Math.round(135 + lum * 120);
      return `rgba(${clamp(red, 0, 255)}, ${clamp(green, 0, 255)}, ${clamp(blue, 0, 255)}, ${a})`;
    }
    case 'purple': {
      const lum = clamp(brightness + edge * 0.28, 0, 1);
      const red = Math.round(80 + lum * 165);
      const green = Math.round(25 + lum * 130);
      const blue = Math.round(130 + lum * 125);
      return `rgba(${clamp(red, 0, 255)}, ${clamp(green, 0, 255)}, ${clamp(blue, 0, 255)}, ${a})`;
    }
    case 'gold': {
      const lum = clamp(brightness + edge * 0.25, 0, 1);
      const red = Math.round(110 + lum * 145);
      const green = Math.round(70 + lum * 145);
      const blue = Math.round(10 + lum * 110);
      return `rgba(${clamp(red, 0, 255)}, ${clamp(green, 0, 255)}, ${clamp(blue, 0, 255)}, ${a})`;
    }
    case 'custom': {
      const rgb = hexToRgb(settings.customColor);
      const lum = clamp(0.25 + brightness * 0.95 + edge * 0.25, 0, 1.25);
      return `rgba(${clamp(Math.round(rgb.r * lum), 0, 255)}, ${clamp(Math.round(rgb.g * lum), 0, 255)}, ${clamp(Math.round(rgb.b * lum), 0, 255)}, ${a})`;
    }
  }
}

export function generateSamplePortraitDataUrl(): string {
  const w = 640;
  const h = 800;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark studio backdrop with rim light
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.36, 40, w * 0.5, h * 0.45, 480);
  bg.addColorStop(0, '#30344c');
  bg.addColorStop(0.55, '#12131f');
  bg.addColorStop(1, '#040407');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle rim light halo behind head
  const halo = ctx.createRadialGradient(w * 0.52, h * 0.34, 80, w * 0.52, h * 0.34, 240);
  halo.addColorStop(0, 'rgba(200, 220, 255, 0.32)');
  halo.addColorStop(1, 'rgba(200, 220, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  // Shoulders
  const shoulders = ctx.createLinearGradient(0, h * 0.62, w, h * 0.65);
  shoulders.addColorStop(0, '#141726');
  shoulders.addColorStop(0.28, '#4a5068');
  shoulders.addColorStop(0.5, '#25293a');
  shoulders.addColorStop(0.75, '#68708e');
  shoulders.addColorStop(1, '#0e1018');
  ctx.fillStyle = shoulders;
  ctx.beginPath();
  ctx.moveTo(40, h);
  ctx.quadraticCurveTo(100, h * 0.64, w * 0.37, h * 0.61);
  ctx.lineTo(w * 0.63, h * 0.61);
  ctx.quadraticCurveTo(w - 100, h * 0.64, w - 40, h);
  ctx.closePath();
  ctx.fill();

  // Collar highlight
  ctx.strokeStyle = 'rgba(220, 232, 255, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.38, h * 0.62);
  ctx.lineTo(w * 0.5, h * 0.78);
  ctx.lineTo(w * 0.62, h * 0.62);
  ctx.stroke();

  // Neck
  const neck = ctx.createLinearGradient(w * 0.42, 0, w * 0.58, 0);
  neck.addColorStop(0, '#2a2e3d');
  neck.addColorStop(0.45, '#8a90a6');
  neck.addColorStop(0.7, '#d0d5e6');
  neck.addColorStop(1, '#323648');
  ctx.fillStyle = neck;
  ctx.fillRect(w * 0.415, h * 0.50, w * 0.17, h * 0.15);

  // Under-chin shadow
  ctx.fillStyle = 'rgba(10, 12, 20, 0.55)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.53, 62, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair back volume
  const hairGrad = ctx.createRadialGradient(w * 0.5, h * 0.25, 40, w * 0.5, h * 0.3, 195);
  hairGrad.addColorStop(0, '#3a3f54');
  hairGrad.addColorStop(0.7, '#141621');
  hairGrad.addColorStop(1, '#090a10');
  ctx.fillStyle = hairGrad;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.31, 148, 178, 0, 0, Math.PI * 2);
  ctx.fill();

  // Face sculpted shading
  const face = ctx.createRadialGradient(w * 0.55, h * 0.35, 18, w * 0.49, h * 0.39, 175);
  face.addColorStop(0, '#ffffff');
  face.addColorStop(0.32, '#dce1ee');
  face.addColorStop(0.65, '#8d94ad');
  face.addColorStop(0.92, '#3a3f52');
  face.addColorStop(1, '#1d202c');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, h * 0.19);
  ctx.bezierCurveTo(w * 0.67, h * 0.19, w * 0.70, h * 0.36, w * 0.65, h * 0.47);
  ctx.bezierCurveTo(w * 0.61, h * 0.54, w * 0.54, h * 0.57, w * 0.5, h * 0.57);
  ctx.bezierCurveTo(w * 0.46, h * 0.57, w * 0.39, h * 0.54, w * 0.35, h * 0.47);
  ctx.bezierCurveTo(w * 0.30, h * 0.36, w * 0.33, h * 0.19, w * 0.5, h * 0.19);
  ctx.closePath();
  ctx.fill();

  // Hair front swoop
  ctx.fillStyle = '#12141e';
  ctx.beginPath();
  ctx.moveTo(w * 0.31, h * 0.30);
  ctx.bezierCurveTo(w * 0.33, h * 0.12, w * 0.67, h * 0.10, w * 0.70, h * 0.31);
  ctx.bezierCurveTo(w * 0.64, h * 0.22, w * 0.48, h * 0.24, w * 0.31, h * 0.30);
  ctx.closePath();
  ctx.fill();

  // Eyebrows
  ctx.strokeStyle = '#181a24';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w * 0.37, h * 0.338);
  ctx.quadraticCurveTo(w * 0.42, h * 0.320, w * 0.465, h * 0.335);
  ctx.moveTo(w * 0.535, h * 0.335);
  ctx.quadraticCurveTo(w * 0.58, h * 0.320, w * 0.63, h * 0.338);
  ctx.stroke();

  // Eyes (socket shadow, sclera, iris, catchlight)
  const drawEye = (cx: number, cy: number) => {
    ctx.fillStyle = 'rgba(20, 24, 38, 0.42)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 32, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f2f5ff';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 24, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1a2033';
    ctx.beginPath();
    ctx.arc(cx + 1, cy, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#07090f';
    ctx.beginPath();
    ctx.arc(cx + 1, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx - 2, cy - 3, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#11131b';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 24, 11, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  };
  drawEye(w * 0.42, h * 0.365);
  drawEye(w * 0.58, h * 0.365);

  // Nose bridge highlight & shadow
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(w * 0.51, h * 0.35);
  ctx.lineTo(w * 0.51, h * 0.44);
  ctx.stroke();

  ctx.fillStyle = 'rgba(25, 28, 42, 0.35)';
  ctx.beginPath();
  ctx.ellipse(w * 0.49, h * 0.452, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Lips
  ctx.fillStyle = '#5c6278';
  ctx.beginPath();
  ctx.moveTo(w * 0.435, h * 0.495);
  ctx.quadraticCurveTo(w * 0.5, h * 0.480, w * 0.565, h * 0.495);
  ctx.quadraticCurveTo(w * 0.5, h * 0.525, w * 0.435, h * 0.495);
  ctx.fill();

  ctx.strokeStyle = '#252938';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.435, h * 0.496);
  ctx.quadraticCurveTo(w * 0.5, h * 0.502, w * 0.565, h * 0.496);
  ctx.stroke();

  // Rim highlight on right cheek
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w * 0.66, h * 0.33);
  ctx.quadraticCurveTo(w * 0.67, h * 0.44, w * 0.61, h * 0.51);
  ctx.stroke();

  return canvas.toDataURL('image/png');
}
