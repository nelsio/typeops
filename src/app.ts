/* Amorçage : contenu validé au build, état local migré, moteur, puis UI. */
import '@fontsource/sora/400.css';
import '@fontsource/sora/600.css';
import '@fontsource/sora/800.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import './ui/styles.css';
import { mount } from 'svelte';
import { packs, dictionary } from './content';
import { Game, defaultsFor, guessLayout, migrate, MigrationError } from './engine';
import { LocalAdapter, SaveScheduler } from './storage';
import { createUi, UI_KEY } from './ui/store';
import App from './ui/App.svelte';
import { installAutoscale } from './ui/autoscale';

async function start() {
  const adapter = new LocalAdapter();
  const layout = guessLayout(navigator.language, navigator.platform);
  const defaults = defaultsFor(packs, layout);
  let loadError: string | null = null;
  let raw: unknown = null;
  try {
    raw = await adapter.load();
  } catch {
    loadError = 'Lecture de la sauvegarde impossible : nouvelle progression.';
  }
  let state;
  try {
    state = migrate(raw, defaults);
  } catch (e) {
    // On ne réécrit pas des données qu'on ne comprend pas : on travaille en mémoire.
    loadError = e instanceof MigrationError ? e.message : 'Sauvegarde illisible : nouvelle progression.';
    state = migrate(null, defaults);
  }

  const game = new Game(state, { packs, dictionary });
  const ui = createUi(game, adapter.label);
  const scheduler = new SaveScheduler(adapter, 400, (s) => ui.saveStatus.set(s));
  const readOnly = loadError !== null && raw !== null;
  game.on((e) => {
    if (e.type === 'save' && !readOnly) scheduler.request(game.state);
  });
  // Écrit ce qui est en attente quand l'onglet passe en arrière-plan ou se ferme.
  // L'écriture IndexedDB est asynchrone : on double d'une copie synchrone dans localStorage.
  const flush = () => {
    if (!readOnly) scheduler.flushSync();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush();
  });
  window.addEventListener('pagehide', flush);

  installAutoscale();
  mount(App, { target: document.getElementById('app')!, context: new Map([[UI_KEY, ui]]) });
  game.boot();
  ui.focusTerminal();
  if (loadError) ui.toast(loadError);
  if (readOnly) ui.saveStatus.set('error');
}

void start();
