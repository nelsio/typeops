<script lang="ts">
  import type { MixLength } from '../engine';
  import { useUi } from './store';

  const ui = useUi();
  const { game } = ui;
  const g = ui.engine;
  const M = $derived($game.state.mix ? { ...$game.state.mix } : null);
</script>

<h3>Packs à mélanger</h3>
<div class="chk">
  {#each $game.packs as p (p.id)}
    <label><input type="checkbox" checked={$game.state.mixSelection.includes(p.id)} onchange={(e) => g.toggleMixPack(p.id, e.currentTarget.checked)} /> {p.name}</label>
  {/each}
</div>
<div class="row">
  <button onclick={() => g.setMixSelection($game.packs.map((p) => p.id))}>Tout</button>
  <button onclick={() => g.setMixSelection([])}>Aucun</button>
  <select aria-label="Longueur du mix" value={$game.state.options.mixLength} onchange={(e) => g.setOption('mixLength', +e.currentTarget.value as MixLength)}>
    {#each [10, 20, 40] as n (n)}<option value={n}>{n} lignes</option>{/each}
  </select>
</div>
<button class="pri full" onclick={() => { g.startMix(true); ui.show('train'); }}>Nouveau mix</button>
{#if M && !M.done}
  <button class="full" onclick={() => { g.startMix(false); ui.show('train'); }}>Reprendre le mix ({M.pos + 1}/{M.items.length})</button>
{/if}
<button class="full" onclick={() => { g.startChrono('selection'); ui.show('train'); }}>Chrono 60 s sur la sélection</button>
<p class="small">Le mix tire des commandes complètes au hasard dans les packs cochés. Il est sauvegardé ligne par ligne, comme une leçon.</p>

<style>
  .chk { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 8px; margin-bottom: 10px; }
  .chk label { display: flex; align-items: center; gap: 8px; font-size: 14px; min-height: 32px; }
  .row { display: flex; gap: 6px; flex-wrap: wrap; }
</style>
