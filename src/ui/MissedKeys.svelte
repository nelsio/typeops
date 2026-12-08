<script lang="ts">
  import { useUi } from './store';

  const ui = useUi();
  const { game } = ui;
  const top = $derived($game.topMiss(10));
</script>

<div class="card">
  <h3>Touches à travailler</h3>
  <div class="keys">
    {#each top as [k, n] (k)}
      <span class="key">{k === ' ' ? 'espace' : k}<small>{n}</small></span>
    {:else}
      <span class="small">Rien encore : les caractères ratés apparaîtront ici.</span>
    {/each}
  </div>
  <button disabled={!top.length} onclick={() => { ui.engine.startFocus(); ui.focusTerminal(); }}>Défi ciblé 60 s</button>
</div>
