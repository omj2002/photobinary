import { Injectable } from '@angular/core';
import { RecentImage, StudioPreset, StudioSettings } from '../../shared/models/studio.models';

const DB_NAME = 'number-portrait-studio-db';
const DB_VERSION = 1;
const STORE_IMAGES = 'recent-images';
const STORE_PRESETS = 'custom-presets';

@Injectable({ providedIn: 'root' })
export class ProjectService {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private undoStack: StudioSettings[] = [];
  private redoStack: StudioSettings[] = [];
  private readonly maxHistory = 30;

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_IMAGES)) {
          db.createObjectStore(STORE_IMAGES, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PRESETS)) {
          db.createObjectStore(STORE_PRESETS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.dbPromise;
  }

  pushHistory(snapshot: StudioSettings): void {
    const cloned = structuredClone(snapshot);
    this.undoStack.push(cloned);
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undo(current: StudioSettings): StudioSettings | null {
    const prev = this.undoStack.pop();
    if (!prev) return null;
    this.redoStack.push(structuredClone(current));
    return prev;
  }

  redo(current: StudioSettings): StudioSettings | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push(structuredClone(current));
    return next;
  }

  clearHistory(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  async saveRecentImage(item: RecentImage): Promise<void> {
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_IMAGES, 'readwrite');
        const store = tx.objectStore(STORE_IMAGES);
        store.put(item);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Non-fatal if storage quota is full or blocked
    }
  }

  async getRecentImages(): Promise<RecentImage[]> {
    try {
      const db = await this.openDb();
      return await new Promise<RecentImage[]>((resolve, reject) => {
        const tx = db.transaction(STORE_IMAGES, 'readonly');
        const store = tx.objectStore(STORE_IMAGES);
        const req = store.getAll();
        req.onsuccess = () => {
          const items = (req.result as RecentImage[]).sort((a, b) => b.timestamp - a.timestamp);
          resolve(items.slice(0, 8));
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async removeRecentImage(id: string): Promise<void> {
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_IMAGES, 'readwrite');
        tx.objectStore(STORE_IMAGES).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore
    }
  }

  async saveCustomPreset(preset: StudioPreset): Promise<void> {
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_PRESETS, 'readwrite');
        tx.objectStore(STORE_PRESETS).put(preset);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore
    }
  }

  async getCustomPresets(): Promise<StudioPreset[]> {
    try {
      const db = await this.openDb();
      return await new Promise<StudioPreset[]>((resolve, reject) => {
        const tx = db.transaction(STORE_PRESETS, 'readonly');
        const req = tx.objectStore(STORE_PRESETS).getAll();
        req.onsuccess = () => resolve(req.result as StudioPreset[]);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async deleteCustomPreset(id: string): Promise<void> {
    try {
      const db = await this.openDb();
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_PRESETS, 'readwrite');
        tx.objectStore(STORE_PRESETS).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      // Ignore
    }
  }
}
