/*
 * Préparation de la synchro v2 (section 7.7) : le plus récent `updatedAt` gagne,
 * puis l'historique est fusionné par id de session pour ne rien perdre entre deux postes.
 */

import { HISTORY_CAP, type State } from '../engine/types';

export function mergeStates(a: State, b: State): State {
  const [winner, other] = a.updatedAt >= b.updatedAt ? [a, b] : [b, a];
  const byId = new Map(winner.history.map((h) => [h.id, h]));
  for (const h of other.history) if (!byId.has(h.id)) byId.set(h.id, h);
  const history = [...byId.values()].sort((x, y) => y.t - x.t).slice(0, HISTORY_CAP);
  const badges = { ...other.badges };
  for (const [id, t] of Object.entries(winner.badges)) badges[id] = Math.min(t, badges[id] ?? t);
  return { ...winner, history, badges, days: [...new Set([...winner.days, ...other.days])].sort() };
}
