/* Cycle de vie d'une session : compteurs en cours, conversion en enregistrement, record(). */

import { HISTORY_CAP, type SessionMode, type SessionRecord, type State } from './types';
import { accuracy, wpm } from './metrics';
import { newId } from './state';
import type { StrokeCounters } from './typing';

export interface LiveSession extends StrokeCounters {
  id: string;
  lessonId: string;
  title: string;
  mode: SessionMode;
  /** Début (epoch ms). */
  t0: number;
  /** Dernière frappe (epoch ms), 0 avant la première. */
  last: number;
  /** Temps actif (pauses plafonnées à 3 s). */
  ms: number;
  lines: number;
  from: number;
  to: number;
  completed: boolean;
}

export function newSession(lessonId: string, mode: SessionMode, title: string, t0: number, from = 0): LiveSession {
  return {
    id: newId(),
    lessonId,
    mode,
    title,
    t0,
    last: 0,
    ms: 0,
    ok: 0,
    err: 0,
    lines: 0,
    xp: 0,
    combo: 0,
    maxCombo: 0,
    from,
    to: from,
    completed: false,
  };
}

export function toRecord(s: LiveSession): SessionRecord {
  return {
    id: s.id,
    t: s.t0,
    lessonId: s.lessonId,
    title: s.title,
    mode: s.mode,
    lines: s.lines,
    ok: s.ok,
    err: s.err,
    ms: s.ms,
    wpm: wpm(s.ok, s.ms),
    acc: accuracy(s.ok, s.err),
    xp: s.xp,
    maxCombo: s.maxCombo,
    from: s.from,
    to: s.to,
    completed: s.completed,
  };
}

/** Modes « contre la montre » (60 s). */
export const isTimed = (m: SessionMode) => m === 'chrono' || m === 'focus';

/**
 * Ajoute la session à l'historique si au moins une frappe a eu lieu,
 * puis met à jour totaux, records, compteurs et drapeaux de badges.
 * Les badges eux-mêmes sont évalués par l'appelant (evaluateBadges).
 */
export function record(state: State, r: SessionRecord): boolean {
  if (!(r.ok + r.err)) return false;
  if (state.history.some((h) => h.id === r.id)) return false;
  state.history.unshift(r);
  if (state.history.length > HISTORY_CAP) state.history.length = HISTORY_CAP;
  state.totals.sessions++;
  state.totals.ms += r.ms;
  if (r.lines >= 5 && r.wpm > state.best.wpm) state.best.wpm = r.wpm;
  const d = new Date(r.t);
  const h = d.getHours();
  const wd = d.getDay();
  const f = state.flags;
  if (r.lines >= 5 && (h >= 23 || h < 5)) f.night = true;
  if (r.lines >= 5 && (wd === 0 || wd === 6)) f.weekend = true;
  if (r.lines >= 10 && r.acc >= 99) f.acc99 = true;
  if (isTimed(r.mode) && r.completed) {
    f.chrono = true;
    state.cnt.chrono++;
    if (r.lines >= 10) f.chrono10 = true;
    if (r.mode === 'focus') f.focus = true;
  }
  if (r.mode === 'mix' && r.completed) {
    state.cnt.mix++;
    if (r.to >= 20) f.mix = true;
    if (r.to >= 40) f.mix40 = true;
  }
  return true;
}

/** Au chargement : une session restée en `pending` (onglet fermé) est finalisée. */
export function finalizePending(state: State): boolean {
  const p = state.pending;
  if (!p) return false;
  state.pending = null;
  return record(state, p);
}
