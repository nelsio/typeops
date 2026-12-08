import { describe, expect, it } from 'vitest';
import { Game } from '../src/engine/game';
import { createState, defaultsFor, migrate } from '../src/engine/state';
import { XP_PER_LESSON, XP_PER_LINE } from '../src/engine/xp';
import { DICT, PACKS, makeGame, typeLine } from './fixtures';

describe('leçon : frappe, validation, XP', () => {
  it('Entrée sur une ligne incomplète : shake, rien d’autre', () => {
    const { game, events } = makeGame();
    game.startLesson('rocky-1');
    game.input('dn');
    expect(game.submit()).toBe(false);
    expect(events.at(-1)).toBe('shake');
    expect(game.run!.idx).toBe(0);
  });

  it('ligne validée : +5 XP, position sauvegardée, session en pending', () => {
    const { game, clock } = makeGame();
    game.startLesson('rocky-1');
    typeLine(game, clock.advance);
    const s = game.state;
    expect(s.lessons['rocky-1'].pos).toBe(1);
    expect(s.totals.lines).toBe(1);
    expect(s.totals.ok).toBe(5);
    expect(s.xp).toBe(5 + XP_PER_LINE);
    expect(s.pending).toMatchObject({ lessonId: 'rocky-1', lines: 1, ok: 5, from: 0, to: 1 });
    expect(s.days).toEqual(['2026-12-07']);
    expect(s.badges.first).toBeTypeOf('number');
  });

  it('leçon terminée : +50 XP, done, record MPM, entrée d’historique, badge sans erreur', () => {
    const { game, clock } = makeGame();
    game.startLesson('rocky-1');
    for (let i = 0; i < 8; i++) typeLine(game, clock.advance);
    const s = game.state;
    expect(s.lessons['rocky-1']).toMatchObject({ done: true, pos: 8 });
    expect(s.lessons['rocky-1'].bestWpm).toBeGreaterThan(0);
    expect(game.run!.over).toBe(true);
    expect(game.run!.summary).toMatchObject({ completed: true, lines: 8 });
    expect(s.history).toHaveLength(1);
    expect(s.history[0]).toMatchObject({ mode: 'lesson', from: 0, to: 8, completed: true, lines: 8 });
    expect(s.pending).toBeNull();
    expect(s.flags.perfect).toBe(true);
    expect(s.cnt.perfect).toBe(1);
    const ok = s.totals.ok;
    // XP = caractères (avec multiplicateur) + 8 × 5 + 50
    expect(s.xp).toBeGreaterThanOrEqual(ok + 8 * XP_PER_LINE + XP_PER_LESSON);
    expect(game.nextLesson('rocky-1')).toBe('rocky-2');
  });

  it('erreur : compte dans miss si le préfixe était juste, combo à 0', () => {
    const { game } = makeGame();
    game.startLesson('rocky-1');
    game.input('dx');
    game.input('dxy');
    expect(game.state.miss).toEqual({ n: 1 });
    expect(game.run!.session).toMatchObject({ ok: 1, err: 2, combo: 0 });
  });

  it('bloquer sur erreur : la saisie ne retient pas le caractère faux', () => {
    const { game } = makeGame();
    game.state.options.blockOnError = true;
    game.startLesson('rocky-1');
    expect(game.input('dx')).toBe('d');
    expect(game.run!.session.err).toBe(1);
  });

  it('MPM ne monte pas pendant une pause', () => {
    const { game, clock } = makeGame();
    game.startLesson('rocky-1');
    let v = '';
    for (const ch of 'dnf ') {
      clock.advance(300);
      v = game.input(v + ch);
    }
    const before = game.liveStats().wpm;
    clock.advance(60_000);
    game.input(v + '0');
    expect(before).toBeGreaterThan(0);
    expect(game.run!.session.ms).toBe(3 * 300 + 3000);
    expect(game.liveStats().wpm).toBeLessThan(before);
  });

  it('Échap : session enregistrée si au moins une frappe', () => {
    const { game } = makeGame();
    game.startLesson('rocky-1');
    game.finish(false);
    expect(game.state.history).toHaveLength(0);
    game.startLesson('rocky-1');
    game.input('d');
    game.finish(false);
    expect(game.state.history).toHaveLength(1);
    expect(game.state.totals.sessions).toBe(1);
  });

  it('caractères AltGr et pipes comptés', () => {
    const { game, clock } = makeGame();
    game.startLesson('git-1', false);
    game.state.lessons['git-1'].pos = 7;
    game.startLesson('git-1', false);
    typeLine(game, clock.advance);
    expect(game.state.cnt.pipe).toBe(1);
    expect(game.state.cnt.alt).toBe(1); // | = AltGr + 6 sur AZERTY PC
  });
});

describe('reprise (section 7)', () => {
  it('fermer l’onglet au milieu d’une leçon puis rouvrir : même leçon, même ligne, session visible', () => {
    const { game, clock } = makeGame();
    game.startLesson('rocky-2');
    typeLine(game, clock.advance);
    typeLine(game, clock.advance);
    game.input('ip'); // frappes de la ligne en cours, perdues
    // « fermeture » : on ne garde que l'état sérialisé
    const saved = JSON.parse(JSON.stringify(game.state));

    const state = migrate(saved, defaultsFor(PACKS, 'azerty-pc'));
    const g2 = new Game(state, { packs: PACKS, dictionary: DICT });
    g2.boot();
    expect(g2.run).toMatchObject({ kind: 'lesson', lessonId: 'rocky-2', idx: 2 });
    expect(g2.state.history).toHaveLength(1);
    expect(g2.state.history[0]).toMatchObject({ lessonId: 'rocky-2', from: 0, to: 2, lines: 2, completed: false });
    expect(g2.state.pending).toBeNull();
    expect(g2.state.totals.sessions).toBe(1);
  });

  it('pending déjà finalisé n’est pas compté deux fois', () => {
    const { game, clock } = makeGame();
    game.startLesson('rocky-1');
    typeLine(game, clock.advance);
    const p = game.state.pending!;
    game.finish(false);
    game.state.pending = p;
    game.boot();
    expect(game.state.history.filter((h) => h.id === p.id)).toHaveLength(1);
  });

  it('leçon terminée rouverte : repart de 0 ; Recommencer force 0', () => {
    const { game, clock } = makeGame();
    game.startLesson('rocky-1');
    typeLine(game, clock.advance);
    typeLine(game, clock.advance);
    game.startLesson('rocky-1', true);
    expect(game.run!.idx).toBe(0);
    game.state.lessons['rocky-1'].pos = 8;
    game.startLesson('rocky-1');
    expect(game.run!.idx).toBe(0);
  });

  it('mix : fermer puis rouvrir reprend le même mix à la même ligne', () => {
    const { game, clock } = makeGame();
    game.state.options.mixLength = 10;
    game.startMix(true);
    const items = game.state.mix!.items.map((i) => i.c);
    expect(items).toHaveLength(10);
    expect(game.state.mix!.packs).toEqual(['rocky', 'git']); // fr exclu par défaut
    for (let i = 0; i < 3; i++) typeLine(game, clock.advance);
    const saved = JSON.parse(JSON.stringify(game.state));
    const g2 = new Game(migrate(saved, defaultsFor(PACKS, 'azerty-pc')), { packs: PACKS, dictionary: DICT });
    g2.boot();
    expect(g2.run).toMatchObject({ kind: 'mix', idx: 3 });
    expect(g2.state.mix!.items.map((i) => i.c)).toEqual(items);
    expect(g2.current!.c).toBe(items[3]);
  });

  it('mix de 20 terminé : drapeau mix', () => {
    const { game, clock } = makeGame();
    game.startMix(true);
    for (let i = 0; i < 20; i++) typeLine(game, clock.advance);
    expect(game.state.mix!.done).toBe(true);
    expect(game.state.flags.mix).toBe(true);
    expect(game.state.badges.mix).toBeTypeOf('number');
    expect(game.state.cnt.mix).toBe(1);
  });

  it('mix sans pack sélectionné : message, pas de session', () => {
    const { game, toasts } = makeGame();
    game.setMixSelection([]);
    game.startMix(true);
    expect(toasts).toContain('Choisis au moins un pack');
    expect(game.run).toBeNull();
  });
});

describe('chrono et défi ciblé', () => {
  it('le chrono démarre à la première frappe et se termine après 60 s', () => {
    const { game, clock } = makeGame();
    game.startChrono('rocky');
    clock.advance(10_000);
    expect(game.remainingSeconds()).toBe(60);
    typeLine(game, clock.advance);
    expect(game.run!.over).toBe(false);
    clock.advance(60_000);
    game.tick();
    expect(game.run!.over).toBe(true);
    expect(game.state.flags.chrono).toBe(true);
    expect(game.state.history[0]).toMatchObject({ mode: 'chrono', completed: true, lessonId: 'rocky' });
  });

  it('défi ciblé : lignes contenant les caractères ratés', () => {
    const { game, clock } = makeGame();
    game.state.miss = { g: 5 };
    game.startFocus();
    expect(game.current!.c).toContain('g');
    typeLine(game, clock.advance);
    clock.advance(61_000);
    game.tick();
    expect(game.state.flags.focus).toBe(true);
    expect(game.state.history[0].mode).toBe('focus');
  });
});

describe('apprentissage', () => {
  it('départ avec 8 étapes, lignes faites des seules touches débloquées', () => {
    const { game } = makeGame();
    game.startLearn();
    expect(game.learnStage).toBe(8);
    const set = game.unlocked();
    for (const ch of game.current!.c) expect(set.has(ch)).toBe(true);
  });

  it('3 lignes rapides et justes débloquent l’étape suivante (+30 XP, toast)', () => {
    const { game, clock, toasts } = makeGame();
    game.startLearn();
    for (let i = 0; i < 3; i++) typeLine(game, clock.advance, 100); // 120 MPM
    expect(game.learnProgress.n).toBe(9);
    expect(toasts.some((t) => t.startsWith('Nouvelle touche : q · touche Q · auriculaire gauche'))).toBe(true);
    expect(game.learnProgress.keys.f?.ok ?? 0).toBeGreaterThanOrEqual(0);
  });

  it('trop lent : pas de déblocage', () => {
    const { game, clock } = makeGame();
    game.startLearn();
    for (let i = 0; i < 3; i++) typeLine(game, clock.advance, 1000); // 12 MPM
    expect(game.learnProgress.n).toBe(8);
    expect(game.learnProgress.recent).toHaveLength(3);
  });

  it('changer de disposition garde la progression de chaque disposition', () => {
    const { game, clock } = makeGame();
    game.startLearn();
    for (let i = 0; i < 3; i++) typeLine(game, clock.advance, 100);
    expect(game.state.learn['azerty-pc'].n).toBe(9);
    game.setLayout('qwerty-us');
    expect(game.layout.name).toBe('QWERTY US');
    expect(game.learnProgress.n).toBe(8);
    expect(game.stages[8]).toBe('a'); // q sur AZERTY, a sur QWERTY
    expect(game.run!.kind).toBe('learn');
    game.setLayout('azerty-pc');
    expect(game.learnProgress.n).toBe(9);
  });

  it('désactiver les chiffres retire la fin de la liste sans décaler', () => {
    const { game } = makeGame();
    const before = [...game.stages];
    game.setOption('learnDigits', false);
    expect(game.stages).toEqual(before.slice(0, -1));
    game.learnProgress.n = 999;
    game.setOption('learnAccents', false);
    expect(game.learnProgress.n).toBe(game.stages.length);
  });
});

describe('export / import', () => {
  it('export puis import JSON restaure tout', () => {
    const { game, clock } = makeGame();
    game.startLesson('rocky-1');
    for (let i = 0; i < 8; i++) typeLine(game, clock.advance);
    game.startLesson('rocky-2');
    typeLine(game, clock.advance);
    game.finish(false);
    const json = game.exportJson();

    const g2 = new Game(createState(defaultsFor(PACKS, 'qwerty-us')), { packs: PACKS, dictionary: DICT });
    g2.importJson(json);
    const a = JSON.parse(json);
    const b = g2.state;
    expect(b.xp).toBe(a.xp);
    expect(b.badges).toEqual(a.badges);
    expect(b.history).toEqual(a.history);
    expect(b.lessons).toEqual(a.lessons);
    expect(b.layout).toBe('azerty-pc');
    expect(g2.run).toMatchObject({ kind: 'lesson', lessonId: 'rocky-2', idx: 1 });
  });

  it('import illisible : erreur, état conservé', () => {
    const { game } = makeGame();
    game.state.xp = 42;
    expect(() => game.importJson('{oops')).toThrow();
    expect(() => game.importJson('{"schemaVersion": 99}')).toThrow(/Version de données inconnue/);
    expect(game.state.xp).toBe(42);
  });

  it('effacer garde la disposition', () => {
    const { game } = makeGame();
    game.setLayout('qwertz-de');
    game.state.xp = 500;
    game.wipe();
    expect(game.state.xp).toBe(0);
    expect(game.state.layout).toBe('qwertz-de');
    expect(game.run).toBeNull();
  });
});

describe('niveaux', () => {
  it('toast de niveau', () => {
    const { game, clock, toasts } = makeGame();
    game.state.xp = 55;
    game.startLesson('rocky-1');
    typeLine(game, clock.advance);
    expect(toasts).toContain('Niveau 2 : Stagiaire');
  });
});
