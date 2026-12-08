<script lang="ts">
  import type { PackLesson } from '../engine';
  import { useUi } from './store';

  const ui = useUi();
  const { game } = ui;
  const g = ui.engine;

  const sel = $derived($game.state.ui.pack);
  const isGlobal = $derived(sel === 'global');
  const pack = $derived($game.pack(sel) ?? $game.packs[0]);
  const all = $derived($game.packs.flatMap((p) => p.lessons));
  const doneCount = $derived(all.filter((l) => $game.state.lessons[l.id]?.done).length);
  const curLesson = $derived($game.run?.kind === 'lesson' ? $game.run.lessonId : undefined);
  const runOver = $derived(!!$game.run?.over);
  const curPos = $derived(curLesson ? ($game.state.lessons[curLesson]?.pos ?? 0) : 0);

  function status(l: PackLesson) {
    const p = $game.state.lessons[l.id];
    const n = l.items.length;
    if (p?.done) return { text: 'Terminée' + (p.bestWpm ? ` · record ${p.bestWpm} MPM` : ''), pct: 100 };
    if (p && p.pos > 0) return { text: `Reprendre ligne ${p.pos + 1}/${n}`, pct: (100 * p.pos) / n };
    return { text: `${n} lignes`, pct: 0 };
  }

  function open(id: string) {
    g.startLesson(id, false);
    ui.show('train');
  }
</script>

{#snippet lesson(l: PackLesson)}
  {@const st = status(l)}
  <button class="les" class:on={curLesson === l.id && !runOver} onclick={() => open(l.id)}>
    <span class="t">{l.title}<span>{$game.state.lessons[l.id]?.done ? '✓' : ''}</span></span>
    <span class="m">{st.text}</span>
    <span class="bar"><i style:width="{st.pct}%"></i></span>
  </button>
{/snippet}

<div class="packs" role="group" aria-label="Packs">
  <button aria-pressed={isGlobal} onclick={() => g.setPack('global')}>Global</button>
  {#each $game.packs as p (p.id)}
    <button aria-pressed={!isGlobal && p.id === pack?.id} onclick={() => g.setPack(p.id)}>{p.name}</button>
  {/each}
</div>

{#if isGlobal}
  <h3>Pack global · {doneCount}/{all.length} leçons terminées</h3>
  {#each $game.packs as p (p.id)}
    <div class="grp">{p.name}</div>
    {#each p.lessons as l (l.id)}{@render lesson(l)}{/each}
  {/each}
{:else if pack}
  <h3>Leçons · {pack.name}</h3>
  {#each pack.lessons as l (l.id)}{@render lesson(l)}{/each}
{/if}

{#if curLesson && curPos > 0}
  <button class="full" onclick={() => g.startLesson(curLesson, true)}>Recommencer « {$game.lesson(curLesson)?.lesson.title} » au début</button>
{/if}
<button class="full" onclick={() => { g.startChrono(isGlobal ? 'global' : pack!.id); ui.show('train'); }}>
  Défi chrono 60 s {isGlobal ? 'sur tout' : 'sur ce pack'}
</button>

<style>
  .packs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  .packs button { min-height: 34px; padding: 4px 10px; font-size: 13px; }
  .packs button[aria-pressed='true'] { background: var(--acc-soft); border-color: var(--acc); color: var(--ink); font-weight: 600; }
  .les { display: block; width: 100%; text-align: left; padding: 10px 12px; margin-bottom: 8px; border-radius: 12px; border: 1px solid var(--line); background: transparent; color: var(--ink); }
  .les.on { border-color: var(--acc); background: var(--acc-soft); }
  .les .t { font-weight: 600; font-size: 14px; display: flex; justify-content: space-between; gap: 8px; }
  .les .m { font-size: 12.5px; color: var(--mut); }
  .les .bar { display: block; }
  .grp { font-size: 12px; color: var(--mut); margin: 12px 0 6px; font-weight: 600; }
</style>
