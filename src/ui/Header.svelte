<script lang="ts">
  import type { Snippet } from 'svelte';
  import { levelProgress, streak, LAYOUTS, LAYOUT_IDS, type LayoutId } from '../engine';
  import { useUi } from './store';

  /** Onglets des vues, placés entre le logo et le joueur (une seule ligne sur grand écran). */
  let { children }: { children?: Snippet } = $props();

  const ui = useUi();
  const { game, saveStatus } = ui;

  const lp = $derived(levelProgress($game.state.xp));
  const days = $derived(streak($game.state.days));
  const saveText = $derived(
    {
      idle: ui.storageLabel,
      pending: ui.storageLabel + '…',
      saving: ui.storageLabel + '…',
      saved: ui.storageLabel + ' ✓',
      error: 'Non sauvegardé',
    }[$saveStatus],
  );
</script>

<header>
  <div class="brand">Type<b>Ops</b></div>
  {@render children?.()}
  <div class="player">
    <div class="lvl">
      <div class="n" aria-label="Niveau {lp.level}">{lp.level}</div>
      <div>
        <div><b>{lp.title}</b></div>
        <div class="xpbar" role="progressbar" aria-label="XP vers le niveau suivant" aria-valuemin={lp.from} aria-valuemax={lp.to} aria-valuenow={Math.floor($game.state.xp)}>
          <i style:width="{100 * lp.ratio}%"></i>
        </div>
        <div class="xpl">{Math.floor($game.state.xp)} XP · prochain niveau à {lp.to}</div>
      </div>
    </div>
    <span class="pill">Série : {days} {days > 1 ? 'jours' : 'jour'}</span>
    <label class="pill sel">
      Clavier
      <select aria-label="Disposition du clavier" value={$game.state.layout} onchange={(e) => ui.engine.setLayout(e.currentTarget.value as LayoutId)}>
        {#each LAYOUT_IDS as id (id)}<option value={id}>{LAYOUTS[id].name}</option>{/each}
      </select>
    </label>
    <span class="pill" class:err={$saveStatus === 'error'} role="status">{saveText}</span>
  </div>
</header>

<style>
  header { display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: center; padding-bottom: 14px; }
  .player { margin-inline-start: auto; }
  @media (max-width: 899.98px) {
    header > :global(.tabs) { order: 3; flex-basis: 100%; }
  }
  @media (min-width: 1100px) and (min-aspect-ratio: 4/3) {
    header { gap: 10px 16px; padding-bottom: 12px; }
    header > :global(.tabs) { margin-inline-start: clamp(0px, calc(25vw - 320px), 360px); }
    .player { gap: 8px 10px; }
    .xpbar { width: clamp(90px, 8vw, 200px); }
  }
  .brand { font-weight: 800; font-size: 22px; letter-spacing: -0.02em; }
  .brand b { color: var(--acc); }
  .player { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: center; font-size: 14px; }
  .lvl { display: flex; align-items: center; gap: 10px; }
  .n { width: 42px; height: 42px; border-radius: 12px; background: var(--acc); color: var(--acc-ink); display: grid; place-items: center; font-weight: 800; font-size: 18px; }
  .xpbar { width: min(200px, 40vw); height: 8px; border-radius: 9px; background: var(--line); overflow: hidden; }
  .xpbar i { display: block; height: 100%; background: var(--acc); transition: width 0.3s; }
  .xpl { font-size: 12px; color: var(--mut); }
  .sel { display: flex; gap: 6px; align-items: center; }
  .sel select { min-height: 30px; border: 0; padding: 0 4px; background: transparent; }
  .err { color: var(--bad); border-color: var(--bad); }
</style>
