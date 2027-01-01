import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class AnimationService {
  readonly isPlaying = signal(true);
  readonly currentTime = signal(0);
  readonly progress = signal(0);
  readonly duration = signal(5);
  readonly speed = signal(1.0);
  readonly loop = signal(true);

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private onFrameCallback: ((progress: number, elapsed: number) => void) | null = null;

  startLoop(onFrame: (progress: number, elapsed: number) => void): void {
    this.stopLoop();
    this.onFrameCallback = onFrame;
    this.lastTimestamp = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - this.lastTimestamp) / 1000);
      this.lastTimestamp = now;

      if (this.isPlaying()) {
        const dur = Math.max(0.5, this.duration());
        let nextTime = this.currentTime() + dt * this.speed();

        if (nextTime >= dur) {
          if (this.loop()) {
            nextTime = nextTime % dur;
          } else {
            nextTime = dur;
            this.isPlaying.set(false);
          }
        }
        this.currentTime.set(nextTime);
        this.progress.set(nextTime / dur);
      }

      this.onFrameCallback?.(this.progress(), now / 1000);
      this.rafId = requestAnimationFrame(tick);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  play(): void {
    if (this.progress() >= 1 && !this.loop()) {
      this.currentTime.set(0);
      this.progress.set(0);
    }
    this.isPlaying.set(true);
  }

  pause(): void {
    this.isPlaying.set(false);
  }

  togglePlay(): void {
    if (this.isPlaying()) {
      this.pause();
    } else {
      this.play();
    }
  }

  stop(): void {
    this.isPlaying.set(false);
    this.currentTime.set(0);
    this.progress.set(0);
  }

  reset(): void {
    this.currentTime.set(0);
    this.progress.set(0);
    this.isPlaying.set(true);
  }

  seek(progress: number): void {
    const clamped = Math.max(0, Math.min(1, progress));
    this.progress.set(clamped);
    this.currentTime.set(clamped * Math.max(0.5, this.duration()));
  }
}
