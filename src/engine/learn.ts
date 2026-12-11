/* Apprentissage progressif (section 4 bis). Pur : aléatoire injecté. */

import type { Layout, KeyMap } from './layouts';
import type { LearnLine, LearnProgress, RunItem } from './types';
import { wpm } from './metrics';

/** Positions [rangée, touche] dans l'ordre de déblocage (seules les lettres sont retenues). */
export const LEARN_ORDER: readonly (readonly [number, number])[] = [
  [2, 3], [2, 6], [2, 2], [2, 7], [2, 1], [2, 8], [1, 2], [1, 7], [2, 0], [2, 9],
  [1, 3], [1, 6], [2, 4], [2, 5], [1, 1], [1, 8], [1, 4], [1, 5], [1, 0], [1, 9],
  [3, 4], [3, 7], [3, 3], [3, 8], [3, 2], [3, 9], [3, 5], [3, 6], [3, 1], [3, 10],
];

export const UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Symboles par ordre d'utilité DevOps. */
export const SYMBOL_ORDER = '-./_:=|$~"\'@>{}[]*#<!?,;()&+%\\^`';
export const ACCENTS = 'éèàçùüöäß';
export const DIGITS = '0123456789';
/** Étapes débloquées au départ : f j (les index sur les repères). */
export const START_STAGES = 2;
/** En dessous de ce nombre de lettres débloquées, les lignes ne sont faites que de pseudo-mots. */
export const EARLY_LETTERS = 6;
export const LEARN_PROMPT = 'learn ❯';

export interface StageOptions {
  accents: boolean;
  digits: boolean;
}

/**
 * Liste des étapes (chaque étape = un ou plusieurs caractères) pour une disposition.
 * Les étapes optionnelles (accents, chiffres) sont en fin de liste.
 * Un caractère absent de la disposition est sauté.
 */
export function buildStages(layout: Layout, map: KeyMap, opts: StageOptions): string[] {
  const stages: string[] = [];
  const seen = new Set<string>();
  const add = (chars: string) => {
    const s = [...chars].filter((c) => map[c] && !seen.has(c)).join('');
    if (!s) return;
    for (const c of s) seen.add(c);
    stages.push(s);
  };
  const isLetterKey = (k: string | null | undefined): k is string => !!k && /[a-z]/.test(k[0]);
  for (const [r, i] of LEARN_ORDER) {
    const k = layout.rows[r]?.[i];
    if (isLetterKey(k)) add(k[0]);
  }
  for (const row of layout.rows) for (const k of row) if (isLetterKey(k)) add(k[0]);
  add(UPPERCASE);
  for (const c of SYMBOL_ORDER) add(c);
  if (opts.accents) for (const c of ACCENTS) add(c);
  if (opts.digits) add(DIGITS);
  return stages;
}

export function newLearnProgress(): LearnProgress {
  return { n: START_STAGES, recent: [], keys: {}, lines: 0 };
}

export function clampStage(progress: LearnProgress, stages: readonly string[]): number {
  return Math.min(progress.n, stages.length);
}

/** Caractères débloqués (espace compris). */
export function unlockedSet(stages: readonly string[], n: number): Set<string> {
  return new Set([' ', ...stages.slice(0, Math.min(n, stages.length)).join('')]);
}

/** Étape la plus récente (celle qu'on travaille). */
export function focusStage(stages: readonly string[], n: number): string {
  return stages[Math.max(0, Math.min(n, stages.length) - 1)] ?? '';
}

/** Mots du dictionnaire dont toutes les lettres sont débloquées. */
export function typableWords(dictionary: readonly string[], unlocked: Set<string>): string[] {
  return dictionary.filter((w) => [...w].every((c) => unlocked.has(c)));
}

/** Mots (tokens) de toutes les commandes des packs. */
export function commandTokens(commands: Iterable<string>): string[] {
  const set = new Set<string>();
  for (const c of commands) for (const t of c.split(/\s+/)) if (t) set.add(t);
  return [...set];
}

/** Morceaux de commandes faits uniquement de caractères débloqués (longueur ≥ 2, coupés à 12). */
export function commandFragments(tokens: readonly string[], unlocked: Set<string>): string[] {
  const frags = new Set<string>();
  for (const t of tokens) {
    let run = '';
    for (const ch of t + '\u0000') {
      if (unlocked.has(ch)) run += ch;
      else {
        if (run.length >= 2) frags.add(run.slice(0, 12));
        run = '';
      }
    }
  }
  return [...frags];
}

export type Rng = () => number;

const pick = <T>(rng: Rng, a: readonly T[]): T => a[Math.floor(rng() * a.length)];

export interface GenerateParams {
  stages: readonly string[];
  n: number;
  dictionary: readonly string[];
  tokens: readonly string[];
  /** Longueur visée en caractères (40, 60, 90, 130). */
  length: number;
  rng?: Rng;
}

export interface LearnItem extends RunItem {
  focus: string;
}

/**
 * Génère une ligne d'apprentissage. Tirage par élément :
 * 35 % mot avec la touche récente, 25 % mot tapable, 20 % fragment avec la touche récente,
 * 10 % autre fragment, 10 % pseudo-mot (2 à 4 lettres) avec la touche récente ;
 * repli si une source est vide. Tant que moins de 6 lettres sont débloquées,
 * uniquement des pseudo-mots (ancrage des index avant tout). Majuscules débloquées : 20 % des éléments prennent une capitale.
 */
export function generateLine(p: GenerateParams): LearnItem {
  const rng = p.rng ?? Math.random;
  const unlocked = unlockedSet(p.stages, p.n);
  const focus = focusStage(p.stages, p.n);
  const focusChars = [...focus];
  const hasFocus = (s: string) => focusChars.some((c) => s.includes(c));
  const frags = commandFragments(p.tokens, unlocked);
  const fragsFocus = frags.filter(hasFocus);
  const letters = [...unlocked].filter((c) => c !== ' ');
  const early = letters.length < EARLY_LETTERS;
  const words = typableWords(p.dictionary, unlocked);
  const wordsFocus = words.filter(hasFocus);
  const caps = unlocked.has('A');
  const pseudo = () => {
    const n = 2 + Math.floor(rng() * 3);
    const at = Math.floor(rng() * n);
    let s = '';
    for (let i = 0; i < n; i++) s += i === at && focusChars.length ? pick(rng, focusChars) : pick(rng, letters);
    return s;
  };
  const parts: string[] = [];
  let len = 0;
  while (len < p.length - 6) {
    const r = rng();
    let x: string;
    if (early) x = pseudo();
    else if (r < 0.35 && wordsFocus.length) x = pick(rng, wordsFocus);
    else if (r < 0.6 && words.length >= 5) x = pick(rng, words);
    else if (r < 0.8 && fragsFocus.length) x = pick(rng, fragsFocus);
    else if (r < 0.9 && frags.length >= 8) x = pick(rng, frags);
    else x = pseudo();
    if (caps && rng() < 0.2 && /[a-z]/.test(x[0])) x = x[0].toUpperCase() + x.slice(1);
    parts.push(x);
    len += x.length + 1;
  }
  return {
    c: parts.join(' '),
    e: early
      ? 'Pseudo-mots de 2 à 4 lettres avec tes premières touches'
      : words.length >= 5
        ? 'Mots et morceaux de commandes avec tes touches débloquées'
        : 'Morceaux de commandes avec tes touches débloquées',
    p: LEARN_PROMPT,
    focus,
  };
}

/** MPM et précision d'une seule ligne, arrondis à l'entier (critère de déblocage). */
export function lineStats(ok: number, err: number, ms: number): LearnLine {
  const a = ok + err ? (100 * ok) / (ok + err) : 100;
  return { w: wpm(ok, ms), a: Math.round(a) };
}

export interface UnlockRules {
  /** Lignes d'affilée exigées. */
  lines: number;
  /** Précision minimale (%). */
  minAcc: number;
  /** Vitesse minimale (MPM). */
  targetWpm: number;
}

export const lineMeets = (l: LearnLine, rules: UnlockRules) => l.a >= rules.minAcc && l.w >= rules.targetWpm;

/**
 * Enregistre une ligne validée. Si les N dernières respectent seuil et objectif,
 * débloque l'étape suivante (historique des lignes remis à zéro) et la renvoie.
 */
export function recordLearnLine(
  progress: LearnProgress,
  line: LearnLine,
  rules: UnlockRules,
  stages: readonly string[],
): string | null {
  progress.recent.push(line);
  progress.recent = progress.recent.slice(-rules.lines);
  progress.lines++;
  if (
    progress.recent.length >= rules.lines &&
    progress.recent.every((l) => lineMeets(l, rules)) &&
    progress.n < stages.length
  ) {
    progress.n++;
    progress.recent = [];
    return stages[progress.n - 1];
  }
  return null;
}
