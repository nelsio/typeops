<script lang="ts">
  import { useUi } from './store';

  const ui = useUi();
  const { game, combo } = ui;

  const s = $derived($game.liveStats());
  const timed = $derived(($game.run?.kind === 'chrono' || $game.run?.kind === 'focus') && !$game.run.over);
  const remaining = $derived(timed ? $game.remainingSeconds() : 0);

  let comboEl: HTMLDivElement | undefined = $state();
  $effect(() => {
    if (!$combo || !comboEl) return;
    comboEl.classList.remove('pop');
    void comboEl.offsetWidth;
    comboEl.classList.add('pop');
  });
</script>

<div class="stats">
  <div class="stat"><div class="k2">Vitesse</div><div class="v">{s.wpm} <small>MPM</small></div></div>
  <div class="stat"><div class="k2">Précision</div><div class="v">{s.acc} %</div></div>
  <div class="stat combo"><div class="k2">Combo</div><div class="v" bind:this={comboEl}>{s.combo}{s.multiplier > 1 ? ` · x${String(s.multiplier).replace('.', ',')}` : ''}</div></div>
  {#if timed}
    <div class="stat"><div class="k2">Temps restant</div><div class="v">{remaining} s</div></div>
  {:else}
    <div class="stat"><div class="k2">XP session</div><div class="v">{Math.round(s.xp)}</div></div>
  {/if}
</div>

<style>
  .stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
  /* Rail de droite ou mobile : tuiles 2×2. */
  @container (max-width: 520px) { .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @media (max-width: 600px) { .stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .combo .v { color: var(--hot); }
  :global(.pop) { animation: pop 0.35s; }
  @keyframes pop { 50% { transform: scale(1.18); } }
</style>
