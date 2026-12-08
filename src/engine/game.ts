/*
 * Contrôleur de jeu sans DOM : sessions, reprise, mix, chrono, apprentissage.
 * L'UI appelle ses méthodes et s'abonne à ses événements ; la persistance
 * est déclenchée par l'événement `save` (voir storage/).
 */

import type { LayoutId, Options, Pack, PackLesson, RunItem, SessionMode, SidePanel, State } from './types';
import { activeDelta, dayKey, wpm, accuracy } from './metrics';
import { levelFor, titleFor, XP_PER_LESSON, XP_PER_LINE, XP_PER_UNLOCK, comboMultiplier } from './xp';
import { applyInput, scoreStroke } from './typing';
import {
  buildKeyMap,
  getLayout,
  keyboardGuide,
  keyHint,
  MOD_ALT,
  type KeyboardGuide,
  type KeyMap,
  type Layout,
} from './layouts';
import {
  buildStages,
  commandTokens,
  generateLine,
  lineStats,
  newLearnProgress,
  recordLearnLine,
  typableWords,
  unlockedSet,
  type Rng,
} from './learn';
import { createState, defaultsFor, hashItems, migrate, reconcileLessons, type StateDefaults } from './state';
import { finalizePending, isTimed, newSession, record, toRecord, type LiveSession } from './session';
import { evaluateBadges, type BadgeContext } from './badges';

export const CHRONO_MS = 60_000;
export const FOCUS_TOP = 5;

export interface Summary {
  wpm: number;
  acc: number;
  xp: number;
  lines: number;
  completed: boolean;
}

export interface Run {
  kind: SessionMode;
  /** Leçon en cours (mode lesson). */
  lessonId?: string;
  /** Packs tirés (modes chrono). */
  packIds?: string[];
  /** Onglet de la fenêtre terminal. */
  tab: string;
  title: string;
  items: RunItem[];
  idx: number;
  typed: string;
  /** Lignes validées (affichées en sortie grisée). */
  out: RunItem[];
  session: LiveSession;
  /** Compteurs au début de la ligne courante (MPM/précision par ligne). */
  lineStart: { ok: number; err: number; ms: number };
  /** Fin du chrono (epoch ms), 0 tant qu'aucune frappe. */
  end: number;
  pool?: RunItem[];
  over: boolean;
  summary: Summary | null;
}

export type GameEvent =
  | { type: 'change' }
  | { type: 'save' }
  | { type: 'toast'; text: string }
  | { type: 'shake' }
  | { type: 'combo' }
  | { type: 'error' };

export interface GameDeps {
  packs: Pack[];
  dictionary: string[];
  now?: () => number;
  rng?: Rng;
}

export type ChronoScope = 'global' | 'selection' | string;

interface LessonRef {
  pack: Pack;
  lesson: PackLesson;
}

export class Game {
  state: State;
  run: Run | null = null;
  readonly packs: Pack[];
  readonly dictionary: string[];
  layout!: Layout;
  keyMap!: KeyMap;
  stages: string[] = [];

  private readonly lessons = new Map<string, LessonRef>();
  private readonly lessonOrder: string[] = [];
  private readonly tokens: string[];
  private readonly now: () => number;
  private readonly rng: Rng;
  private readonly listeners = new Set<(e: GameEvent) => void>();

  constructor(state: State, deps: GameDeps) {
    this.state = state;
    this.packs = deps.packs;
    this.dictionary = deps.dictionary;
    this.now = deps.now ?? Date.now;
    this.rng = deps.rng ?? Math.random;
    for (const pack of this.packs)
      for (const lesson of pack.lessons) {
        this.lessons.set(lesson.id, { pack, lesson });
        this.lessonOrder.push(lesson.id);
      }
    this.tokens = commandTokens(this.packs.flatMap((p) => p.lessons.flatMap((l) => l.items.map((i) => i.c))));
    this.refreshLayout();
  }

  /* ---------- événements ---------- */

  on(fn: (e: GameEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(e: GameEvent) {
    for (const fn of this.listeners) fn(e);
  }

  private changed() {
    this.emit({ type: 'change' });
  }

  private persist() {
    this.state.updatedAt = this.now();
    this.emit({ type: 'save' });
  }

  private toast(text: string) {
    this.emit({ type: 'toast', text });
  }

  defaults(layout: LayoutId = this.state.layout): StateDefaults {
    return defaultsFor(this.packs, layout);
  }

  /* ---------- démarrage ---------- */

  /** Finalise une session interrompue, recale les leçons modifiées et rouvre le dernier exercice. */
  boot() {
    if (finalizePending(this.state)) this.checkBadges();
    reconcileLessons(this.state, this.packs);
    this.persist();
    this.resume();
  }

  resume() {
    const cur = this.state.ui.current;
    if (cur === 'mix' && this.state.mix && !this.state.mix.done) this.startMix(false);
    else if (this.lessons.has(cur)) this.startLesson(cur, false);
    else this.startLearn();
  }

  /* ---------- disposition et apprentissage ---------- */

  get learnProgress() {
    return (this.state.learn[this.state.layout] ??= newLearnProgress());
  }

  refreshLayout() {
    this.layout = getLayout(this.state.layout);
    this.keyMap = buildKeyMap(this.layout);
    this.stages = buildStages(this.layout, this.keyMap, {
      accents: this.state.options.learnAccents,
      digits: this.state.options.learnDigits,
    });
    const L = this.learnProgress;
    L.n = Math.min(L.n, this.stages.length);
  }

  get learnStage(): number {
    return Math.min(this.learnProgress.n, this.stages.length);
  }

  unlocked(): Set<string> {
    return unlockedSet(this.stages, this.learnProgress.n);
  }

  typableWordCount(): number {
    return typableWords(this.dictionary, this.unlocked()).length;
  }

  private newLearnLine(): RunItem {
    return generateLine({
      stages: this.stages,
      n: this.learnProgress.n,
      dictionary: this.dictionary,
      tokens: this.tokens,
      length: this.state.options.learnLineLength,
      rng: this.rng,
    });
  }

  /* ---------- contenu ---------- */

  lesson(id: string): LessonRef | undefined {
    return this.lessons.get(id);
  }

  pack(id: string): Pack | undefined {
    return this.packs.find((p) => p.id === id);
  }

  nextLesson(id: string): string | null {
    const i = this.lessonOrder.indexOf(id);
    return i >= 0 ? (this.lessonOrder[i + 1] ?? null) : null;
  }

  private itemsOf(packIds: readonly string[]): RunItem[] {
    return this.packs
      .filter((p) => packIds.includes(p.id))
      .flatMap((p) => p.lessons.flatMap((l) => l.items.map((i) => ({ ...i, p: p.prompt }))));
  }

  private pick<T>(a: readonly T[]): T {
    return a[Math.floor(this.rng() * a.length)];
  }

  /* ---------- démarrage des exercices ---------- */

  private go(r: Omit<Run, 'typed' | 'out' | 'lineStart' | 'end' | 'over' | 'summary'>) {
    this.run = { ...r, typed: '', out: [], lineStart: { ok: 0, err: 0, ms: 0 }, end: 0, over: false, summary: null };
    this.changed();
  }

  startLesson(id: string, restart = false) {
    const ref = this.lessons.get(id);
    if (!ref) return;
    this.finish(false);
    const { pack, lesson } = ref;
    const p = (this.state.lessons[id] ??= { pos: 0, done: false, bestWpm: 0, contentHash: hashItems(lesson.items) });
    if (restart || p.pos >= lesson.items.length) p.pos = 0;
    this.state.ui.current = id;
    if (this.state.ui.pack !== 'global') this.state.ui.pack = pack.id;
    this.persist();
    this.go({
      kind: 'lesson',
      lessonId: id,
      tab: pack.id,
      title: lesson.title,
      items: lesson.items.map((i) => ({ ...i, p: pack.prompt })),
      idx: p.pos,
      session: newSession(id, 'lesson', `${pack.name} · ${lesson.title}`, this.now(), p.pos),
    });
  }

  startMix(fresh: boolean) {
    const s = this.state;
    if (fresh || !s.mix || s.mix.done || s.mix.pos >= s.mix.items.length) {
      const pool = this.itemsOf(s.mixSelection);
      if (!pool.length) {
        this.toast('Choisis au moins un pack');
        return;
      }
      this.finish(false);
      const sh = [...pool];
      for (let i = sh.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [sh[i], sh[j]] = [sh[j], sh[i]];
      }
      const items: RunItem[] = [];
      while (items.length < s.options.mixLength) items.push(sh[items.length % sh.length]);
      s.mix = { packs: this.packs.map((p) => p.id).filter((id) => s.mixSelection.includes(id)), items, pos: 0, done: false };
    } else this.finish(false);
    const M = s.mix!;
    const title = 'Mix · ' + M.packs.map((id) => this.pack(id)?.name ?? id).join(' + ');
    s.ui.current = 'mix';
    this.persist();
    this.go({ kind: 'mix', tab: 'mix', title, items: M.items, idx: M.pos, session: newSession('mix', 'mix', title, this.now(), M.pos) });
  }

  startChrono(scope: ChronoScope) {
    const ids =
      scope === 'global' ? this.packs.map((p) => p.id) : scope === 'selection' ? [...this.state.mixSelection] : [scope];
    const pool = this.itemsOf(ids);
    if (!pool.length) {
      this.toast('Choisis au moins un pack');
      return;
    }
    this.finish(false);
    const title =
      scope === 'global' ? 'Chrono · global' : scope === 'selection' ? 'Chrono · mix' : 'Chrono · ' + (this.pack(scope)?.name ?? scope);
    this.go({
      kind: 'chrono',
      packIds: ids,
      tab: 'chrono',
      title,
      pool,
      items: [this.pick(pool)],
      idx: 0,
      session: newSession(ids.join('+'), 'chrono', title, this.now()),
    });
  }

  /** Défi ciblé : lignes contenant les caractères les plus ratés. */
  startFocus() {
    const top = this.topMiss(FOCUS_TOP).map(([c]) => c);
    let pool = this.itemsOf(this.packs.map((p) => p.id)).filter((i) => top.some((ch) => i.c.includes(ch)));
    if (pool.length < 3) pool = this.itemsOf(this.packs.slice(0, 1).map((p) => p.id));
    if (!pool.length) return;
    this.finish(false);
    const title = 'Défi ciblé';
    this.go({ kind: 'focus', tab: 'chrono', title, pool, items: [this.pick(pool)], idx: 0, session: newSession('focus', 'focus', title, this.now()) });
  }

  startLearn() {
    this.finish(false);
    this.state.ui.current = 'learn';
    this.persist();
    const title = 'Apprentissage · ' + this.layout.name;
    this.go({ kind: 'learn', tab: 'learn', title, items: [this.newLearnLine()], idx: 0, session: newSession('learn', 'learn', title, this.now()) });
  }

  /** « Refaire » / « Rejouer » depuis l'écran récapitulatif. */
  again() {
    const r = this.run;
    if (!r) return;
    if (r.kind === 'lesson' && r.lessonId) this.startLesson(r.lessonId, true);
    else if (r.kind === 'mix') this.startMix(true);
    else if (r.kind === 'learn') this.startLearn();
    else if (r.kind === 'focus') this.startFocus();
    else if (r.packIds) {
      this.finish(false);
      const pool = r.pool ?? this.itemsOf(r.packIds);
      this.go({ ...r, items: [this.pick(pool)], idx: 0, session: newSession(r.session.lessonId, 'chrono', r.title, this.now()) });
    }
  }

  /* ---------- frappe ---------- */

  get current(): RunItem | null {
    const r = this.run;
    return r && !r.over ? (r.items[r.idx] ?? null) : null;
  }

  /** Nouvelle valeur du champ caché ; renvoie la saisie retenue (à remettre dans le champ). */
  input(value: string): string {
    const r = this.run;
    const it = this.current;
    if (!r || !it) return '';
    const now = this.now();
    if (isTimed(r.kind) && r.end && now >= r.end) {
      this.finish(true);
      return '';
    }
    const res = applyInput(r.typed, value, it.c, this.state.options.blockOnError);
    const s = r.session;
    const st = this.state;
    const keys = r.kind === 'learn' ? this.learnProgress.keys : null;
    for (const k of res.strokes) {
      s.ms += activeDelta(s.last, now);
      s.last = now;
      if (isTimed(r.kind) && !r.end) r.end = now + CHRONO_MS;
      const exp = k.expected;
      const sc = scoreStroke(s, k);
      if (k.correct) {
        st.totals.ok++;
        if (s.combo > st.best.combo) st.best.combo = s.combo;
        this.addXp(sc.xp);
        if (exp !== undefined && (this.keyMap[exp]?.mod ?? 0) & MOD_ALT) st.cnt.alt++;
        if (exp === '|') st.cnt.pipe++;
        if (keys && exp !== undefined) (keys[exp] ??= { ok: 0, err: 0 }).ok++;
        if (sc.milestone) this.emit({ type: 'combo' });
      } else {
        st.totals.err++;
        this.emit({ type: 'error' });
        if (exp !== undefined && k.clean) {
          st.miss[exp] = (st.miss[exp] ?? 0) + 1;
          if (keys) (keys[exp] ??= { ok: 0, err: 0 }).err++;
        }
      }
    }
    r.typed = res.typed;
    this.changed();
    return r.typed;
  }

  /** Entrée : valide la ligne si la saisie est identique à la cible. */
  submit(): boolean {
    const r = this.run;
    const it = this.current;
    if (!r || !it) return false;
    if (r.typed !== it.c) {
      this.emit({ type: 'shake' });
      return false;
    }
    const s = r.session;
    const st = this.state;
    s.lines++;
    st.totals.lines++;
    s.xp += XP_PER_LINE;
    this.addXp(XP_PER_LINE);
    r.out.push(it);
    r.typed = '';
    const day = dayKey(new Date(this.now()));
    if (!st.days.includes(day)) st.days.push(day);

    if (r.kind === 'lesson' || r.kind === 'mix') {
      r.idx++;
      s.to = r.idx;
      const prog = r.kind === 'lesson' ? st.lessons[r.lessonId!] : st.mix!;
      prog.pos = r.idx;
      if (r.idx >= r.items.length) {
        prog.done = true;
        s.xp += XP_PER_LESSON;
        this.addXp(XP_PER_LESSON);
        if (r.kind === 'lesson') {
          const lp = st.lessons[r.lessonId!];
          if (s.err === 0) {
            st.flags.perfect = true;
            st.cnt.perfect++;
          }
          lp.bestWpm = Math.max(lp.bestWpm || 0, wpm(s.ok, s.ms));
        }
        this.finish(true);
        return true;
      }
    } else if (r.kind === 'learn') {
      const l0 = r.lineStart;
      const line = lineStats(s.ok - l0.ok, s.err - l0.err, s.ms - l0.ms);
      const o = st.options;
      const unlocked = recordLearnLine(
        this.learnProgress,
        line,
        { lines: o.learnLines, minAcc: o.learnMinAcc, targetWpm: o.learnTargetWpm },
        this.stages,
      );
      if (unlocked) {
        s.xp += XP_PER_UNLOCK;
        this.addXp(XP_PER_UNLOCK);
        this.toast(
          [...unlocked].length > 1
            ? 'Nouveau groupe débloqué : ' + [...unlocked].slice(0, 6).join('') + '…'
            : 'Nouvelle touche : ' + unlocked + ' · ' + keyHint(this.layout, this.keyMap, unlocked),
        );
      }
      r.items.push(this.newLearnLine());
      r.idx++;
    } else {
      r.items.push(this.pick(r.pool!));
      r.idx++;
    }
    r.lineStart = { ok: s.ok, err: s.err, ms: s.ms };
    st.pending = toRecord(s);
    this.checkBadges();
    this.persist();
    this.changed();
    return true;
  }

  /** Fin de session (Échap, fin de leçon, fin de chrono, changement d'exercice). */
  finish(completed: boolean) {
    const r = this.run;
    if (!r || r.over) return;
    const s = r.session;
    s.completed = completed;
    if (r.kind === 'lesson' || r.kind === 'mix') s.to = r.idx;
    const rec = toRecord(s);
    record(this.state, rec);
    this.state.pending = null;
    this.checkBadges();
    this.persist();
    r.over = true;
    r.summary = { wpm: rec.wpm, acc: rec.acc, xp: s.xp, lines: s.lines, completed };
    this.changed();
  }

  /** À appeler régulièrement (≈ 250 ms) : termine le chrono à échéance. */
  tick() {
    const r = this.run;
    if (!r || r.over || !isTimed(r.kind) || !r.end) return;
    if (this.now() >= r.end) this.finish(true);
    else this.changed();
  }

  remainingSeconds(): number {
    const r = this.run;
    if (!r || !r.end) return CHRONO_MS / 1000;
    return Math.max(0, Math.ceil((r.end - this.now()) / 1000));
  }

  /* ---------- lecture pour l'UI ---------- */

  liveStats() {
    const s = this.run?.session;
    if (!s) return { wpm: 0, acc: 100, combo: 0, multiplier: 1, xp: 0 };
    return { wpm: wpm(s.ok, s.ms), acc: accuracy(s.ok, s.err), combo: s.combo, multiplier: comboMultiplier(s.combo), xp: s.xp };
  }

  guide(): KeyboardGuide | null {
    const it = this.current;
    if (!it || !this.run) return null;
    return keyboardGuide(this.layout, this.keyMap, it.c, this.run.typed);
  }

  topMiss(n: number): [string, number][] {
    return Object.entries(this.state.miss)
      .sort((a, b) => b[1] - a[1])
      .slice(0, n);
  }

  /* ---------- XP, badges ---------- */

  private addXp(n: number) {
    const before = levelFor(this.state.xp);
    this.state.xp += n;
    const after = levelFor(this.state.xp);
    if (after > before) this.toast(`Niveau ${after} : ${titleFor(after)}`);
  }

  badgeContext(): BadgeContext {
    return { state: this.state, packs: this.packs, learn: this.learnProgress, stages: this.stages, now: new Date(this.now()) };
  }

  private checkBadges() {
    for (const b of evaluateBadges(this.badgeContext())) this.toast('Badge débloqué : ' + b.name);
  }

  /* ---------- réglages ---------- */

  setLayout(id: LayoutId) {
    this.state.layout = id;
    this.refreshLayout();
    this.persist();
    if (this.run?.kind === 'learn' && !this.run.over) this.startLearn();
    else this.changed();
  }

  setOption<K extends keyof Options>(key: K, value: Options[K]) {
    this.state.options[key] = value;
    const r = this.run;
    const learning = r?.kind === 'learn' && !r.over;
    if (key === 'learnAccents' || key === 'learnDigits') {
      this.refreshLayout();
      if (learning) {
        r.items[r.idx] = this.newLearnLine();
        r.typed = '';
      }
    } else if (key === 'learnLineLength' && learning && !r.typed) {
      r.items[r.idx] = this.newLearnLine();
    }
    this.persist();
    this.changed();
  }

  setSide(side: SidePanel) {
    this.state.ui.side = side;
    this.persist();
    this.changed();
  }

  setPack(id: string) {
    this.state.ui.pack = id;
    this.persist();
    this.changed();
  }

  setMixSelection(ids: string[]) {
    this.state.mixSelection = this.packs.map((p) => p.id).filter((id) => ids.includes(id));
    this.persist();
    this.changed();
  }

  toggleMixPack(id: string, on: boolean) {
    const cur = this.state.mixSelection.filter((x) => x !== id);
    this.setMixSelection(on ? [...cur, id] : cur);
  }

  resetLearn() {
    this.state.learn[this.state.layout] = newLearnProgress();
    this.persist();
    this.startLearn();
  }

  /** Efface tout (XP, historique, progression) en gardant la disposition. */
  wipe() {
    this.run = null;
    this.state = createState(this.defaults());
    this.refreshLayout();
    this.persist();
    this.changed();
  }

  exportJson(): string {
    return JSON.stringify(this.state, null, 1);
  }

  /** Remplace l'état par un export JSON (TypeOps ou prototype). Lève une erreur si illisible. */
  importJson(text: string) {
    const raw: unknown = JSON.parse(text);
    this.replaceState(migrate(raw, this.defaults()));
  }

  replaceState(next: State) {
    this.run = null;
    this.state = next;
    this.refreshLayout();
    this.boot();
  }

  static createState(packs: Pack[], layout: LayoutId): State {
    return createState(defaultsFor(packs, layout));
  }
}
