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

  // Thème : suit le système, ou forcé depuis les options.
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
  <Header>
    <div class="tabs" role="tablist" aria-label="Vues">
      {#each tabs as [id, label] (id)}
        <button role="tab" aria-selected={$view === id} onclick={() => ui.show(id)}>{label}</button>
      {/each}
    </div>
  </Header>

  <section class="train" class:hide={$view !== 'train'} aria-label="S'entraîner">
    <aside class="side"><SidePanel /></aside>
    <main class="center">
      <Terminal />
      {#if $game.state.options.showKeyboard}<Keyboard />{/if}
    </main>
    <div class="rail">
      <Stats />
      <MissedKeys />
      <Options />
    </div>
    <p class="note">
      La progression est enregistrée dans ce navigateur ({ui.storageLabel.toLowerCase()}). La saisie marche avec n'importe quel
      clavier ; le choix de disposition sert au guide des doigts et à l'ordre d'apprentissage.
    </p>
  </section>

  {#if $view === 'hist'}<div class="view"><History /></div>{/if}
  {#if $view === 'badges'}<div class="view"><Badges /></div>{/if}
</div>
<Toasts />

<style>
  /*
   * Trois mises en page (section 3 du HANDOFF) :
   * - grand écran paysage (≥ 1100 px et ratio ≥ 4/3) : hauteur de la fenêtre, 3 colonnes qui défilent en interne ;
   * - 900 à 1100 px (ou écran haut) : 2 colonnes, la page défile ;
   * - < 900 px : une colonne (terminal, clavier, stats, puis panneau).
   */
  div.tabs { display: flex; gap: 6px; flex-wrap: wrap; }
  div.tabs button[aria-selected='true'] { background: var(--ink); color: var(--bg); border-color: var(--ink); }

  .train {
    display: grid; gap: 16px; align-items: start;
    grid-template-columns: 310px minmax(0, 1fr);
    grid-template-areas: 'side center' 'side rail' 'note note';
  }
  .side { grid-area: side; }
  .center { grid-area: center; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .rail {
    grid-area: rail; container-type: inline-size;
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; align-items: start;
  }
  .rail > :global(.stats) { grid-column: 1 / -1; }
  .note { grid-area: note; font-size: 12.5px; color: var(--mut); margin: 0; }

  @media (max-width: 899.98px) {
    .train { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'center' 'rail' 'side' 'note'; }
  }
  @media (max-width: 700px) {
    .rail { grid-template-columns: minmax(0, 1fr); }
  }

  @media (min-width: 1100px) and (min-aspect-ratio: 4/3) {
    .wrap { max-width: none; height: 100vh; height: 100dvh; display: flex; flex-direction: column; padding-block: 14px; overflow: hidden; }
    .train {
      flex: 1; min-height: 0; align-items: stretch; gap: 16px 20px;
      grid-template-columns: clamp(270px, 17vw, 340px) minmax(0, 1fr) clamp(240px, 15vw, 320px);
      grid-template-rows: minmax(0, 1fr) auto;
      grid-template-areas: 'side center rail' 'side center note';
    }
    .train.hide { display: none; }
    .side, .rail { overflow-y: auto; min-height: 0; scrollbar-width: thin; }
    .center { min-height: 0; }
    .rail { display: flex; flex-direction: column; align-items: stretch; }
    .note { font-size: 11.5px; }
    .view { flex: 1; min-height: 0; overflow-y: auto; }
  }
  @media (min-width: 1100px) and (min-aspect-ratio: 4/3) and (max-height: 760px) {
    .wrap { padding-block: 8px; }
    .train { gap: 10px 14px; }
    .center { gap: 8px; }
    .rail { gap: 8px; }
  }
</style>
