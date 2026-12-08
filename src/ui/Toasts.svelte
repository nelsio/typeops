<script lang="ts">
  import { useUi } from './store';

  const ui = useUi();
  const { toasts } = ui;
</script>

<div class="toast" role="status" aria-live="polite">
  {#each $toasts as t (t.id)}<div>{t.text}</div>{/each}
</div>

<style>
  .toast { position: fixed; right: 16px; bottom: 16px; left: 16px; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; z-index: 9; pointer-events: none; }
  .toast div { background: var(--ink); color: var(--bg); padding: 10px 14px; border-radius: 12px; font-size: 14px; animation: in 0.3s; max-width: 420px; }
  @keyframes in { from { transform: translateY(12px); opacity: 0; } }
</style>
