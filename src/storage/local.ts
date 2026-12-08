/* Persistance locale v1 : IndexedDB via idb-keyval, repli localStorage. */

import { createStore, get, set, type UseStore } from 'idb-keyval';
import type { State } from '../engine/types';
import type { StorageAdapter } from './adapter';

export const STORAGE_KEY = 'typeops.state.v1';
/** Clé du prototype : reprise de sa progression si rien d'autre n'existe. */
export const PROTOTYPE_KEY = 'typeops.proto.v1';

function localStore(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export class LocalAdapter implements StorageAdapter {
  label = 'Sauvegarde locale';
  private idb: UseStore | null = null;

  constructor() {
    try {
      if (globalThis.indexedDB) this.idb = createStore('typeops', 'state');
    } catch {
      this.idb = null;
    }
  }

  /** Renvoie la copie la plus récente (`updatedAt`) entre IndexedDB et localStorage. */
  async load(): Promise<unknown> {
    let fromIdb: unknown = null;
    if (this.idb) {
      try {
        fromIdb = (await get(STORAGE_KEY, this.idb)) ?? null;
      } catch {
        this.idb = null;
      }
    }
    const ls = localStore();
    const read = (key: string): unknown => {
      try {
        const raw = ls?.getItem(key);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null; // entrée illisible
      }
    };
    const fromLs = read(STORAGE_KEY);
    const stamp = (v: unknown) => (v && typeof v === 'object' ? Number((v as { updatedAt?: unknown }).updatedAt) || 0 : -1);
    const best = stamp(fromLs) > stamp(fromIdb) ? fromLs : fromIdb;
    return best ?? read(PROTOTYPE_KEY);
  }

  saveNow(state: State): void {
    localStore()?.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  async save(state: State): Promise<void> {
    // Copie JSON : détache l'état des objets vivants (et des proxys éventuels de l'UI).
    const snapshot = JSON.parse(JSON.stringify(state)) as State;
    if (this.idb) {
      try {
        await set(STORAGE_KEY, snapshot, this.idb);
        return;
      } catch {
        this.idb = null;
        this.label = 'Sauvegarde locale (repli)';
      }
    }
    const ls = localStore();
    if (!ls) throw new Error('Aucun stockage local disponible');
    ls.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  }
}
