import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class AnimationService {
  // Default state: PAUSED on the completed final portrait (progress = 1)
  readonly isPlaying = signal(false);
  readonly currentTime = signal(5);
  readonly progress = signal(1);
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
    if (this.progress() >= 0.999) {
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

  /** Stop returns to the completed static portrait and stays paused. */
  stop(): void {
    this.isPlaying.set(false);
    this.progress.set(1);
    this.currentTime.set(this.duration());
  }

  /** Show final completed portrait immediately without autoplaying. */
  showCompleted(): void {
    this.isPlaying.set(false);
    this.progress.set(1);
    this.currentTime.set(this.duration());
  }

  /** Restart animation from the beginning and play. */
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
