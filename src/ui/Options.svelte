<script lang="ts">
  import type { Theme } from '../engine';
  import { useUi } from './store';

  const ui = useUi();
  const { game } = ui;
  const g = ui.engine;
</script>

<div class="card">
  <h3>Options</h3>
  <label class="opt"><input type="checkbox" checked={$game.state.options.showKeyboard} onchange={(e) => g.setOption('showKeyboard', e.currentTarget.checked)} /> Afficher le clavier et le doigt à utiliser</label>
  <label class="opt"><input type="checkbox" checked={$game.state.options.blockOnError} onchange={(e) => g.setOption('blockOnError', e.currentTarget.checked)} /> Bloquer sur erreur</label>
  <label class="opt"><input type="checkbox" checked={$game.state.options.sound} onchange={(e) => g.setOption('sound', e.currentTarget.checked)} /> Son sur erreur</label>
  <label class="opt theme">
    Thème
    <select aria-label="Thème" value={$game.state.options.theme} onchange={(e) => g.setOption('theme', e.currentTarget.value as Theme)}>
      <option value="auto">Auto</option>
      <option value="light">Clair</option>
      <option value="dark">Sombre</option>
    </select>
  </label>
  <div class="small">Entrée exécute la ligne, Échap termine la session. XP multiplié par le combo : x1,5 à 25, x2 à 50, jusqu'à x3.</div>
</div>

<style>
  .theme select { min-height: 32px; padding: 2px 8px; }
</style>
