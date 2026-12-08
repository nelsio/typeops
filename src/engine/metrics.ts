/* Métriques (section 5) : temps actif, MPM, précision, série de jours. */

/** Au-delà de ce délai entre deux frappes, la pause ne compte pas. */
export const MAX_GAP_MS = 3000;
/** En dessous de ce temps actif, le MPM vaut 0 (trop peu de données). */
export const MIN_MS_FOR_WPM = 800;

/**
 * Temps actif à ajouter pour une frappe à `now`, la précédente étant à `last`
 * (0 = première frappe de la session) : `min(now - last, 3000)`.
 */
export function activeDelta(last: number, now: number): number {
  if (!last) return 0;
  return Math.max(0, Math.min(now - last, MAX_GAP_MS));
}

/** MPM = round((ok / 5) / (ms / 60000)), 0 si ms < 800. */
export function wpm(ok: number, ms: number): number {
  if (ms < MIN_MS_FOR_WPM) return 0;
  return Math.round(ok / 5 / (ms / 60000));
}

/** Précision en %, arrondie à 0,1 ; 100 si aucune frappe. */
export function accuracy(ok: number, err: number): number {
  const total = ok + err;
  if (!total) return 100;
  return Math.round((1000 * ok) / total) / 10;
}

/** Clé de jour en date locale (pas UTC) : "YYYY-MM-DD". */
export function dayKey(d: Date = new Date()): string {
  return (
    d.getFullYear() +
    '-' +
    String(d.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getDate()).padStart(2, '0')
  );
}

/**
 * Nombre de jours consécutifs avec au moins une ligne validée,
 * en partant d'aujourd'hui, ou d'hier si rien aujourd'hui.
 */
export function streak(days: readonly string[], now: Date = new Date()): number {
  const set = new Set(days);
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  if (!set.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(dayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
