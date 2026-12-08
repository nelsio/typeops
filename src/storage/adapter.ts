/*
 * Couche de persistance abstraite (section 7.7). L'UI ne connaît que StorageAdapter :
 * passer du local (v1) au serveur (v2, RemoteAdapter) ne touche pas l'UI.
 */

import type { State } from '../engine/types';

export interface StorageAdapter {
  /** Libellé affiché dans l'en-tête (« Sauvegarde locale »). */
  readonly label: string;
  /** Données brutes sauvegardées (à passer à migrate()), ou null si rien. */
  load(): Promise<unknown>;
  save(state: State): Promise<void>;
  /**
   * Écriture synchrone de secours (fermeture d'onglet : une écriture asynchrone
   * lancée sur `pagehide` n'a pas toujours le temps d'aboutir). Optionnelle.
   */
  saveNow?(state: State): void;
}

/** Adaptateur en mémoire, pour les tests. */
export class MemoryAdapter implements StorageAdapter {
  readonly label = 'Mémoire';
  data: unknown = null;
  writes = 0;
  async load() {
    return this.data === null ? null : structuredClone(this.data);
  }
  async save(state: State) {
    this.writes++;
    this.data = JSON.parse(JSON.stringify(state));
  }
}

export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error';

/**
 * Regroupe les demandes d'écriture : débounce (`delayMs`), une seule écriture
 * à la fois ; une demande arrivée pendant une écriture en relance une après.
 */
export class SaveScheduler {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writing: Promise<void> | null = null;
  private dirty = false;
  private latest: State | null = null;
  status: SaveStatus = 'idle';

  constructor(
    private readonly adapter: StorageAdapter,
    private readonly delayMs = 1500,
    private readonly onStatus: (s: SaveStatus) => void = () => {},
  ) {}

  private setStatus(s: SaveStatus) {
    this.status = s;
    this.onStatus(s);
  }

  request(state: State) {
    this.latest = state;
    this.dirty = true;
    if (this.status !== 'saving') this.setStatus('pending');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.run();
    }, this.delayMs);
  }

  /** Fermeture d'onglet : écriture synchrone de secours si quelque chose est en attente ou en cours. */
  flushSync() {
    if (!this.latest || (!this.dirty && !this.writing)) return;
    try {
      this.adapter.saveNow?.(this.latest);
    } catch {
      /* best effort */
    }
    void this.flush();
  }

  /** Écrit immédiatement ce qui est en attente (fermeture d'onglet, import…). */
  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    await this.run();
  }

  private async run(): Promise<void> {
    if (this.writing) {
      await this.writing;
      if (this.dirty) return this.run();
      return;
    }
    if (!this.dirty || !this.latest) return;
    this.dirty = false;
    this.setStatus('saving');
    this.writing = this.adapter
      .save(this.latest)
      .then(() => this.setStatus(this.dirty ? 'pending' : 'saved'))
      .catch(() => this.setStatus('error'))
      .finally(() => {
        this.writing = null;
      });
    await this.writing;
    if (this.dirty && !this.timer) return this.run();
  }
}
