import { describe, expect, it } from 'vitest';
import {
  LAYOUTS,
  LAYOUT_IDS,
  buildKeyMap,
  guessLayout,
  handPosition,
  keyboardGuide,
  keyHint,
  type Layout,
} from '../src/engine/layouts';
import {
  START_STAGES,
  buildStages,
  commandFragments,
  generateLine,
  lineStats,
  newLearnProgress,
  recordLearnLine,
  typableWords,
  unlockedSet,
} from '../src/engine/learn';

const opts = { accents: true, digits: true };
const stagesOf = (l: Layout, o = opts) => buildStages(l, buildKeyMap(l), o);

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
function seeded(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('dispositions', () => {
  it('chaque disposition a 4 rangées alignées sur la table des doigts', () => {
    for (const id of LAYOUT_IDS) {
      const l = LAYOUTS[id];
      expect(l.rows).toHaveLength(4);
      expect(l.rows[0]).toHaveLength(13);
      expect(l.rows[3]).toHaveLength(11);
    }
  });

  it('garde le modificateur le plus simple quand un caractère existe deux fois', () => {
    const m = buildKeyMap(LAYOUTS['azerty-pc']);
    // ^ : touche morte de base (rangée haut) et AltGr+9
    expect(m['^']).toMatchObject({ r: 1, i: 10, mod: 0 });
  });

  const guideFor = (id: keyof typeof LAYOUTS, ch: string) => {
    const l = LAYOUTS[id];
    return keyboardGuide(l, buildKeyMap(l), ch, '');
  };

  it.each([
    // [disposition, caractère, touches surlignées, aide]
    ['azerty-pc', '{', ['0-4', 'altgr'], 'AltGr + touche 4 · index gauche'],
    ['azerty-pc', '|', ['0-6', 'altgr'], 'AltGr + touche 6 · index droit'],
    ['azerty-pc', '~', ['0-2', 'altgr'], 'AltGr + touche 2 puis Espace · annulaire gauche'],
    ['azerty-pc', '$', ['1-11'], 'touche $ · auriculaire droit'],
    ['azerty-pc', '@', ['0-10', 'altgr'], 'AltGr + touche 0 · auriculaire droit'],
    ['azerty-mac', '{', ['0-5', 'alt', 'alt2'], 'Option + touche 5 · index gauche'],
    ['azerty-mac', '|', ['2-8', 'shl', 'alt', 'alt2'], 'Option + Maj + touche L · annulaire droit'],
    ['azerty-mac', '~', ['3-6', 'alt', 'alt2'], 'Option + touche N puis Espace · index droit'],
    ['azerty-mac', '$', ['1-11'], 'touche $ · auriculaire droit'],
    ['azerty-mac', '@', ['0-0'], 'touche @ · auriculaire gauche'],
  ] as const)('%s : %s → %j (%s)', (id, ch, keys, hint) => {
    const g = guideFor(id, ch);
    expect(g.keys).toEqual(keys);
    expect(g.hint).toBe(hint);
  });

  it('Maj du côté opposé à la main qui frappe', () => {
    expect(guideFor('qwerty-us', 'A').keys).toEqual(['2-0', 'shr']);
    expect(guideFor('qwerty-us', 'P').keys).toEqual(['1-9', 'shl']);
  });

  it('⌫ si erreur, Entrée si ligne complète, espace', () => {
    const l = LAYOUTS['azerty-pc'];
    const m = buildKeyMap(l);
    expect(keyboardGuide(l, m, 'ls', 'lx').keys).toEqual(['bs']);
    expect(keyboardGuide(l, m, 'ls', 'ls').keys).toEqual(['ent2']);
    expect(keyboardGuide(l, m, 'l s', 'l')).toEqual({ keys: ['sp'], hint: 'Espace · pouce' });
  });

  it('caractère hors disposition', () => {
    expect(guideFor('qwerty-us', 'é').hint).toBe('Caractère hors disposition : é');
  });

  it('keyHint sur une lettre majuscule', () => {
    const l = LAYOUTS['azerty-pc'];
    expect(keyHint(l, buildKeyMap(l), 'Q')).toBe('Maj + touche Q · auriculaire gauche');
  });

  it('disposition devinée depuis la langue et la plateforme', () => {
    expect(guessLayout('fr-FR', 'MacIntel')).toBe('azerty-mac');
    expect(guessLayout('fr-FR', 'Win32')).toBe('azerty-pc');
    expect(guessLayout('de-DE', 'Linux x86_64')).toBe('qwertz-de');
    expect(guessLayout('en-US', 'MacIntel')).toBe('qwerty-us');
  });

  it('position des mains : repères F/J sur AZERTY, F/J sur QWERTZ', () => {
    expect(handPosition(LAYOUTS['azerty-pc'])).toEqual({
      leftIndex: 'F',
      rightIndex: 'J',
      left: ['Q', 'S', 'D', 'F'],
      right: ['J', 'K', 'L', 'M'],
    });
    expect(handPosition(LAYOUTS['qwerty-us']).left).toEqual(['A', 'S', 'D', 'F']);
  });
});

describe('étapes d’apprentissage', () => {
  it.each(LAYOUT_IDS)('%s : départ avec f j, puis d k s l e i', (id) => {
    const st = stagesOf(LAYOUTS[id]);
    expect(st.slice(0, START_STAGES)).toEqual(['f', 'j']);
    expect(st.slice(0, 8)).toEqual(['f', 'j', 'd', 'k', 's', 'l', 'e', 'i']);
  });

  it('toutes les lettres, puis les majuscules d’un coup, puis les symboles', () => {
    const st = stagesOf(LAYOUTS['azerty-pc']);
    const letters = st.slice(0, 26);
    expect(letters.join('').split('').sort().join('')).toBe('abcdefghijklmnopqrstuvwxyz');
    expect(st[26]).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    expect(st[27]).toBe('-');
    expect(st.at(-1)).toBe('0123456789');
  });

  it('les étapes optionnelles sont en fin de liste', () => {
    const l = LAYOUTS['azerty-pc'];
    const all = stagesOf(l, { accents: true, digits: true });
    const none = stagesOf(l, { accents: false, digits: false });
    expect(all.slice(0, none.length)).toEqual(none);
    expect(all.slice(none.length)).toEqual(['é', 'è', 'à', 'ç', 'ù', '0123456789']);
  });

  it('un symbole absent de la disposition est sauté', () => {
    const us = stagesOf(LAYOUTS['qwerty-us']);
    expect(us).not.toContain('é');
    const de = stagesOf(LAYOUTS['qwertz-de']);
    expect(de).toContain('ü');
    expect(de).toContain('ß');
  });

  it('fragments de commandes : uniquement des caractères débloqués, ≥ 2, coupés à 12', () => {
    const set = new Set([...'fjdkslei ']);
    expect(commandFragments(['sudo', 'disks', '--fields', 'mount'], set).sort()).toEqual(['disks', 'fields']);
    const long = new Set([...'abcdefghijklmnopqrstuvwxyz']);
    expect(commandFragments(['abcdefghijklmnopq'], long)).toEqual(['abcdefghijkl']);
  });

  it('mots tapables', () => {
    const set = unlockedSet(['f', 'j', 'd', 'k', 's', 'l', 'e', 'i'], 8);
    expect(typableWords(['les', 'fils', 'side', 'disks', 'sudo', 'élise'], set)).toEqual(['les', 'fils', 'side', 'disks']);
  });

  it('les lignes générées ne contiennent que des touches débloquées', () => {
    const l = LAYOUTS['azerty-pc'];
    const st = stagesOf(l);
    const rng = seeded(42);
    const dict = ['les', 'fils', 'side', 'disks', 'lisse', 'file', 'kid', 'skis', 'dessus', 'mount'];
    const tokens = ['sudo', 'dnf', 'disk', 'kill', '--fields', 'sed', 'self'];
    for (const n of [8, 9, 12, 20, 27, 35]) {
      const set = unlockedSet(st, n);
      for (let k = 0; k < 30; k++) {
        const line = generateLine({ stages: st, n, dictionary: dict, tokens, length: 60, rng });
        for (const ch of line.c) expect(set.has(ch), `« ${ch} » dans « ${line.c} » (étape ${n})`).toBe(true);
        expect(line.c.length).toBeGreaterThanOrEqual(53);
        expect(line.c).not.toMatch(/^ | $|  /);
      }
    }
  });

  it('moins de 6 lettres : uniquement des pseudo-mots de 2 à 4 lettres avec la touche récente', () => {
    const st = stagesOf(LAYOUTS['azerty-pc']);
    const rng = seeded(11);
    const dict = ['fd', 'jf', 'kid', 'les', 'fils', 'disks'];
    const tokens = ['fdisk', 'kdj'];
    for (const n of [2, 3, 4, 5]) {
      const focus = st[n - 1];
      for (let k = 0; k < 20; k++) {
        const line = generateLine({ stages: st, n, dictionary: dict, tokens, length: 60, rng });
        expect(line.e).toMatch(/Pseudo-mots/);
        for (const w of line.c.split(' ')) {
          expect(w.length).toBeGreaterThanOrEqual(2);
          expect(w.length).toBeLessThanOrEqual(4);
          expect(w).toContain(focus);
        }
      }
    }
    const later = generateLine({ stages: st, n: 6, dictionary: dict, tokens, length: 60, rng: seeded(1) });
    expect(later.e).not.toMatch(/Pseudo-mots/);
  });

  it('respecte la longueur réglée', () => {
    const st = stagesOf(LAYOUTS['azerty-pc']);
    const rng = seeded(7);
    for (const length of [40, 60, 90, 130]) {
      const line = generateLine({ stages: st, n: 12, dictionary: ['les', 'fils'], tokens: [], length, rng });
      expect(line.c.length).toBeGreaterThanOrEqual(length - 7);
      expect(line.c.length).toBeLessThan(length + 12);
    }
  });

  it('la touche récente est travaillée en priorité', () => {
    const st = stagesOf(LAYOUTS['azerty-pc']);
    const rng = seeded(3);
    // étape 9 = q (auriculaire gauche sur AZERTY)
    expect(st[8]).toBe('q');
    let lines = 0;
    for (let k = 0; k < 20; k++) {
      const line = generateLine({ stages: st, n: 9, dictionary: ['les', 'fils', 'side', 'disks', 'lisse'], tokens: [], length: 60, rng });
      if (line.c.includes('q')) lines++;
    }
    expect(lines).toBe(20);
  });
});

describe('déblocage', () => {
  const rules = { lines: 3, minAcc: 95, targetWpm: 20 };
  const st = ['f', 'j', 'd', 'k', 's', 'l', 'e', 'i', 'q', 'm'];

  it('départ à 2 étapes', () => {
    expect(newLearnProgress().n).toBe(2);
  });

  it('N lignes d’affilée au-dessus des seuils débloquent l’étape suivante', () => {
    const p = { ...newLearnProgress(), n: 8 };
    expect(recordLearnLine(p, { w: 25, a: 98 }, rules, st)).toBeNull();
    expect(recordLearnLine(p, { w: 22, a: 96 }, rules, st)).toBeNull();
    expect(recordLearnLine(p, { w: 20, a: 95 }, rules, st)).toBe('q');
    expect(p.n).toBe(9);
    expect(p.recent).toEqual([]);
    expect(p.lines).toBe(3);
  });

  it('une ligne ratée oblige à recommencer la série', () => {
    const p = { ...newLearnProgress(), n: 8 };
    recordLearnLine(p, { w: 25, a: 98 }, rules, st);
    recordLearnLine(p, { w: 25, a: 90 }, rules, st);
    recordLearnLine(p, { w: 25, a: 98 }, rules, st);
    expect(p.n).toBe(8);
    expect(recordLearnLine(p, { w: 25, a: 98 }, rules, st)).toBeNull();
    expect(recordLearnLine(p, { w: 25, a: 98 }, rules, st)).toBe('q');
  });

  it('trop lent : pas de déblocage', () => {
    const p = { ...newLearnProgress(), n: 8 };
    for (let i = 0; i < 5; i++) recordLearnLine(p, { w: 19, a: 100 }, rules, st);
    expect(p.n).toBe(8);
  });

  it('réglage à 1 ligne', () => {
    const p = { ...newLearnProgress(), n: 8 };
    expect(recordLearnLine(p, { w: 30, a: 100 }, { ...rules, lines: 1 }, st)).toBe('q');
  });

  it('rien au-delà de la dernière étape', () => {
    const p = { ...newLearnProgress(), n: st.length };
    for (let i = 0; i < 3; i++) expect(recordLearnLine(p, { w: 99, a: 100 }, rules, st)).toBeNull();
    expect(p.n).toBe(st.length);
  });

  it('statistiques de ligne arrondies', () => {
    expect(lineStats(50, 1, 30_000)).toEqual({ w: 20, a: 98 });
    expect(lineStats(10, 0, 500)).toEqual({ w: 0, a: 100 });
  });
});
