import { describe, expect, it } from 'vitest';
import { applyInput, hasError, scoreStroke, segments, type StrokeCounters } from '../src/engine/typing';

const counters = (): StrokeCounters => ({ ok: 0, err: 0, combo: 0, maxCombo: 0, xp: 0 });

/** Tape `chars` un par un (comme des événements input successifs). */
function typeAll(target: string, chars: string, block = false, start = '') {
  const c = counters();
  let typed = start;
  for (const ch of chars) {
    const r = applyInput(typed, typed + ch, target, block);
    for (const s of r.strokes) scoreStroke(c, s);
    typed = r.typed;
  }
  return { typed, c };
}

describe('comparaison saisie / cible', () => {
  it('caractère juste : ok, combo, XP', () => {
    const { typed, c } = typeAll('ls -la', 'ls');
    expect(typed).toBe('ls');
    expect(c).toMatchObject({ ok: 2, err: 0, combo: 2, xp: 2 });
  });

  it('caractère faux : err, combo remis à 0', () => {
    const { typed, c } = typeAll('ls -la', 'lx');
    expect(typed).toBe('lx');
    expect(c).toMatchObject({ ok: 1, err: 1, combo: 0, maxCombo: 1 });
  });

  it('préfixe faux : un caractère égal à la cible compte faux tant que le préfixe est faux', () => {
    const r1 = applyInput('', 'x', 'ab', false);
    expect(r1.strokes[0]).toMatchObject({ correct: false, clean: true, expected: 'a' });
    const r2 = applyInput('x', 'xb', 'ab', false);
    expect(r2.strokes[0]).toMatchObject({ ch: 'b', expected: 'b', correct: false, clean: false });
  });

  it('bloquer sur erreur : le caractère faux est compté mais pas ajouté', () => {
    const { typed, c } = typeAll('git', 'gxit', true);
    expect(typed).toBe('git');
    expect(c).toMatchObject({ ok: 3, err: 1 });
  });

  it('retour arrière libre : ni juste ni erreur', () => {
    const r = applyInput('lx', 'l', 'ls', false);
    expect(r).toEqual({ typed: 'l', strokes: [] });
  });

  it('remplacement (Ctrl+Retour arrière, autocorrection) : rien de compté', () => {
    const r = applyInput('kubectl get', 'kubectl ', 'kubectl get pods', false);
    expect(r.strokes).toHaveLength(0);
    expect(r.typed).toBe('kubectl ');
  });

  it('plusieurs caractères en un événement (touche morte, collage) : chacun est évalué', () => {
    const r = applyInput('', 'ê', 'être', false);
    expect(r.strokes).toEqual([{ ch: 'ê', expected: 'ê', correct: true, clean: true }]);
    const r2 = applyInput('e', 'e^x', 'e^y', false);
    expect(r2.strokes.map((s) => s.correct)).toEqual([true, false]);
  });

  it('les sauts de ligne du champ sont ignorés', () => {
    expect(applyInput('', 'a\n', 'ab', false).typed).toBe('a');
  });

  it('caractères au-delà de la cible : erreurs sans caractère attendu', () => {
    const r = applyInput('ab', 'abc', 'ab', false);
    expect(r.strokes[0]).toMatchObject({ expected: undefined, correct: false, clean: true });
  });

  it('combo et multiplicateur : 25 justes → XP 24 × 1 + 1,5', () => {
    const target = 'a'.repeat(30);
    const { c } = typeAll(target, 'a'.repeat(25));
    expect(c.xp).toBe(24 + 1.5);
    const { c: c2 } = typeAll(target, 'a'.repeat(30));
    expect(c2.xp).toBe(24 + 6 * 1.5);
  });

  it('palier de combo signalé tous les 25', () => {
    const c = counters();
    let milestones = 0;
    for (let i = 0; i < 100; i++)
      if (scoreStroke(c, { ch: 'a', expected: 'a', correct: true, clean: true }).milestone) milestones++;
    expect(milestones).toBe(4);
  });

  it('hasError', () => {
    expect(hasError('ls', 'ls -la')).toBe(false);
    expect(hasError('lx', 'ls -la')).toBe(true);
    expect(hasError('ls -lax', 'ls -la')).toBe(true);
  });
});

describe('affichage de la ligne', () => {
  it('juste / faux / à taper avec curseur', () => {
    const s = segments('abc', 'ax');
    expect(s.map((x) => [x.text, x.kind, x.caret])).toEqual([
      ['a', 'ok', false],
      ['b', 'bad', false],
      ['c', 'todo', true],
    ]);
  });
  it('un espace attendu mais faux s’affiche ·', () => {
    expect(segments('a b', 'axb')[1]).toMatchObject({ text: '·', kind: 'bad' });
  });
  it('caractères en trop en « extra », curseur final', () => {
    const s = segments('ab', 'abcd');
    expect(s.at(-2)).toMatchObject({ text: 'cd', kind: 'extra' });
    expect(s.at(-1)).toMatchObject({ caret: true });
  });
});
