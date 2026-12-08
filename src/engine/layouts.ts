/* Dispositions de clavier (section 4 ter). Pur : aucun accès au DOM. */

import type { LayoutId } from './types';
import { hasError } from './typing';

export interface Layout {
  id: LayoutId;
  name: string;
  /** Libellés Option / cmd. */
  mac: boolean;
  /** Touche `<` en bas à gauche, Entrée en L. */
  iso: boolean;
  /** Nom du modificateur de 3e niveau. */
  alt: 'AltGr' | 'Option';
  /** Caractères obtenus par touche morte (« puis Espace »). */
  dead: string;
  /**
   * 4 rangées (chiffres, haut, milieu, bas). Chaque touche = "base shift alt shift+alt"
   * (espace = vide) ; null = pas de touche à cette position.
   */
  rows: (string | null)[][];
}

export const LAYOUTS: Record<LayoutId, Layout> = {
  'azerty-pc': {
    id: 'azerty-pc',
    name: 'AZERTY PC',
    mac: false,
    iso: true,
    alt: 'AltGr',
    dead: '^¨~`',
    rows: [
      ['²', '&1', 'é2~', '"3#', "'4{", '(5[', '-6|', 'è7`', '_8\\', 'ç9^', 'à0@', ')°]', '=+}'],
      ['aA', 'zZ', 'eE€', 'rR', 'tT', 'yY', 'uU', 'iI', 'oO', 'pP', '^¨', '$£¤'],
      ['qQ', 'sS', 'dD', 'fF', 'gG', 'hH', 'jJ', 'kK', 'lL', 'mM', 'ù%', '*µ'],
      ['<>', 'wW', 'xX', 'cC', 'vV', 'bB', 'nN', ',?', ';.', ':/', '!§'],
    ],
  },
  'azerty-mac': {
    id: 'azerty-mac',
    name: 'AZERTY Mac',
    mac: true,
    iso: true,
    alt: 'Option',
    dead: '^¨~`',
    rows: [
      ['@#', '&1', 'é2', '"3', "'4", '(5{[', '§6', 'è7', '!8', 'ç9', 'à0', ')°}]', '-_'],
      ['aA', 'zZ', 'eE', 'rR', 'tT', 'yY', 'uU', 'iI', 'oO', 'pP', '^¨', '$*'],
      ['qQ', 'sS', 'dD', 'fF', 'gG', 'hH', 'jJ', 'kK', 'lL |', 'mM', 'ù%', '`£'],
      ['<>', 'wW', 'xX', 'cC', 'vV', 'bB', 'nN~', ',?', ';.', ':/ \\', '=+'],
    ],
  },
  'qwerty-us': {
    id: 'qwerty-us',
    name: 'QWERTY US',
    mac: false,
    iso: false,
    alt: 'AltGr',
    dead: '',
    rows: [
      ['`~', '1!', '2@', '3#', '4$', '5%', '6^', '7&', '8*', '9(', '0)', '-_', '=+'],
      ['qQ', 'wW', 'eE', 'rR', 'tT', 'yY', 'uU', 'iI', 'oO', 'pP', '[{', ']}', '\\|'],
      ['aA', 'sS', 'dD', 'fF', 'gG', 'hH', 'jJ', 'kK', 'lL', ';:', '\'"'],
      [null, 'zZ', 'xX', 'cC', 'vV', 'bB', 'nN', 'mM', ',<', '.>', '/?'],
    ],
  },
  'qwertz-de': {
    id: 'qwertz-de',
    name: 'QWERTZ DE',
    mac: false,
    iso: true,
    alt: 'AltGr',
    dead: '^´`',
    rows: [
      ['^°', '1!', '2"²', '3§³', '4$', '5%', '6&', '7/{', '8([', '9)]', '0=}', 'ß?\\', '´`'],
      ['qQ@', 'wW', 'eE€', 'rR', 'tT', 'zZ', 'uU', 'iI', 'oO', 'pP', 'üÜ', '+*~'],
      ['aA', 'sS', 'dD', 'fF', 'gG', 'hH', 'jJ', 'kK', 'lL', 'öÖ', 'äÄ', "#'"],
      ['<>|', 'yY', 'xX', 'cC', 'vV', 'bB', 'nN', 'mM', ',;', '.:', '-_'],
    ],
  },
};

export const LAYOUT_IDS = Object.keys(LAYOUTS) as LayoutId[];

/** Doigt par position : 0 = auriculaire G … 9 = auriculaire D, 4/5 = pouces. */
export const FINGERS: readonly (readonly number[])[] = [
  [0, 0, 1, 2, 3, 3, 6, 6, 7, 8, 9, 9, 9],
  [0, 1, 2, 3, 3, 6, 6, 7, 8, 9, 9, 9, 9],
  [0, 1, 2, 3, 3, 6, 6, 7, 8, 9, 9, 9],
  [0, 0, 1, 2, 3, 3, 6, 6, 7, 8, 9],
];

export const FINGER_NAMES = [
  'auriculaire gauche',
  'annulaire gauche',
  'majeur gauche',
  'index gauche',
  'pouce',
  'pouce',
  'index droit',
  'majeur droit',
  'annulaire droit',
  'auriculaire droit',
] as const;

/** Bits du modificateur : 1 = Maj, 2 = AltGr/Option. */
export const MOD_SHIFT = 1;
export const MOD_ALT = 2;

export interface KeyInfo {
  /** Rangée (4 = barre d'espace). */
  r: number;
  /** Indice de la touche dans la rangée. */
  i: number;
  /** 0 aucun, 1 Maj, 2 AltGr/Option, 3 AltGr/Option + Maj. */
  mod: number;
  /** Doigt (0..9). */
  f: number;
}

export type KeyMap = Record<string, KeyInfo>;

export function getLayout(id: string): Layout {
  return LAYOUTS[id as LayoutId] ?? LAYOUTS['azerty-pc'];
}

/** Table caractère → touche, en gardant le modificateur le plus simple en cas de doublon. */
export function buildKeyMap(layout: Layout): KeyMap {
  const map: KeyMap = { ' ': { r: 4, i: 0, mod: 0, f: 4 } };
  layout.rows.forEach((row, r) =>
    row.forEach((k, i) => {
      if (!k) return;
      [...k].forEach((ch, mod) => {
        if (ch === ' ') return;
        const prev = map[ch];
        if (prev && prev.mod <= mod) return;
        map[ch] = { r, i, mod, f: FINGERS[r][i] };
      });
    }),
  );
  return map;
}

export function modifierText(layout: Layout, mod: number): string {
  return ['', 'Maj + ', layout.alt + ' + ', layout.alt + ' + Maj + '][mod] ?? '';
}

/**
 * Libellé de la touche physique : lettre en capitale ; sur la rangée des chiffres,
 * le chiffre s'il est sur la touche (AZERTY : « touche 4 » plutôt que « touche ' »).
 */
export function keyLabel(layout: Layout, r: number, i: number): string {
  const k = layout.rows[r]?.[i];
  if (!k) return '';
  const [base, shift] = [...k];
  if (r === 0 && shift && /\d/.test(shift)) return shift;
  return /\p{L}/u.test(base) ? base.toUpperCase() : base;
}

/** « AltGr + touche 4 · index gauche », « Espace · pouce », « Maj + touche A · … ». */
export function keyHint(layout: Layout, map: KeyMap, ch: string): string {
  const k = map[ch];
  if (!k) return '';
  if (ch === ' ') return 'Espace · pouce';
  return (
    modifierText(layout, k.mod) +
    'touche ' +
    keyLabel(layout, k.r, k.i) +
    (layout.dead.includes(ch) ? ' puis Espace' : '') +
    ' · ' +
    FINGER_NAMES[k.f]
  );
}

/** Disposition devinée depuis la langue et la plateforme (fr + Mac → AZERTY Mac). */
export function guessLayout(language = 'fr', platform = ''): LayoutId {
  const lang = language.slice(0, 2).toLowerCase();
  const mac = /Mac/i.test(platform);
  if (lang === 'fr') return mac ? 'azerty-mac' : 'azerty-pc';
  if (lang === 'de') return 'qwertz-de';
  return 'qwerty-us';
}

/** Identifiants des touches spéciales du clavier virtuel. */
export const SPECIAL_KEYS = {
  space: 'sp',
  backspace: 'bs',
  enter: 'ent2',
  shiftLeft: 'shl',
  shiftRight: 'shr',
  altLeft: 'alt',
  altRight: 'alt2',
  altGr: 'altgr',
} as const;

export const keyId = (r: number, i: number) => `${r}-${i}`;

export interface KeyboardGuide {
  /** Ids des touches à surligner (`r-i` ou touches spéciales). */
  keys: string[];
  /** Texte d'aide sous le terminal. */
  hint: string;
}

/**
 * Touche(s) à surligner pour la suite de la saisie :
 * ⌫ si erreur, Entrée si ligne complète, sinon la touche + son modificateur
 * (Maj du côté opposé à la main qui frappe, AltGr ou les deux Option sur Mac).
 */
export function keyboardGuide(layout: Layout, map: KeyMap, target: string, typed: string): KeyboardGuide {
  if (hasError(typed, target)) return { keys: [SPECIAL_KEYS.backspace], hint: 'Corrige avec ⌫' };
  if (typed.length >= target.length) return { keys: [SPECIAL_KEYS.enter], hint: 'Entrée pour exécuter' };
  const ch = target[typed.length];
  const k = map[ch];
  if (!k) return { keys: [], hint: 'Caractère hors disposition : ' + ch };
  const keys = [ch === ' ' ? SPECIAL_KEYS.space : keyId(k.r, k.i)];
  if (k.mod & MOD_SHIFT) keys.push(k.f < 5 ? SPECIAL_KEYS.shiftRight : SPECIAL_KEYS.shiftLeft);
  if (k.mod & MOD_ALT) {
    if (layout.mac) keys.push(SPECIAL_KEYS.altLeft, SPECIAL_KEYS.altRight);
    else keys.push(SPECIAL_KEYS.altGr);
  }
  return { keys, hint: keyHint(layout, map, ch) };
}

export interface HandPosition {
  leftIndex: string;
  rightIndex: string;
  left: string[];
  right: string[];
}

/** Touches de repos et repères en relief, pour l'encart « Position des mains ». */
export function handPosition(layout: Layout): HandPosition {
  const home = [0, 1, 2, 3, 6, 7, 8, 9].map((i) => keyLabel(layout, 2, i));
  return {
    leftIndex: keyLabel(layout, 2, 3),
    rightIndex: keyLabel(layout, 2, 6),
    left: home.slice(0, 4),
    right: home.slice(4),
  };
}
