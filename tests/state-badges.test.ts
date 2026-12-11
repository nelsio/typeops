import { describe, expect, it } from 'vitest';
import { createState, defaultsFor, hashItems, migrate, MigrationError, reconcileLessons } from '../src/engine/state';
import { finalizePending, record } from '../src/engine/session';
import { BADGES, BADGE_CATEGORIES, evaluateBadges, type BadgeContext } from '../src/engine/badges';
import { buildKeyMap, LAYOUTS } from '../src/engine/layouts';
import { buildStages, newLearnProgress } from '../src/engine/learn';
import type { SessionRecord, State } from '../src/engine/types';
import { PACKS } from './fixtures';

const D = defaultsFor(PACKS, 'azerty-pc');
const rec = (o: Partial<SessionRecord> = {}): SessionRecord => ({
  id: 'x' + Math.random(),
  t: new Date(2026, 11, 7, 14).getTime(), // lundi
  lessonId: 'rocky-1',
  title: 't',
  mode: 'lesson',
  lines: 1,
  ok: 10,
  err: 0,
  ms: 5000,
  wpm: 24,
  acc: 100,
  xp: 10,
  maxCombo: 10,
  from: 0,
  to: 1,
  completed: false,
  ...o,
});

describe('état et migration', () => {
  it('valeurs par défaut', () => {
    const s = createState(D);
    expect(s.schemaVersion).toBe(1);
    expect(s.mixSelection).toEqual(['rocky', 'git']);
    expect(s.ui).toEqual({ side: 'learn', pack: 'rocky', current: 'learn' });
    expect(s.options).toMatchObject({ learnTargetWpm: 20, learnLines: 3, learnMinAcc: 95, learnLineLength: 60, mixLength: 20 });
  });

  it('rien ou n’importe quoi : état neuf', () => {
    expect(migrate(null, D)).toEqual(createState(D));
    expect(migrate('bonjour', D)).toEqual(createState(D));
    expect(migrate({ foo: 1 }, D)).toEqual(createState(D));
  });

  it('v1 incomplet complété par les défauts, valeurs invalides corrigées', () => {
    const s = migrate({ schemaVersion: 1, xp: 120, options: { mixLength: 33, sound: true }, layout: 'dvorak' }, D);
    expect(s.xp).toBe(120);
    expect(s.options.sound).toBe(true);
    expect(s.options.mixLength).toBe(20);
    expect(s.layout).toBe('azerty-pc');
    expect(s.totals).toEqual({ lines: 0, ok: 0, err: 0, ms: 0, sessions: 0 });
  });

  it('version future : erreur explicite', () => {
    expect(() => migrate({ schemaVersion: 2 }, D)).toThrow(MigrationError);
  });

  it('aller-retour v1 sans perte', () => {
    const s = createState(D);
    s.xp = 999;
    s.history.push(rec());
    s.lessons['rocky-1'] = { pos: 3, done: false, bestWpm: 0, contentHash: 'abc' };
    s.learn['azerty-pc'] = { n: 12, recent: [{ w: 20, a: 99 }], keys: { f: { ok: 3, err: 1 } }, lines: 4 };
    s.mix = { packs: ['rocky'], items: [{ c: 'ls', p: '$' }], pos: 0, done: false };
    expect(migrate(JSON.parse(JSON.stringify(s)), D)).toEqual(s);
  });

  it('import d’un export du prototype', () => {
    const proto = {
      v: 1,
      xp: 321,
      tot: { lines: 12, ok: 400, err: 9, ms: 90000, sessions: 2 },
      best: { wpm: 31, combo: 60 },
      lessons: { 'rocky-1': { pos: 4, done: false, bw: 0 }, 'git-1': { pos: 8, done: true, bw: 38 } },
      hist: [{ t: 1700000000000, id: 'rocky-1', title: 'Rocky', mode: 'leçon', lines: 4, wpm: 30, acc: 97.5, xp: 80, from: 0, to: 4, done: false }],
      days: ['2026-12-06'],
      miss: { '|': 3 },
      badges: { first: 1700000000000 },
      flags: { perfect: true },
      opt: { block: true, sound: false, kb: true, target: 25, lines: 4, len: 90, minAcc: 98, mixLen: 40, acc: false, dig: true },
      pack: 'global',
      side: 'lecons',
      cur: 'rocky-1',
      pending: null,
      layout: 'azerty-mac',
      learn: { 'azerty-mac': { n: 14, recent: [], keys: {}, lines: 30 } },
      mixSel: ['rocky'],
      mix: null,
    };
    const s = migrate(proto, D);
    expect(s.xp).toBe(321);
    expect(s.totals.ok).toBe(400);
    expect(s.lessons['git-1']).toEqual({ pos: 8, done: true, bestWpm: 38 });
    expect(s.history[0]).toMatchObject({ mode: 'lesson', lessonId: 'rocky-1', wpm: 30, completed: false });
    expect(s.history[0].id).toBeTruthy();
    expect(s.options).toMatchObject({ blockOnError: true, learnTargetWpm: 25, learnLines: 4, learnLineLength: 90, learnMinAcc: 98, mixLength: 40, learnAccents: false });
    expect(s.ui).toEqual({ side: 'packs', pack: 'global', current: 'rocky-1' });
    expect(s.layout).toBe('azerty-mac');
    expect(s.learn['azerty-mac'].n).toBe(14);
  });

  it('pack modifié : pos ramené à la nouvelle longueur seulement si elle est dépassée', () => {
    const s = createState(D);
    const items = PACKS[0].lessons[0].items;
    s.lessons['rocky-1'] = { pos: 12, done: false, bestWpm: 0, contentHash: 'old' };
    s.lessons['rocky-2'] = { pos: 5, done: false, bestWpm: 0, contentHash: 'old' };
    s.lessons['git-1'] = { pos: 6, done: false, bestWpm: 0, contentHash: hashItems(PACKS[1].lessons[0].items) };
    reconcileLessons(s, PACKS);
    expect(s.lessons['rocky-1']).toMatchObject({ pos: items.length, contentHash: hashItems(items) });
    expect(s.lessons['rocky-2'].pos).toBe(5);
    expect(s.lessons['git-1'].pos).toBe(6);
  });

  it('hash sensible aux commandes, pas aux explications', () => {
    expect(hashItems([{ c: 'ls' }])).toBe(hashItems([{ c: 'ls', e: 'liste' }]));
    expect(hashItems([{ c: 'ls' }])).not.toBe(hashItems([{ c: 'ls -l' }]));
  });
});

describe('record()', () => {
  it('ignore une session sans frappe', () => {
    const s = createState(D);
    expect(record(s, rec({ ok: 0, err: 0 }))).toBe(false);
    expect(s.history).toHaveLength(0);
  });

  it('records et drapeaux', () => {
    const s = createState(D);
    record(s, rec({ lines: 5, wpm: 42 }));
    expect(s.best.wpm).toBe(42);
    record(s, rec({ lines: 4, wpm: 90 }));
    expect(s.best.wpm).toBe(42); // moins de 5 lignes : pas de record
    record(s, rec({ lines: 10, acc: 99 }));
    expect(s.flags.acc99).toBe(true);
    record(s, rec({ lines: 5, t: new Date(2026, 11, 7, 23, 30).getTime() }));
    expect(s.flags.night).toBe(true);
    record(s, rec({ lines: 5, t: new Date(2026, 11, 5, 10).getTime() })); // samedi
    expect(s.flags.weekend).toBe(true);
    record(s, rec({ mode: 'chrono', completed: true, lines: 10 }));
    expect(s.flags).toMatchObject({ chrono: true, chrono10: true });
    record(s, rec({ mode: 'mix', completed: true, to: 40 }));
    expect(s.flags).toMatchObject({ mix: true, mix40: true });
    expect(s.totals.sessions).toBe(7);
  });

  it('historique plafonné, plus récentes d’abord', () => {
    const s = createState(D);
    for (let i = 0; i < 510; i++) record(s, rec({ id: 'r' + i }));
    expect(s.history).toHaveLength(500);
    expect(s.history[0].id).toBe('r509');
  });

  it('finalizePending', () => {
    const s = createState(D);
    s.pending = rec({ id: 'p1' });
    expect(finalizePending(s)).toBe(true);
    expect(s.pending).toBeNull();
    expect(s.history[0].id).toBe('p1');
  });
});

describe('badges', () => {
  const ctx = (s: State, n = 8): BadgeContext => {
    const l = LAYOUTS['azerty-pc'];
    const stages = buildStages(l, buildKeyMap(l), { accents: true, digits: true });
    return { state: s, packs: PACKS, learn: { ...newLearnProgress(), n }, stages, now: new Date(2026, 11, 7, 12) };
  };

  it('53 badges, ids uniques, 8 catégories', () => {
    expect(BADGES).toHaveLength(53);
    expect(new Set(BADGES.map((b) => b.id)).size).toBe(53);
    expect(BADGE_CATEGORIES).toHaveLength(8);
  });

  it('obtenus une seule fois, avec la date', () => {
    const s = createState(D);
    s.totals.lines = 100;
    const got = evaluateBadges(ctx(s)).map((b) => b.id);
    expect(got).toEqual(['first', 'l100']);
    expect(s.badges.first).toBe(new Date(2026, 11, 7, 12).getTime());
    expect(evaluateBadges(ctx(s))).toEqual([]);
  });

  it('niveaux, combo, série', () => {
    const s = createState(D);
    s.xp = 60 * 3 ** 2; // niveau 4
    s.best.combo = 150;
    s.days = ['2026-12-05', '2026-12-06', '2026-12-07'];
    const got = evaluateBadges(ctx(s)).map((b) => b.id);
    expect(got).toEqual(expect.arrayContaining(['lv4', 'c50', 'c150', 's3']));
    expect(got).not.toContain('lv7');
    expect(got).not.toContain('s7');
  });

  it('packs : tout terminé, polyglotte, global', () => {
    const s = createState(D);
    for (const p of PACKS) for (const l of p.lessons) s.lessons[l.id] = { pos: 8, done: true, bestWpm: 30 };
    const got = evaluateBadges(ctx(s)).map((b) => b.id);
    expect(got).toEqual(expect.arrayContaining(['rocky', 'git', 'fr', 'global']));
    expect(got).not.toContain('poly'); // seulement 3 packs
    expect(got).not.toContain('k8s'); // pack absent : jamais obtenu
  });

  it('apprentissage : rangée de repos, majuscules, tout débloqué', () => {
    const s = createState(D);
    expect(evaluateBadges(ctx(s, 10)).map((b) => b.id)).toContain('home');
    const s2 = createState(D);
    expect(evaluateBadges(ctx(s2, 26)).map((b) => b.id)).not.toContain('alpha');
    expect(evaluateBadges(ctx(s2, 27)).map((b) => b.id)).toContain('alpha');
    const s3 = createState(D);
    expect(evaluateBadges(ctx(s3, 999)).map((b) => b.id)).toContain('sym');
  });
});
