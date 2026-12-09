import { buildSeedDb } from './seed';
import { DEMO_TODAY } from '../domain/config';
import type { ActivityEntry, ScmDb } from '../domain/types';

const STORAGE_KEY = 'scm-demo-db-v1';

type Listener = () => void;

class ScmStore {
  private db: ScmDb;
  private listeners = new Set<Listener>();
  private seq = 0;

  constructor() {
    this.db = this.load();
  }

  private load(): ScmDb {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ScmDb;
        if (parsed.version === 1) {
          // Backfill demoToday for stores saved before this field existed
          if (!parsed.demoToday) parsed.demoToday = DEMO_TODAY;
          if (parsed.simulateSyncFailure === undefined) parsed.simulateSyncFailure = false;
          return parsed;
        }
      }
    } catch {
      /* corrupted state falls through to a fresh seed */
    }
    return buildSeedDb();
  }

  private persist(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.db));
    } catch {
      /* storage full or unavailable: keep running in memory */
    }
  }

  getSnapshot(): ScmDb {
    return this.db;
  }

  /** The current demo "today" — use this everywhere instead of the config constant. */
  getToday(): string {
    return this.db.demoToday ?? DEMO_TODAY;
  }

  advanceDays(days: number): void {
    const d = new Date(this.getToday() + 'T00:00:00');
    d.setDate(d.getDate() + days);
    const next = d.toISOString().slice(0, 10);
    this.mutate((draft) => { draft.demoToday = next; });
  }

  resetDate(): void {
    this.mutate((draft) => { draft.demoToday = DEMO_TODAY; });
  }

  toggleSimulateSyncFailure(): void {
    this.mutate((draft) => { draft.simulateSyncFailure = !draft.simulateSyncFailure; });
  }

  /** Mutations run on a clone; commit + persist + notify on success. */
  mutate<T>(fn: (draft: ScmDb) => T): T {
    const draft: ScmDb = structuredClone(this.db);
    const result = fn(draft);
    this.db = draft;
    this.persist();
    this.listeners.forEach((l) => l());
    return result;
  }

  nextId(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${Date.now().toString(36)}${this.seq}`;
  }

  log(entry: Omit<ActivityEntry, 'id' | 'timestamp'>, timestamp = new Date().toISOString()): void {
    this.mutate((draft) => {
      draft.activityLog.push({
        id: `A${Date.now()}${Math.random().toString(36).slice(2, 6)}`,
        timestamp,
        ...entry,
      });
    });
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  reset(): void {
    this.db = buildSeedDb();
    this.persist();
    this.listeners.forEach((l) => l());
  }
}

export const scmStore = new ScmStore();
