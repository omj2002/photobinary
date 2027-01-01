import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import gsap from 'gsap';
import * as THREE from 'three';
import {
  LucideAngularModule,
  Upload,
  Play,
  Pause,
  Square,
  RotateCcw,
  Undo2,
  Redo2,
  Download,
  Settings,
  Maximize2,
  Minimize2,
  ZoomIn,
  ZoomOut,
  Trash2,
  Sparkles,
  Sliders,
  Palette,
  Type,
  Film,
  Image as ImageIcon,
  Save,
  X,
  Columns2,
  Check,
  AlertCircle,
  Loader2,
  Plus,
} from 'lucide-angular';
import {
  AnimationDirection,
  AnimationPreset,
  BlendMode,
  ColorMode,
  CropPreset,
  DEFAULT_STUDIO_SETTINGS,
  ExportOptions,
  MappingMode,
  NumberMode,
  PortraitQuality,
  ProcessedGrid,
  RecentImage,
  StudioPreset,
  StudioSettings,
} from './shared/models/studio.models';
import { ANIMATION_PRESETS, BUILTIN_PRESETS, FONT_FAMILIES } from './shared/models/presets';
import { formatTime, generateSamplePortraitDataUrl } from './shared/utilities/image-utils';
import { ImageProcessingService } from './core/services/image-processing.service';
import { NumberEngineService } from './core/services/number-engine.service';
import { AnimationService } from './core/services/animation.service';
import { ExportService } from './core/services/export.service';
import { ProjectService } from './core/services/project.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('portraitCanvas') portraitCanvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('threeCanvas') threeCanvasRef?: ElementRef<HTMLCanvasElement>;
  @ViewChild('workspaceRef') workspaceRef?: ElementRef<HTMLElement>;
  @ViewChild('fileInput') fileInputRef?: ElementRef<HTMLInputElement>;

  // Icons exposed to template
  readonly icons = {
    Upload,
    Play,
    Pause,
    Square,
    RotateCcw,
    Undo2,
    Redo2,
    Download,
    Settings,
    Maximize2,
    Minimize2,
    ZoomIn,
    ZoomOut,
    Trash2,
    Sparkles,
    Sliders,
    Palette,
    Type,
    Film,
    ImageIcon,
    Save,
    X,
    Columns2,
    Check,
    AlertCircle,
    Loader2,
    Plus,
  };

  readonly builtinPresets = BUILTIN_PRESETS;
  readonly animationPresets = ANIMATION_PRESETS;
  readonly fontFamilies = FONT_FAMILIES;
  readonly cropPresets: CropPreset[] = ['free', '1:1', '4:5', '3:4', '16:9'];
  readonly colorModes: Array<{ id: ColorMode; label: string; swatch: string }> = [
    { id: 'cyan', label: 'Cyan', swatch: '#22d3ee' },
    { id: 'matrix-green', label: 'Matrix', swatch: '#22c55e' },
    { id: 'purple', label: 'Purple', swatch: '#a855f7' },
    { id: 'white', label: 'White', swatch: '#f4f4f5' },
    { id: 'monochrome', label: 'Mono', swatch: '#71717a' },
    { id: 'rgb', label: 'RGB', swatch: 'linear-gradient(135deg,#ef4444,#22c55e,#3b82f6)' },
    { id: 'gold', label: 'Gold', swatch: '#f59e0b' },
    { id: 'custom', label: 'Custom', swatch: 'conic-gradient(#7c3aed,#22d3ee,#f59e0b,#7c3aed)' },
  ];

  // App state
  projectName = signal('Untitled Numeric Portrait');
  settings = signal<StudioSettings>(structuredClone(DEFAULT_STUDIO_SETTINGS));
  activeTab = signal<'numbers' | 'image' | 'color' | 'animation'>('numbers');
  activePresetId = signal<string>('minimal-mono');
  customPresets = signal<StudioPreset[]>([]);
  recentImages = signal<RecentImage[]>([]);

  // Image & processing state
  currentImageSrc = signal<string | null>(null);
  currentImageName = signal<string>('');
  currentImageDims = signal<{ w: number; h: number } | null>(null);
  isProcessing = signal(false);
  isDragOver = signal(false);
  errorMessage = signal<string | null>(null);
  toastMessage = signal<string | null>(null);

  // Canvas & workspace state
  zoomLevel = signal(1.0);
  compareMode = signal(false);
  compareSplit = signal(50);
  isFullscreen = signal(false);
  showExportModal = signal(false);
  showPresetModal = signal(false);
  newPresetName = signal('');
  isExporting = signal(false);
  exportProgress = signal(0);

  exportOptions = signal<ExportOptions>({
    format: 'png',
    scale: 2,
    transparentBackground: false,
    duration: 5,
    quality: 0.9,
    fps: 30,
  });

  readonly formattedCurrentTime = computed(() => formatTime(this.anim.currentTime()));
  readonly formattedDuration = computed(() => formatTime(this.anim.duration()));
  readonly progressPercent = computed(() => Math.round(this.anim.progress() * 100));

  private currentImgElement: HTMLImageElement | null = null;
  private processedGrid: ProcessedGrid | null = null;
  private processTimer: ReturnType<typeof setTimeout> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  // Three.js optional ambient particles
  private threeRenderer: THREE.WebGLRenderer | null = null;
  private threeScene: THREE.Scene | null = null;
  private threeCamera: THREE.PerspectiveCamera | null = null;
  private threePoints: THREE.Points | null = null;

  constructor(
    public anim: AnimationService,
    private imageProcessor: ImageProcessingService,
    private numberEngine: NumberEngineService,
    private exportService: ExportService,
    private projectService: ProjectService
  ) {}

  async ngOnInit(): Promise<void> {
    const [recents, customs] = await Promise.all([
      this.projectService.getRecentImages(),
      this.projectService.getCustomPresets(),
    ]);
    this.recentImages.set(recents);
    this.customPresets.set(customs);

    // Load a crisp procedural portrait on first launch so the studio is immediately alive
    const sampleUrl = generateSamplePortraitDataUrl();
    await this.loadImageFromSrc(sampleUrl, 'Studio Sample Portrait.png', false);
  }

  ngAfterViewInit(): void {
    this.startRenderLoop();
    gsap.from('.topbar', { y: -16, opacity: 0, duration: 0.45, ease: 'power2.out' });
    gsap.from('.sidebar-left', { x: -16, opacity: 0, duration: 0.45, ease: 'power2.out', delay: 0.05 });
    gsap.from('.sidebar-right', { x: 16, opacity: 0, duration: 0.45, ease: 'power2.out', delay: 0.05 });
  }

  ngOnDestroy(): void {
    this.anim.stopLoop();
    this.imageProcessor.dispose();
    this.disposeThree();
    if (this.processTimer) clearTimeout(this.processTimer);
    if (this.toastTimer) clearTimeout(this.toastTimer);
  }

  // ---- File Upload & Image Handling ----
  triggerFileInput(): void {
    this.fileInputRef?.nativeElement.click();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.handleFile(file);
    input.value = '';
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver.set(true);
  }

  onDragLeave(): void {
    this.isDragOver.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) this.handleFile(file);
  }

  private handleFile(file: File): void {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      this.errorMessage.set('Unsupported file format. Please upload JPG, JPEG, PNG, or WEBP.');
      return;
    }
    if (file.size > 18 * 1024 * 1024) {
      this.errorMessage.set('Image is too large (max 18 MB). Please choose a smaller file.');
      return;
    }
    this.errorMessage.set(null);

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      await this.loadImageFromSrc(dataUrl, file.name, true);
    };
    reader.onerror = () => {
      this.errorMessage.set('Could not read the selected file. Please try again.');
    };
    reader.readAsDataURL(file);
  }

  async loadImageFromSrc(src: string, name: string, saveToRecent: boolean): Promise<void> {
    this.isProcessing.set(true);
    this.errorMessage.set(null);
    try {
      const img = await this.imageProcessor.loadImageElement(src);
      this.currentImgElement = img;
      this.currentImageSrc.set(src);
      this.currentImageName.set(name);
      this.currentImageDims.set({ w: img.naturalWidth, h: img.naturalHeight });

      if (saveToRecent) {
        const recent: RecentImage = {
          id: `${Date.now()}`,
          name,
          dataUrl: src,
          width: img.naturalWidth,
          height: img.naturalHeight,
          timestamp: Date.now(),
        };
        await this.projectService.saveRecentImage(recent);
        const list = await this.projectService.getRecentImages();
        this.recentImages.set(list);
      }

      await this.reprocessGrid();
      // Always display the completed final portrait and stay PAUSED
      this.anim.showCompleted();
    } catch (err) {
      this.errorMessage.set(err instanceof Error ? err.message : 'Image loading failed.');
    } finally {
      this.isProcessing.set(false);
    }
  }

  async selectRecentImage(item: RecentImage): Promise<void> {
    await this.loadImageFromSrc(item.dataUrl, item.name, false);
  }

  async removeRecentImage(event: Event, id: string): Promise<void> {
    event.stopPropagation();
    await this.projectService.removeRecentImage(id);
    const list = await this.projectService.getRecentImages();
    this.recentImages.set(list);
  }

  removeCurrentImage(): void {
    this.currentImgElement = null;
    this.processedGrid = null;
    this.currentImageSrc.set(null);
    this.currentImageName.set('');
    this.currentImageDims.set(null);
    const canvas = this.portraitCanvasRef?.nativeElement;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  async loadSamplePortrait(): Promise<void> {
    const sampleUrl = generateSamplePortraitDataUrl();
    await this.loadImageFromSrc(sampleUrl, 'Studio Sample Portrait.png', false);
    this.showToast('Sample portrait loaded');
  }

  // ---- Processing & Rendering ----
  scheduleReprocess(delayMs = 55): void {
    if (this.processTimer) clearTimeout(this.processTimer);
    this.processTimer = setTimeout(() => {
      this.reprocessGrid();
    }, delayMs);
  }

  async reprocessGrid(): Promise<void> {
    if (!this.currentImgElement) return;
    this.isProcessing.set(true);
    try {
      const s = this.settings();
      const { width, height } = this.imageProcessor.computeCanvasSize(
        this.currentImgElement.naturalWidth,
        this.currentImgElement.naturalHeight,
        s.image.cropPreset
      );

      const canvas = this.portraitCanvasRef?.nativeElement;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }

      const grid = await this.imageProcessor.processImage(
        this.currentImgElement,
        width,
        height,
        s.numbers,
        s.image
      );
      this.processedGrid = grid;
    } finally {
      this.isProcessing.set(false);
    }
  }

  private startRenderLoop(): void {
    this.anim.startLoop((progress, elapsed) => {
      const canvas = this.portraitCanvasRef?.nativeElement;
      if (!canvas || !this.processedGrid) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.numberEngine.renderFrame(ctx, this.processedGrid, this.settings(), progress, elapsed, {
        sourceImage: this.currentImgElement,
      });
      ctx.restore();

      if (this.settings().animation.threeParticles) {
        this.renderThreeParticles(elapsed);
      }
    });
  }

  // ---- Optional Three.js Particle Effect Overlay ----
  private initThree(): void {
    const canvas = this.threeCanvasRef?.nativeElement;
    if (!canvas || this.threeRenderer) return;
    const width = canvas.clientWidth || 640;
    const height = canvas.clientHeight || 480;

    this.threeRenderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.threeRenderer.setSize(width, height, false);
    this.threeScene = new THREE.Scene();
    this.threeCamera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    this.threeCamera.position.z = 120;

    const count = 420;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 220;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 160;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 120;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: 0x22d3ee,
      size: 1.6,
      transparent: true,
      opacity: 0.55,
    });
    this.threePoints = new THREE.Points(geometry, material);
    this.threeScene.add(this.threePoints);
  }

  private renderThreeParticles(elapsed: number): void {
    if (!this.threeRenderer) this.initThree();
    if (!this.threeRenderer || !this.threeScene || !this.threeCamera || !this.threePoints) return;

    this.threePoints.rotation.y = elapsed * 0.08;
    this.threePoints.rotation.x = Math.sin(elapsed * 0.12) * 0.15;
    this.threeRenderer.render(this.threeScene, this.threeCamera);
  }

  private disposeThree(): void {
    if (this.threePoints) {
      this.threePoints.geometry.dispose();
      (this.threePoints.material as THREE.Material).dispose();
      this.threePoints = null;
    }
    this.threeRenderer?.dispose();
    this.threeRenderer = null;
    this.threeScene = null;
    this.threeCamera = null;
  }

  // ---- Settings Updates with Undo/Redo ----
  private recordHistory(): void {
    this.projectService.pushHistory(this.settings());
  }

  updateNumber<K extends keyof StudioSettings['numbers']>(
    key: K,
    value: StudioSettings['numbers'][K],
    reprocess = true
  ): void {
    this.recordHistory();
    this.settings.update((s) => ({ ...s, numbers: { ...s.numbers, [key]: value } }));
    if (reprocess) this.scheduleReprocess(40);
  }

  updateImage<K extends keyof StudioSettings['image']>(
    key: K,
    value: StudioSettings['image'][K]
  ): void {
    this.recordHistory();
    this.settings.update((s) => ({ ...s, image: { ...s.image, [key]: value } }));
    this.scheduleReprocess(45);
  }

  updateColor<K extends keyof StudioSettings['color']>(
    key: K,
    value: StudioSettings['color'][K]
  ): void {
    this.recordHistory();
    this.settings.update((s) => ({ ...s, color: { ...s.color, [key]: value } }));
  }

  updateAnimation<K extends keyof StudioSettings['animation']>(
    key: K,
    value: StudioSettings['animation'][K]
  ): void {
    this.recordHistory();
    this.settings.update((s) => ({ ...s, animation: { ...s.animation, [key]: value } }));
    if (key === 'speed') this.anim.speed.set(value as number);
    if (key === 'revealDuration') this.anim.duration.set(value as number);
    if (key === 'loop') this.anim.loop.set(value as boolean);
    if (key === 'preset') this.anim.showCompleted();
    if (key === 'threeParticles') {
      if (value) {
        setTimeout(() => this.initThree(), 0);
      } else {
        this.disposeThree();
      }
    }
  }

  applyPreset(preset: StudioPreset): void {
    this.recordHistory();
    const cur = this.settings();
    const next: StudioSettings = {
      numbers: { ...cur.numbers, ...preset.settings.numbers },
      image: { ...cur.image, ...preset.settings.image },
      color: { ...cur.color, ...preset.settings.color },
      animation: { ...cur.animation, ...preset.settings.animation },
    };
    this.settings.set(next);
    this.activePresetId.set(preset.id);
    this.anim.speed.set(next.animation.speed);
    this.anim.duration.set(next.animation.revealDuration);
    this.anim.loop.set(next.animation.loop);
    this.anim.showCompleted();
    this.scheduleReprocess(20);
    this.showToast(`Applied "${preset.name}" preset`);
  }

  async saveCustomPreset(): Promise<void> {
    const name = this.newPresetName().trim();
    if (!name) return;
    const s = this.settings();
    const preset: StudioPreset = {
      id: `custom-${Date.now()}`,
      name,
      description: 'Saved local preset',
      accent: s.color.customColor || '#7c3aed',
      isCustom: true,
      settings: structuredClone(s),
    };
    await this.projectService.saveCustomPreset(preset);
    this.customPresets.set(await this.projectService.getCustomPresets());
    this.newPresetName.set('');
    this.showPresetModal.set(false);
    this.showToast(`Saved preset "${name}"`);
  }

  async deleteCustomPreset(event: Event, id: string): Promise<void> {
    event.stopPropagation();
    await this.projectService.deleteCustomPreset(id);
    this.customPresets.set(await this.projectService.getCustomPresets());
  }

  undo(): void {
    const prev = this.projectService.undo(this.settings());
    if (!prev) return;
    this.settings.set(prev);
    this.scheduleReprocess(20);
  }

  redo(): void {
    const next = this.projectService.redo(this.settings());
    if (!next) return;
    this.settings.set(next);
    this.scheduleReprocess(20);
  }

  resetAll(): void {
    this.recordHistory();
    this.settings.set(structuredClone(DEFAULT_STUDIO_SETTINGS));
    this.zoomLevel.set(1.0);
    this.anim.speed.set(1.0);
    this.anim.duration.set(5);
    this.anim.loop.set(true);
    this.anim.showCompleted();
    this.scheduleReprocess(20);
    this.showToast('All settings reset to defaults');
  }

  // ---- Workspace Controls ----
  zoomIn(): void {
    this.zoomLevel.update((z) => Math.min(2.4, Math.round((z + 0.15) * 100) / 100));
  }

  zoomOut(): void {
    this.zoomLevel.update((z) => Math.max(0.4, Math.round((z - 0.15) * 100) / 100));
  }

  resetZoom(): void {
    this.zoomLevel.set(1.0);
  }

  toggleFullscreen(): void {
    const el = this.workspaceRef?.nativeElement;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().then(() => this.isFullscreen.set(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => this.isFullscreen.set(false)).catch(() => {});
    }
  }

  onTimelineSeek(event: Event): void {
    const val = parseFloat((event.target as HTMLInputElement).value);
    this.anim.seek(val / 100);
  }

  // ---- Export ----
  async runExport(): Promise<void> {
    if (!this.processedGrid) {
      this.errorMessage.set('Upload an image first before exporting.');
      return;
    }
    const opts = this.exportOptions();
    if (opts.format === 'png') {
      this.exportService.exportPng(
        this.processedGrid,
        this.settings(),
        this.anim.progress(),
        { scale: opts.scale, transparentBackground: opts.transparentBackground },
        `${this.projectName().toLowerCase().replace(/\s+/g, '-') || 'number-portrait'}.png`
      );
      this.showToast('High-resolution PNG exported');
      this.showExportModal.set(false);
    } else {
      this.isExporting.set(true);
      this.exportProgress.set(0);
      try {
        await this.exportService.exportVideo(this.processedGrid, this.settings(), opts, (pct) => {
          this.exportProgress.set(pct);
        });
        this.showToast('WebM video exported successfully');
        this.showExportModal.set(false);
      } catch (err) {
        this.errorMessage.set(err instanceof Error ? err.message : 'Video export failed.');
      } finally {
        this.isExporting.set(false);
        this.exportProgress.set(0);
      }
    }
  }

  showToast(msg: string): void {
    this.toastMessage.set(msg);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastMessage.set(null), 2600);
  }

  canUndo(): boolean {
    return this.projectService.canUndo();
  }

  canRedo(): boolean {
    return this.projectService.canRedo();
  }

  onExportOption<K extends keyof ExportOptions>(key: K, value: ExportOptions[K]): void {
    this.exportOptions.update((o) => ({ ...o, [key]: value }));
  }

  // Helpers for template typed casting
  asNumberMode(v: string): NumberMode { return v as NumberMode; }
  asMappingMode(v: string): MappingMode { return v as MappingMode; }
  asAnimationPreset(v: string): AnimationPreset { return v as AnimationPreset; }
  asDirection(v: string): AnimationDirection { return v as AnimationDirection; }
  asQuality(v: string): PortraitQuality { return v as PortraitQuality; }
  asBlendMode(v: string): BlendMode { return v as BlendMode; }
}
