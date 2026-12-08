/* Types partagés du moteur (section 6 du HANDOFF). Aucun accès au DOM ici. */

export interface PackItem {
  c: string;
  e?: string;
}

export interface PackLesson {
  id: string;
  title: string;
  items: PackItem[];
}

export interface Pack {
  id: string;
  name: string;
  prompt: string;
  /** Ordre d'affichage (croissant) ; à défaut, tri par id. */
  order?: number;
  /** Coché par défaut dans la sélection du mix (vrai si absent). */
  defaultInMix?: boolean;
  lessons: PackLesson[];
}

/** Ligne prête à taper : commande, explication, prompt affiché. */
export interface RunItem {
  c: string;
  e?: string;
  p: string;
}

export interface LessonProgress {
  /** Index de la prochaine ligne à taper (reprise). */
  pos: number;
  done: boolean;
  bestWpm: number;
  /** Hash des items : si le pack change, on recale pos (section 7.6). */
  contentHash?: string;
}

export type SessionMode = 'lesson' | 'mix' | 'learn' | 'chrono' | 'focus';

export interface SessionRecord {
  id: string;
  /** Début (epoch ms). */
  t: number;
  /** Id de leçon, ou ids de packs pour un chrono, "focus" pour le défi ciblé, "mix", "learn". */
  lessonId: string;
  title: string;
  mode: SessionMode;
  lines: number;
  ok: number;
  err: number;
  ms: number;
  wpm: number;
  acc: number;
  xp: number;
  maxCombo: number;
  /** Positions de début/fin dans la leçon (ou le mix). */
  from: number;
  to: number;
  completed: boolean;
}

export type LayoutId = 'azerty-pc' | 'azerty-mac' | 'qwerty-us' | 'qwertz-de';
export type LineLength = 40 | 60 | 90 | 130;
export type MixLength = 10 | 20 | 40;
export type Theme = 'auto' | 'light' | 'dark';

export interface Options {
  blockOnError: boolean;
  sound: boolean;
  showKeyboard: boolean;
  learnTargetWpm: number;
  learnLines: number;
  learnMinAcc: number;
  learnLineLength: LineLength;
  mixLength: MixLength;
  learnAccents: boolean;
  learnDigits: boolean;
  /** Ajout par rapport au HANDOFF : thème forcé ou suivi du système. */
  theme: Theme;
}

export interface KeyStat {
  ok: number;
  err: number;
}

export interface LearnLine {
  /** MPM de la ligne (arrondi). */
  w: number;
  /** Précision de la ligne en % (arrondie). */
  a: number;
}

export interface LearnProgress {
  /** Nombre d'étapes débloquées. */
  n: number;
  recent: LearnLine[];
  keys: Record<string, KeyStat>;
  lines: number;
}

export interface MixState {
  packs: string[];
  items: RunItem[];
  pos: number;
  done: boolean;
}

export type SidePanel = 'learn' | 'packs' | 'mix';

export interface Counters {
  perfect: number;
  chrono: number;
  mix: number;
  /** Caractères AltGr / Option justes. */
  alt: number;
  pipe: number;
}

export interface Totals {
  lines: number;
  ok: number;
  err: number;
  ms: number;
  sessions: number;
}

export const SCHEMA_VERSION = 1 as const;

export interface State {
  schemaVersion: typeof SCHEMA_VERSION;
  xp: number;
  totals: Totals;
  best: { wpm: number; combo: number };
  lessons: Record<string, LessonProgress>;
  /** Les plus récentes d'abord, plafonné à HISTORY_CAP. */
  history: SessionRecord[];
  /** "YYYY-MM-DD" en date locale. */
  days: string[];
  /** Caractère attendu -> nombre d'erreurs. */
  miss: Record<string, number>;
  /** Id de badge -> date d'obtention (epoch ms). */
  badges: Record<string, number>;
  flags: Record<string, boolean>;
  cnt: Counters;
  options: Options;
  layout: LayoutId;
  learn: Record<string, LearnProgress>;
  mix: MixState | null;
  mixSelection: string[];
  ui: { side: SidePanel; pack: string; current: string };
  /** Session en cours, copiée après chaque ligne validée (section 7.2). */
  pending: SessionRecord | null;
  updatedAt: number;
}

export const HISTORY_CAP = 500;
