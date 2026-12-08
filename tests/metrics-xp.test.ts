import { describe, expect, it } from 'vitest';
import { accuracy, activeDelta, dayKey, streak, wpm } from '../src/engine/metrics';
import { comboMultiplier, levelFor, levelProgress, titleFor, xpForLevel } from '../src/engine/xp';

describe('temps actif', () => {
  it('ajoute 0 à la première frappe', () => {
    expect(activeDelta(0, 1_000_000)).toBe(0);
  });
  it("ajoute l'écart réel entre deux frappes", () => {
    expect(activeDelta(1000, 1250)).toBe(250);
  });
  it('plafonne les pauses à 3 s', () => {
    expect(activeDelta(1000, 1000 + 3000)).toBe(3000);
    expect(activeDelta(1000, 1000 + 60_000)).toBe(3000);
  });
});

describe('MPM', () => {
  it('round((ok / 5) / (ms / 60000))', () => {
    expect(wpm(250, 60_000)).toBe(50);
    expect(wpm(100, 30_000)).toBe(40);
    expect(wpm(13, 10_000)).toBe(16); // 15,6 arrondi
  });
  it('vaut 0 si ms < 800', () => {
    expect(wpm(10, 799)).toBe(0);
    expect(wpm(10, 0)).toBe(0);
    expect(wpm(10, 800)).toBe(150);
  });
  it("ne monte pas pendant une pause : le temps actif plafonné fait baisser le MPM d'un retour", () => {
    // 50 frappes à 200 ms, puis une pause de 30 s, puis une frappe.
    let ms = 0;
    let last = 0;
    let t = 1_000;
    for (let i = 0; i < 50; i++) {
      ms += activeDelta(last, t);
      last = t;
      t += 200;
    }
    const before = wpm(50, ms);
    t += 30_000;
    ms += activeDelta(last, t);
    const after = wpm(51, ms);
    expect(after).toBeLessThan(before);
    expect(ms).toBe(49 * 200 + 3000);
  });
});

describe('précision', () => {
  it('ok / (ok + err), arrondie à 0,1 %', () => {
    expect(accuracy(0, 0)).toBe(100);
    expect(accuracy(99, 1)).toBe(99);
    expect(accuracy(2, 1)).toBe(66.7);
    expect(accuracy(1, 2)).toBe(33.3);
    expect(accuracy(997, 3)).toBe(99.7);
  });
});

describe('XP et niveaux', () => {
  it('multiplicateur de combo : x1, x1,5 (25), x2 (50), x2,5 (75), x3 (100+)', () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(24)).toBe(1);
    expect(comboMultiplier(25)).toBe(1.5);
    expect(comboMultiplier(49)).toBe(1.5);
    expect(comboMultiplier(50)).toBe(2);
    expect(comboMultiplier(75)).toBe(2.5);
    expect(comboMultiplier(100)).toBe(3);
    expect(comboMultiplier(1000)).toBe(3);
  });
  it('niveau = floor(sqrt(xp / 60)) + 1 et XP requise = 60 × (L-1)²', () => {
    expect(levelFor(0)).toBe(1);
    expect(levelFor(59)).toBe(1);
    expect(levelFor(60)).toBe(2);
    expect(levelFor(239)).toBe(2);
    expect(levelFor(240)).toBe(3);
    for (let L = 1; L <= 30; L++) {
      expect(xpForLevel(L)).toBe(60 * (L - 1) ** 2);
      expect(levelFor(xpForLevel(L))).toBe(L);
      if (L > 1) expect(levelFor(xpForLevel(L) - 0.5)).toBe(L - 1);
    }
  });
  it('titres par tranche de 3 niveaux', () => {
    expect(titleFor(1)).toBe('Stagiaire');
    expect(titleFor(3)).toBe('Stagiaire');
    expect(titleFor(4)).toBe('Junior Ops');
    expect(titleFor(7)).toBe('Admin sys');
    expect(titleFor(13)).toBe('SRE');
    expect(titleFor(19)).toBe('Kube wizard');
    expect(titleFor(22)).toBe('Root');
    expect(titleFor(99)).toBe('Root');
  });
  it('progression dans le niveau', () => {
    const p = levelProgress(150);
    expect(p).toMatchObject({ level: 2, from: 60, to: 240 });
    expect(p.ratio).toBeCloseTo(0.5);
  });
});

describe('série de jours (date locale)', () => {
  const now = new Date(2026, 11, 7, 10, 0); // 7 déc. 2026
  it('compte depuis aujourd’hui', () => {
    expect(streak(['2026-12-05', '2026-12-06', '2026-12-07'], now)).toBe(3);
  });
  it('part d’hier si rien aujourd’hui', () => {
    expect(streak(['2026-12-05', '2026-12-06'], now)).toBe(2);
  });
  it('s’arrête au premier trou', () => {
    expect(streak(['2026-12-03', '2026-12-05', '2026-12-07'], now)).toBe(1);
    expect(streak(['2026-12-04'], now)).toBe(0);
  });
  it('traverse les changements de mois', () => {
    expect(streak(['2026-11-30', '2026-12-01'], new Date(2026, 11, 1, 23, 59))).toBe(2);
  });
  it('dayKey est en date locale', () => {
    expect(dayKey(new Date(2026, 0, 2, 0, 30))).toBe('2026-01-02');
    expect(dayKey(new Date(2026, 0, 2, 23, 30))).toBe('2026-01-02');
  });
});
