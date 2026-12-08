<script lang="ts">
  import { onMount } from 'svelte';
  import { useUi } from './store';
  import Header from './Header.svelte';
  import SidePanel from './SidePanel.svelte';
  import Terminal from './Terminal.svelte';
  import Keyboard from './Keyboard.svelte';
  import Stats from './Stats.svelte';
  import MissedKeys from './MissedKeys.svelte';
  import Options from './Options.svelte';
  import History from './History.svelte';
  import Badges from './Badges.svelte';
  import Toasts from './Toasts.svelte';

  const ui = useUi();
  const { game, view } = ui;

  // Thème : suit le système, ou forcé depuis l'en-tête.
  $effect(() => {
    const t = $game.state.options.theme;
    if (t === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
  });

  onMount(() => {
    // Termine le chrono à l'échéance et rafraîchit le temps restant.
    const timer = setInterval(() => ui.engine.tick(), 250);
    // Une touche tapée hors du champ (sur la page) donne le focus au terminal.
    const onKey = (e: KeyboardEvent) => {
      if (document.activeElement === document.body && $view === 'train' && e.key.length === 1 && !e.ctrlKey && !e.metaKey)
        ui.focusTerminal();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearInterval(timer);
      document.removeEventListener('keydown', onKey);
    };
  });

  const tabs = [
    ['train', "S'entraîner"],
    ['hist', 'Historique'],
    ['badges', 'Badges'],
  ] as const;
</script>

<div class="wrap">
  <Header />
  <div class="tabs" role="tablist" aria-label="Vues">
    {#each tabs as [id, label] (id)}
      <button role="tab" aria-selected={$view === id} onclick={() => ui.show(id)}>{label}</button>
    {/each}
  </div>

  <section class:hide={$view !== 'train'} aria-label="S'entraîner">
    <div class="grid">
      <aside class="side"><SidePanel /></aside>
      <main>
        <Terminal />
        {#if $game.state.options.showKeyboard}<Keyboard />{/if}
        <Stats />
        <div class="row2">
          <MissedKeys />
          <Options />
        </div>
      </main>
    </div>
  </section>

  {#if $view === 'hist'}<History />{/if}
  {#if $view === 'badges'}<Badges />{/if}

  <p class="note">
    La progression est enregistrée dans ce navigateur ({ui.storageLabel.toLowerCase()}). La saisie marche avec n'importe quel
    clavier ; le choix de disposition sert au guide des doigts et à l'ordre d'apprentissage.
  </p>
</div>
<Toasts />

<style>
  div.tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 14px; }
  div.tabs button[aria-selected='true'] { background: var(--ink); color: var(--bg); border-color: var(--ink); }
  .grid { display: grid; grid-template-columns: 310px minmax(0, 1fr); gap: 16px; }
  @media (max-width: 900px) {
    .grid { grid-template-columns: minmax(0, 1fr); }
    .side { order: 2; }
  }
  .row2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; margin-top: 12px; }
  @media (max-width: 700px) { .row2 { grid-template-columns: minmax(0, 1fr); } }
  .note { font-size: 12.5px; color: var(--mut); margin-top: 16px; }
</style>
