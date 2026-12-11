/* Badges déclaratifs (section 5) : {id, name, desc, category, test(ctx)}. */

import type { LearnProgress, Pack, State } from './types';
import { levelFor } from './xp';
import { streak } from './metrics';
import { UPPERCASE } from './learn';

export interface BadgeContext {
  state: State;
  packs: readonly Pack[];
  /** Progression d'apprentissage de la disposition courante. */
  learn: LearnProgress;
  /** Étapes d'apprentissage de la disposition courante. */
  stages: readonly string[];
  now: Date;
}

export interface BadgeDef {
  id: string;
  name: string;
  desc: string;
  category: string;
  test: (ctx: BadgeContext) => boolean;
}

const packDone = (ctx: BadgeContext, id: string) => {
  const p = ctx.packs.find((x) => x.id === id);
  return !!p && p.lessons.length > 0 && p.lessons.every((l) => ctx.state.lessons[l.id]?.done);
};
const lv = (ctx: BadgeContext) => levelFor(ctx.state.xp);
const learnLines = (s: State) => Object.values(s.learn).reduce((t, l) => t + (l.lines || 0), 0);

type Def = [id: string, name: string, desc: string, test: BadgeDef['test']];
const cat = (category: string, list: Def[]): BadgeDef[] =>
  list.map(([id, name, desc, test]) => ({ id, name, desc, category, test }));
const packBadge = (id: string, name: string, packName: string): Def => [
  id,
  name,
  `Toutes les leçons ${packName}`,
  (c) => packDone(c, id),
];

export const BADGES: readonly BadgeDef[] = [
  ...cat('Premiers pas', [
    ['first', 'Premier prompt', 'Valider ta première ligne', (c) => c.state.totals.lines >= 1],
    ['sess10', 'Habitué', '10 sessions enregistrées', (c) => c.state.totals.sessions >= 10],
    ['time60', 'Une heure au clavier', '60 minutes de frappe active', (c) => c.state.totals.ms >= 3.6e6],
  ]),
  ...cat('Volume', [
    ['l100', 'Centurion', '100 lignes validées', (c) => c.state.totals.lines >= 100],
    ['l500', 'Demi-millier', '500 lignes validées', (c) => c.state.totals.lines >= 500],
    ['l1000', 'Marathon', '1 000 lignes validées', (c) => c.state.totals.lines >= 1000],
    ['l5000', 'Uptime 99,9 %', '5 000 lignes validées', (c) => c.state.totals.lines >= 5000],
    ['k10k', '10 000 frappes', '10 000 caractères justes', (c) => c.state.totals.ok >= 1e4],
  ]),
  ...cat('Niveaux', [
    ['lv4', 'Junior Ops', 'Atteindre le niveau 4', (c) => lv(c) >= 4],
    ['lv7', 'Admin sys', 'Atteindre le niveau 7', (c) => lv(c) >= 7],
    ['lv13', 'SRE', 'Atteindre le niveau 13', (c) => lv(c) >= 13],
    ['lv19', 'Kube wizard', 'Atteindre le niveau 19', (c) => lv(c) >= 19],
    ['lv22', 'Root', 'Atteindre le niveau 22', (c) => lv(c) >= 22],
  ]),
  ...cat('Vitesse & précision', [
    ['w30', '30 MPM', 'Session de 5 lignes ou plus à 30 MPM', (c) => c.state.best.wpm >= 30],
    ['w40', '40 MPM', 'Session de 5 lignes ou plus à 40 MPM', (c) => c.state.best.wpm >= 40],
    ['w60', '60 MPM', 'Session de 5 lignes ou plus à 60 MPM', (c) => c.state.best.wpm >= 60],
    ['w80', '80 MPM', 'Session de 5 lignes ou plus à 80 MPM', (c) => c.state.best.wpm >= 80],
    ['w100', 'Mode turbo', 'Session de 5 lignes ou plus à 100 MPM', (c) => c.state.best.wpm >= 100],
    ['c50', 'Combo 50', "50 touches justes d'affilée", (c) => c.state.best.combo >= 50],
    ['c150', 'Flux tendu', "150 touches justes d'affilée", (c) => c.state.best.combo >= 150],
    ['acc99', 'Tolérance zéro', 'Session de 10 lignes ou plus à 99 % de précision', (c) => !!c.state.flags.acc99],
    ['perfect', 'Chirurgien', 'Terminer une leçon sans erreur', (c) => !!c.state.flags.perfect],
    ['perfect5', 'Bloc opératoire', 'Terminer 5 leçons sans erreur', (c) => c.state.cnt.perfect >= 5],
  ]),
  ...cat('Packs', [
    packBadge('rocky', 'Rocky solide', 'Rocky Linux'),
    packBadge('kitty', 'Chat de terminal', 'kitty'),
    packBadge('k8s', 'Capitaine de cluster', 'Kubernetes'),
    packBadge('git', 'Historique propre', 'Git'),
    packBadge('podman', 'Conteneur étanche', 'Podman & Docker'),
    packBadge('bash', 'Scripteur', 'Bash'),
    packBadge('ansible', 'Idempotent', 'Ansible'),
    packBadge('proxmox', 'Hyperviseur', 'Proxmox VE'),
    packBadge('salt', 'Grain de sel', 'Salt'),
    packBadge('rez', 'Environnement résolu', 'Rez'),
    packBadge('zsh', 'Globber', 'zsh'),
    packBadge('ps', 'Admin Windows', 'PowerShell'),
    packBadge('fr', 'Belle plume', 'Français'),
    [
      'poly',
      'Polyglotte',
      'Une leçon finie dans 5 packs',
      (c) => c.packs.filter((p) => p.lessons.some((l) => c.state.lessons[l.id]?.done)).length >= 5,
    ],
    [
      'global',
      'Pack global',
      'Terminer toutes les leçons de tous les packs',
      (c) => c.packs.length > 0 && c.packs.every((p) => packDone(c, p.id)),
    ],
  ]),
  ...cat('Apprentissage', [
    ['home', 'Rangée de repos', 'Débloquer les 10 premières étapes', (c) => c.learn.n >= 10],
    [
      'alpha',
      'Alphabet complet',
      "Atteindre l'étape des majuscules",
      (c) => c.stages.slice(0, c.learn.n).join('').includes(UPPERCASE[0]),
    ],
    ['sym', 'Maître des symboles', 'Débloquer toutes les étapes', (c) => c.stages.length > 0 && c.learn.n >= c.stages.length],
    ['learn100', 'Mémoire musculaire', '100 lignes en apprentissage', (c) => learnLines(c.state) >= 100],
    ['altgr', 'Doigts de pianiste', '200 caractères AltGr / Option justes', (c) => c.state.cnt.alt >= 200],
    ['pipe', 'Plombier', '100 pipes | tapés juste', (c) => c.state.cnt.pipe >= 100],
  ]),
  ...cat('Modes de jeu', [
    ['mix', 'Couteau suisse', 'Terminer un mix de 20 lignes ou plus', (c) => !!c.state.flags.mix],
    ['mix40', 'Tout-terrain', 'Terminer un mix de 40 lignes', (c) => !!c.state.flags.mix40],
    ['chrono', 'Contre la montre', 'Terminer un défi chrono', (c) => !!c.state.flags.chrono],
    ['chrono10', 'Sprint', '10 lignes ou plus dans un seul chrono', (c) => !!c.state.flags.chrono10],
    ['focus', 'Rééducation', 'Terminer un défi ciblé', (c) => !!c.state.flags.focus],
  ]),
  ...cat('Régularité', [
    ['s3', 'Régulier', "3 jours d'affilée", (c) => streak(c.state.days, c.now) >= 3],
    ['s7', 'Increvable', "7 jours d'affilée", (c) => streak(c.state.days, c.now) >= 7],
    ['night', 'Nuit de rendu', 'Une session entre 23 h et 5 h', (c) => !!c.state.flags.night],
    ['weekend', 'Astreinte du week-end', 'Une session le samedi ou le dimanche', (c) => !!c.state.flags.weekend],
  ]),
];

export const BADGE_CATEGORIES = [...new Set(BADGES.map((b) => b.category))];

/** Évalue les badges non encore obtenus ; enregistre la date et renvoie les nouveaux. */
export function evaluateBadges(ctx: BadgeContext): BadgeDef[] {
  const got: BadgeDef[] = [];
  const t = ctx.now.getTime();
  for (const b of BADGES) {
    if (ctx.state.badges[b.id]) continue;
    if (b.test(ctx)) {
      ctx.state.badges[b.id] = t;
      got.push(b);
    }
  }
  return got;
}
