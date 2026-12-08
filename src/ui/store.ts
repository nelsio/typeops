/*
 * Pont entre le moteur (sans DOM) et Svelte : le store ré-émet le Game à chaque
 * changement (les stores Svelte considèrent un objet ré-émis comme modifié),
 * plus quelques signaux d'UI (toasts, secousse, palier de combo, focus).
 */

import { getContext } from 'svelte';
import { writable, type Readable, type Writable } from 'svelte/store';
import type { Game } from '../engine';
import type { SaveStatus } from '../storage';

export type View = 'train' | 'hist' | 'badges';

export interface Toast {
  id: number;
  text: string;
}

export interface Ui {
  game: Readable<Game>;
  /** Accès direct pour appeler les méthodes du moteur. */
  engine: Game;
  view: Writable<View>;
  saveStatus: Writable<SaveStatus>;
  storageLabel: string;
  toasts: Readable<Toast[]>;
  toast(text: string): void;
  /** Incrémenté à chaque Entrée refusée (animation « shake »). */
  shake: Readable<number>;
  /** Incrémenté à chaque palier de combo de 25. */
  combo: Readable<number>;
  /** Incrémenté pour demander le focus du champ de frappe. */
  focusRequest: Readable<number>;
  focusTerminal(): void;
  show(v: View): void;
}

let audio: AudioContext | null = null;
function beep() {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = 180;
    g.gain.value = 0.05;
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + 0.06);
  } catch {
    /* audio indisponible */
  }
}

export function createUi(game: Game, storageLabel: string): Ui {
  const gameStore = writable(game);
  const toasts = writable<Toast[]>([]);
  const shake = writable(0);
  const combo = writable(0);
  const focusRequest = writable(0);
  const view = writable<View>('train');
  let seq = 0;

  const toast = (text: string) => {
    const id = ++seq;
    toasts.update((t) => [...t, { id, text }]);
    setTimeout(() => toasts.update((t) => t.filter((x) => x.id !== id)), 3500);
  };

  game.on((e) => {
    switch (e.type) {
      case 'change':
        gameStore.set(game);
        break;
      case 'toast':
        toast(e.text);
        break;
      case 'shake':
        shake.update((n) => n + 1);
        break;
      case 'combo':
        combo.update((n) => n + 1);
        break;
      case 'error':
        if (game.state.options.sound) beep();
        break;
    }
  });

  const focusTerminal = () => focusRequest.update((n) => n + 1);

  return {
    game: { subscribe: gameStore.subscribe },
    engine: game,
    view,
    saveStatus: writable<SaveStatus>('idle'),
    storageLabel,
    toasts: { subscribe: toasts.subscribe },
    toast,
    shake: { subscribe: shake.subscribe },
    combo: { subscribe: combo.subscribe },
    focusRequest: { subscribe: focusRequest.subscribe },
    focusTerminal,
    show(v) {
      view.set(v);
      if (v === 'train') focusTerminal();
    },
  };
}

export const modeLabel: Record<string, string> = {
  lesson: 'leçon',
  mix: 'mix',
  learn: 'apprentissage',
  chrono: 'chrono',
  focus: 'défi ciblé',
};

/** Couleur par doigt (0..9), reprise du prototype. */
export const FINGER_COLORS = ['#e879a6', '#f59e0b', '#38bdf8', '#3ddc97', '#94a3b8', '#94a3b8', '#3ddc97', '#38bdf8', '#f59e0b', '#e879a6'];


export const UI_KEY = Symbol('typeops-ui');

/** Accès au pont UI depuis n'importe quel composant (fourni au montage, voir app.ts). */
export function useUi(): Ui {
  return getContext<Ui>(UI_KEY);
}
