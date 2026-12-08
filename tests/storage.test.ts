import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryAdapter, SaveScheduler, type SaveStatus } from '../src/storage/adapter';
import { mergeStates } from '../src/storage/merge';
import { createState, defaultsFor } from '../src/engine/state';
import type { SessionRecord, State } from '../src/engine/types';
import { PACKS } from './fixtures';

const fresh = () => createState(defaultsFor(PACKS, 'azerty-pc'));

describe('SaveScheduler', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('débounce : une seule écriture pour plusieurs demandes rapprochées', async () => {
    const a = new MemoryAdapter();
    const statuses: SaveStatus[] = [];
    const sch = new SaveScheduler(a, 1500, (s) => statuses.push(s));
    const s = fresh();
    for (let i = 0; i < 5; i++) {
      s.xp = i;
      sch.request(s);
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(a.writes).toBe(0);
    await vi.advanceTimersByTimeAsync(1500);
    expect(a.writes).toBe(1);
    expect((a.data as State).xp).toBe(4);
    expect(statuses.at(-1)).toBe('saved');
  });

  it('une écriture à la fois ; une demande pendant l’écriture en relance une après', async () => {
    let active = 0;
    let maxActive = 0;
    const saved: number[] = [];
    const slow = {
      label: 'lent',
      load: async () => null,
      save: async (st: State) => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 1000));
        saved.push(st.xp);
        active--;
      },
    };
    const sch = new SaveScheduler(slow, 10);
    const s = fresh();
    s.xp = 1;
    sch.request(s);
    await vi.advanceTimersByTimeAsync(20);
    s.xp = 2;
    sch.request(s);
    await vi.advanceTimersByTimeAsync(20);
    void sch.flush();
    await vi.advanceTimersByTimeAsync(3000);
    expect(maxActive).toBe(1);
    expect(saved.at(-1)).toBe(2);
  });

  it('flushSync : copie synchrone de secours seulement si une écriture est en attente', () => {
    const now: number[] = [];
    const a = Object.assign(new MemoryAdapter(), { saveNow: (st: State) => now.push(st.xp) });
    const sch = new SaveScheduler(a, 1500);
    sch.flushSync();
    expect(now).toEqual([]);
    const s = fresh();
    s.xp = 7;
    sch.request(s);
    sch.flushSync();
    expect(now).toEqual([7]);
  });

  it('flush écrit tout de suite', async () => {
    const a = new MemoryAdapter();
    const sch = new SaveScheduler(a, 1500);
    sch.request(fresh());
    await sch.flush();
    expect(a.writes).toBe(1);
  });

  it('erreur d’écriture signalée', async () => {
    const statuses: SaveStatus[] = [];
    const sch = new SaveScheduler(
      { label: 'ko', load: async () => null, save: async () => Promise.reject(new Error('quota')) },
      0,
      (s) => statuses.push(s),
    );
    sch.request(fresh());
    await sch.flush();
    expect(statuses.at(-1)).toBe('error');
  });
});

describe('mergeStates (préparation v2)', () => {
  const h = (id: string, t: number): SessionRecord => ({
    id, t, lessonId: 'x', title: 'x', mode: 'lesson', lines: 1, ok: 1, err: 0, ms: 1000,
    wpm: 12, acc: 100, xp: 1, maxCombo: 1, from: 0, to: 1, completed: false,
  });

  it('le plus récent gagne, l’historique est fusionné par id', () => {
    const a = fresh();
    a.updatedAt = 100;
    a.xp = 10;
    a.history = [h('s2', 20), h('s1', 10)];
    a.badges = { first: 5 };
    const b = fresh();
    b.updatedAt = 200;
    b.xp = 30;
    b.history = [h('s3', 30), h('s1', 10)];
    b.badges = { first: 8, l100: 9 };
    const m = mergeStates(a, b);
    expect(m.xp).toBe(30);
    expect(m.history.map((x) => x.id)).toEqual(['s3', 's2', 's1']);
    expect(m.badges).toEqual({ first: 5, l100: 9 });
  });
});
