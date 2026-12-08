import type { Pack } from '../src/engine/types';
import { Game } from '../src/engine/game';
import { createState, defaultsFor } from '../src/engine/state';

const items = (prefix: string, n = 8) => Array.from({ length: n }, (_, i) => ({ c: `${prefix} ${i}`, e: `ligne ${i}` }));

export const PACKS: Pack[] = [
  {
    id: 'rocky',
    name: 'Rocky Linux',
    prompt: '$',
    lessons: [
      { id: 'rocky-1', title: 'Paquets', items: items('dnf') },
      { id: 'rocky-2', title: 'Réseau', items: items('ip') },
    ],
  },
  { id: 'git', name: 'Git', prompt: '❯', lessons: [{ id: 'git-1', title: 'Base', items: [...items('git', 7), { c: 'ls | wc', e: 'pipe' }] }] },
  { id: 'fr', name: 'Français', prompt: '›', defaultInMix: false, lessons: [{ id: 'fr-1', title: 'Mots', items: items('mot') }] },
];

export const DICT = ['les', 'fils', 'side', 'disks', 'lisse', 'file', 'kid', 'skis'];

/** Horloge manuelle. */
export function clock(start = new Date(2026, 11, 7, 14, 0).getTime()) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

export function makeGame(opts: { packs?: Pack[]; now?: () => number; seed?: number } = {}) {
  const packs = opts.packs ?? PACKS;
  const c = clock();
  let s = opts.seed ?? 1;
  const rng = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  const state = createState(defaultsFor(packs, 'azerty-pc'));
  const game = new Game(state, { packs, dictionary: DICT, now: opts.now ?? c.now, rng });
  const events: string[] = [];
  const toasts: string[] = [];
  game.on((e) => {
    events.push(e.type);
    if (e.type === 'toast') toasts.push(e.text);
  });
  return { game, clock: c, events, toasts };
}

/** Tape la ligne courante caractère par caractère, `gap` ms entre chaque frappe, puis Entrée. */
export function typeLine(g: Game, advance: (ms: number) => void, gap = 100, text?: string) {
  const target = text ?? g.current!.c;
  let v = g.run!.typed;
  for (const ch of target) {
    advance(gap);
    v = g.input(v + ch);
  }
  return g.submit();
}
