/* XP, niveaux et titres (section 5). */

export const XP_PER_LINE = 5;
export const XP_PER_LESSON = 50;
export const XP_PER_UNLOCK = 30;

export const TITLES = [
  'Stagiaire',
  'Junior Ops',
  'Admin sys',
  'Admin confirmé',
  'SRE',
  'Platform engineer',
  'Kube wizard',
  'Root',
] as const;

/** 1 + min(4, floor(combo / 25)) × 0,5 → x1, x1,5 (25), x2 (50), x2,5 (75), x3 (100+). */
export function comboMultiplier(combo: number): number {
  return 1 + Math.min(4, Math.floor(combo / 25)) * 0.5;
}

/** niveau = floor(sqrt(xp / 60)) + 1 */
export function levelFor(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, xp) / 60)) + 1;
}

/** XP requise pour atteindre le niveau L : 60 × (L - 1)². */
export function xpForLevel(level: number): number {
  return 60 * (level - 1) ** 2;
}

/** Titre par tranche de 3 niveaux. */
export function titleFor(level: number): string {
  return TITLES[Math.min(Math.max(0, Math.floor((level - 1) / 3)), TITLES.length - 1)];
}

export interface LevelProgress {
  level: number;
  title: string;
  /** XP du début du niveau courant. */
  from: number;
  /** XP du niveau suivant. */
  to: number;
  /** Avancement dans le niveau, entre 0 et 1. */
  ratio: number;
}

export function levelProgress(xp: number): LevelProgress {
  const level = levelFor(xp);
  const from = xpForLevel(level);
  const to = xpForLevel(level + 1);
  return { level, title: titleFor(level), from, to, ratio: (xp - from) / (to - from) };
}
