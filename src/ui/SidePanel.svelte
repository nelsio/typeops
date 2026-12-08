<script lang="ts">
  import type { SidePanel } from '../engine';
  import { useUi } from './store';
  import LearnPanel from './LearnPanel.svelte';
  import PackList from './PackList.svelte';
  import MixPanel from './MixPanel.svelte';

  const ui = useUi();
  const { game } = ui;
  const sides: [SidePanel, string][] = [
    ['learn', 'Apprendre'],
    ['packs', 'Packs'],
    ['mix', 'Mix'],
  ];
</script>

<div class="card">
  <div class="seg" role="group" aria-label="Mode">
    {#each sides as [id, label] (id)}
      <button aria-pressed={$game.state.ui.side === id} onclick={() => ui.engine.setSide(id)}>{label}</button>
    {/each}
  </div>
  {#if $game.state.ui.side === 'learn'}
    <LearnPanel />
  {:else if $game.state.ui.side === 'packs'}
    <PackList />
  {:else}
    <MixPanel />
  {/if}
</div>

<style>
  .seg { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; margin-bottom: 12px; }
  .seg button { padding: 4px 6px; font-size: 13.5px; }
  .seg button[aria-pressed='true'] { background: var(--ink); color: var(--bg); border-color: var(--ink); }
</style>
