/* État persistant : valeurs par défaut, migration, recalage des positions. */

import {
  HISTORY_CAP,
  SCHEMA_VERSION,
  type LayoutId,
  type LearnProgress,
  type LessonProgress,
  type Options,
  type Pack,
  type PackItem,
  type SessionMode,
  type SessionRecord,
  type State,
} from './types';
import { LAYOUTS } from './layouts';
import { accuracy, wpm } from './metrics';

export const DEFAULT_OPTIONS: Options = {
  blockOnError: false,
  sound: false,
  showKeyboard: true,
  learnTargetWpm: 20,
  learnLines: 3,
  learnMinAcc: 95,
  learnLineLength: 60,
  mixLength: 20,
  learnAccents: true,
  learnDigits: true,
  theme: 'auto',
};

export interface StateDefaults {
  layout: LayoutId;
  /** Packs cochés par défaut dans le mix. */
  mixSelection: string[];
  /** Pack affiché par défaut dans l'onglet Packs. */
  pack: string;
}

export function createState(d: StateDefaults): State {
  return {
    schemaVersion: SCHEMA_VERSION,
    xp: 0,
    totals: { lines: 0, ok: 0, err: 0, ms: 0, sessions: 0 },
    best: { wpm: 0, combo: 0 },
    lessons: {},
    history: [],
    days: [],
    miss: {},
    badges: {},
    flags: {},
    cnt: { perfect: 0, chrono: 0, mix: 0, alt: 0, pipe: 0 },
    options: { ...DEFAULT_OPTIONS },
    layout: d.layout,
    learn: {},
    mix: null,
    mixSelection: [...d.mixSelection],
    ui: { side: 'learn', pack: d.pack, current: 'learn' },
    pending: null,
    updatedAt: 0,
  };
}

/** Valeurs par défaut dérivées des packs chargés. */
export function defaultsFor(packs: readonly Pack[], layout: LayoutId): StateDefaults {
  return {
    layout,
    mixSelection: packs.filter((p) => p.defaultInMix !== false).map((p) => p.id),
    pack: packs[0]?.id ?? '',
  };
}

/** Hash FNV-1a 32 bits des commandes d'une leçon (détecte un pack modifié). */
export function hashItems(items: readonly PackItem[]): string {
  let h = 0x811c9dc5;
  const s = items.map((i) => i.c).join('\n');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Pack modifié (section 7.6) : si le hash d'une leçon change et que `pos`
 * dépasse la nouvelle longueur, on ramène `pos` à la longueur ; sinon on garde `pos`.
 */
export function reconcileLessons(state: State, packs: readonly Pack[]): void {
  for (const p of packs)
    for (const l of p.lessons) {
      const prog = state.lessons[l.id];
      if (!prog) continue;
      const h = hashItems(l.items);
      if (prog.contentHash !== h) {
        if (prog.pos > l.items.length) prog.pos = l.items.length;
        prog.contentHash = h;
      }
    }
}

export class MigrationError extends Error {}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const bool = (v: unknown, d = false) => (typeof v === 'boolean' ? v : d);
const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d);
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const rec = <T>(v: unknown): Record<string, T> => (isObj(v) ? (v as Record<string, T>) : {});

const MODES: SessionMode[] = ['lesson', 'mix', 'learn', 'chrono', 'focus'];
const isLayout = (v: unknown): v is LayoutId => typeof v === 'string' && v in LAYOUTS;

let seq = 0;
export function newId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `s-${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeRecord(v: unknown): SessionRecord | null {
  if (!isObj(v)) return null;
  const mode = MODES.includes(v.mode as SessionMode) ? (v.mode as SessionMode) : 'lesson';
  return {
    id: str(v.id) || newId(),
    t: num(v.t),
    lessonId: str(v.lessonId),
    title: str(v.title),
    mode,
    lines: num(v.lines),
    ok: num(v.ok),
    err: num(v.err),
    ms: num(v.ms),
    wpm: num(v.wpm),
    acc: num(v.acc, 100),
    xp: num(v.xp),
    maxCombo: num(v.maxCombo),
    from: num(v.from),
    to: num(v.to),
    completed: bool(v.completed),
  };
}

function normalizeLearn(v: unknown): Record<string, LearnProgress> {
  const out: Record<string, LearnProgress> = {};
  for (const [k, l] of Object.entries(rec<unknown>(v))) {
    if (!isObj(l)) continue;
    out[k] = {
      n: num(l.n, 8),
      recent: arr<{ w: number; a: number }>(l.recent).filter(isObj).map((x) => ({ w: num(x.w), a: num(x.a) })),
      keys: rec(l.keys),
      lines: num(l.lines),
    };
  }
  return out;
}

function normalizeOptions(v: unknown): Options {
  const o = rec<unknown>(v);
  const d = DEFAULT_OPTIONS;
  const oneOf = <T extends number | string>(x: unknown, allowed: readonly T[], def: T): T =>
    allowed.includes(x as T) ? (x as T) : def;
  return {
    blockOnError: bool(o.blockOnError, d.blockOnError),
    sound: bool(o.sound, d.sound),
    showKeyboard: bool(o.showKeyboard, d.showKeyboard),
    learnTargetWpm: num(o.learnTargetWpm, d.learnTargetWpm),
    learnLines: Math.max(1, num(o.learnLines, d.learnLines)),
    learnMinAcc: num(o.learnMinAcc, d.learnMinAcc),
    learnLineLength: oneOf(o.learnLineLength, [40, 60, 90, 130] as const, d.learnLineLength),
    mixLength: oneOf(o.mixLength, [10, 20, 40] as const, d.mixLength),
    learnAccents: bool(o.learnAccents, d.learnAccents),
    learnDigits: bool(o.learnDigits, d.learnDigits),
    theme: oneOf(o.theme, ['auto', 'light', 'dark'] as const, d.theme),
  };
}

function normalizeV1(j: Obj, d: StateDefaults): State {
  const s = createState(d);
  const t = rec<unknown>(j.totals);
  const b = rec<unknown>(j.best);
  const c = rec<unknown>(j.cnt);
  const ui = rec<unknown>(j.ui);
  const lessons: Record<string, LessonProgress> = {};
  for (const [k, p] of Object.entries(rec<unknown>(j.lessons))) {
    if (!isObj(p)) continue;
    lessons[k] = { pos: num(p.pos), done: bool(p.done), bestWpm: num(p.bestWpm) };
    if (typeof p.contentHash === 'string') lessons[k].contentHash = p.contentHash;
  }
  const mix = isObj(j.mix)
    ? {
        packs: arr<string>(j.mix.packs).filter((x) => typeof x === 'string'),
        items: arr<unknown>(j.mix.items)
          .filter(isObj)
          .map((i) => ({ c: str(i.c), p: str(i.p), ...(i.e ? { e: str(i.e) } : {}) })),
        pos: num(j.mix.pos),
        done: bool(j.mix.done),
      }
    : null;
  return {
    ...s,
    xp: num(j.xp),
    totals: {
      lines: num(t.lines),
      ok: num(t.ok),
      err: num(t.err),
      ms: num(t.ms),
      sessions: num(t.sessions),
    },
    best: { wpm: num(b.wpm), combo: num(b.combo) },
    lessons,
    history: arr<unknown>(j.history)
      .map(normalizeRecord)
      .filter((r): r is SessionRecord => !!r)
      .slice(0, HISTORY_CAP),
    days: arr<string>(j.days).filter((x) => typeof x === 'string'),
    miss: rec<number>(j.miss),
    badges: rec<number>(j.badges),
    flags: rec<boolean>(j.flags),
    cnt: {
      perfect: num(c.perfect),
      chrono: num(c.chrono),
      mix: num(c.mix),
      alt: num(c.alt),
      pipe: num(c.pipe),
    },
    options: normalizeOptions(j.options),
    layout: isLayout(j.layout) ? j.layout : d.layout,
    learn: normalizeLearn(j.learn),
    mix: mix && mix.items.length ? mix : null,
    mixSelection: Array.isArray(j.mixSelection)
      ? arr<string>(j.mixSelection).filter((x) => typeof x === 'string')
      : s.mixSelection,
    ui: {
      side: ui.side === 'packs' || ui.side === 'mix' || ui.side === 'learn' ? ui.side : 'learn',
      pack: str(ui.pack, d.pack) || d.pack,
      current: str(ui.current, 'learn') || 'learn',
    },
    pending: normalizeRecord(j.pending),
    updatedAt: num(j.updatedAt),
  };
}

/** Convertit l'état du prototype (`typeops.proto.v1`, clés courtes) au schéma v1. */
function fromPrototype(p: Obj): Obj {
  const opt = rec<unknown>(p.opt);
  const tot = rec<unknown>(p.tot);
  const modeOf = (m: unknown, id: unknown): SessionMode =>
    m === 'leçon'
      ? 'lesson'
      : m === 'apprentissage'
        ? 'learn'
        : m === 'mix'
          ? 'mix'
          : id === 'focus'
            ? 'focus'
            : 'chrono';
  const histOf = (h: Obj): Obj => ({
    t: h.t ?? h.t0,
    lessonId: h.id ?? h.lesson,
    title: h.title,
    mode: modeOf(h.mode, h.id ?? h.lesson),
    lines: h.lines,
    ok: h.ok,
    err: h.err,
    ms: h.ms,
    wpm: h.wpm ?? wpm(num(h.ok), num(h.ms)),
    acc: h.acc ?? accuracy(num(h.ok), num(h.err)),
    xp: h.xp,
    maxCombo: h.maxc,
    from: h.from,
    to: h.to,
    completed: h.done,
  });
  const lessons: Obj = {};
  for (const [k, l] of Object.entries(rec<unknown>(p.lessons)))
    if (isObj(l)) lessons[k] = { pos: l.pos, done: l.done, bestWpm: l.bw };
  return {
    schemaVersion: 1,
    xp: p.xp,
    totals: tot,
    best: p.best,
    lessons,
    history: arr<unknown>(p.hist).filter(isObj).map(histOf),
    days: p.days,
    miss: p.miss,
    badges: p.badges,
    flags: p.flags,
    cnt: p.cnt,
    options: {
      blockOnError: opt.block,
      sound: opt.sound,
      showKeyboard: opt.kb,
      learnTargetWpm: opt.target,
      learnLines: opt.lines,
      learnMinAcc: opt.minAcc,
      learnLineLength: opt.len,
      mixLength: opt.mixLen,
      learnAccents: opt.acc,
      learnDigits: opt.dig,
    },
    layout: p.layout,
    learn: p.learn,
    mix: p.mix,
    mixSelection: p.mixSel,
    ui: { side: p.side === 'lecons' ? 'packs' : p.side, pack: p.pack, current: p.cur },
    pending: isObj(p.pending) ? histOf(p.pending) : null,
    updatedAt: 0,
  };
}

/**
 * Ramène n'importe quel état sauvegardé (ou importé) au schéma courant.
 * - null / non-objet : état neuf ;
 * - export du prototype (`v: 1`) : converti ;
 * - schemaVersion 1 : complété avec les valeurs par défaut ;
 * - version future : erreur (on n'écrase pas des données qu'on ne comprend pas).
 */
export function migrate(raw: unknown, d: StateDefaults): State {
  if (!isObj(raw)) return createState(d);
  let j = raw;
  if (j.schemaVersion === undefined && j.v === 1) j = fromPrototype(j);
  const v = j.schemaVersion;
  if (v === undefined) return createState(d);
  if (typeof v !== 'number' || v > SCHEMA_VERSION)
    throw new MigrationError(`Version de données inconnue (${String(v)}) : mets TypeOps à jour.`);
  // v1 est la seule version existante ; les migrations futures s'enchaîneront ici (if (v < 2) …).
  return normalizeV1(j, d);
}
