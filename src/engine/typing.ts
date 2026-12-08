/* Comparaison saisie / cible (section 4). Pur : aucun accès au DOM. */

import { comboMultiplier } from './xp';

/** Une frappe ajoutée à la saisie, évaluée contre la cible. */
export interface Stroke {
  ch: string;
  /** Caractère attendu à cette position (undefined au-delà de la cible). */
  expected: string | undefined;
  /** Juste : caractère égal ET préfixe déjà tapé entièrement juste. */
  correct: boolean;
  /** Le préfixe était juste au moment de la frappe (sert à la stat des touches ratées). */
  clean: boolean;
}

export interface InputResult {
  /** Nouvelle saisie à afficher (et à remettre dans le champ). */
  typed: string;
  /** Frappes à comptabiliser ; vide pour un retour arrière ou un remplacement. */
  strokes: Stroke[];
}

/**
 * Applique la nouvelle valeur du champ de saisie.
 * - Ajout en fin de saisie : chaque caractère ajouté est évalué.
 * - Bloquer sur erreur : le caractère faux est compté mais pas ajouté.
 * - Retour arrière (ou tout autre remplacement) : libre, rien n'est compté.
 */
export function applyInput(
  previous: string,
  rawValue: string,
  target: string,
  blockOnError: boolean,
): InputResult {
  const value = rawValue.replace(/[\r\n]/g, '');
  if (!(value.length > previous.length && value.startsWith(previous))) {
    return { typed: value, strokes: [] };
  }
  let typed = previous;
  const strokes: Stroke[] = [];
  for (const ch of value.slice(previous.length)) {
    const i = typed.length;
    const expected = target[i];
    const clean = typed === target.slice(0, i);
    const correct = ch === expected && clean;
    strokes.push({ ch, expected, correct, clean });
    if (correct || !blockOnError) typed += ch;
  }
  return { typed, strokes };
}

/** Compteurs d'une session en cours touchés par chaque frappe. */
export interface StrokeCounters {
  ok: number;
  err: number;
  combo: number;
  maxCombo: number;
  xp: number;
}

export interface StrokeScore {
  /** XP gagnée par cette frappe (0 si erreur). */
  xp: number;
  /** Vrai si le combo vient de franchir un palier de 25. */
  milestone: boolean;
}

/** Comptabilise une frappe : ok/combo/XP × multiplicateur, ou err et combo remis à 0. */
export function scoreStroke(c: StrokeCounters, stroke: Stroke): StrokeScore {
  if (stroke.correct) {
    c.ok++;
    c.combo++;
    if (c.combo > c.maxCombo) c.maxCombo = c.combo;
    const xp = comboMultiplier(c.combo);
    c.xp += xp;
    return { xp, milestone: c.combo % 25 === 0 };
  }
  c.err++;
  c.combo = 0;
  return { xp: 0, milestone: false };
}

/** La saisie contient-elle une erreur (préfixe différent de la cible) ? */
export function hasError(typed: string, target: string): boolean {
  return typed !== target.slice(0, typed.length);
}

export type SegmentKind = 'ok' | 'bad' | 'todo' | 'extra';

export interface Segment {
  text: string;
  kind: SegmentKind;
  caret: boolean;
}

/**
 * Découpage de la ligne courante pour l'affichage :
 * un espace attendu mais faux s'affiche « · », les caractères en trop sont « extra ».
 */
export function segments(target: string, typed: string): Segment[] {
  const out: Segment[] = [];
  for (let i = 0; i < target.length; i++) {
    const ch = target[i];
    let kind: SegmentKind = 'todo';
    if (i < typed.length) kind = typed[i] === ch ? 'ok' : 'bad';
    out.push({ text: kind === 'bad' && ch === ' ' ? '·' : ch, kind, caret: i === typed.length });
  }
  if (typed.length > target.length) {
    out.push({ text: typed.slice(target.length), kind: 'extra', caret: false });
  }
  if (typed.length >= target.length) out.push({ text: ' ', kind: 'todo', caret: true });
  return out;
}
