<script lang="ts">
  import type { SessionRecord } from '../engine';
  import { modeLabel, useUi } from './store';

  const ui = useUi();
  const { game } = ui;
  const g = ui.engine;

  let askWipe = $state(false);
  let fileInput: HTMLInputElement | undefined = $state();
  let figW = $state(0);
  const figH = 160;

  const H = $derived([...$game.state.history]);
  const t = $derived({ ...$game.state.totals });
  const kpis = $derived([
    ['Sessions', String(t.sessions)],
    ['Temps de frappe', Math.round(t.ms / 60000) + ' min'],
    ['Meilleure vitesse', $game.state.best.wpm + ' MPM'],
    ['Lignes validées', String(t.lines)],
  ]);

  const spark = $derived.by(() => {
    const d = H.slice(0, 30).reverse().map((h) => h.wpm);
    if (d.length < 2 || !figW) return null;
    const mx = Math.max(...d, 10);
    const x = (i: number) => 16 + (i * (figW - 32)) / (d.length - 1);
    const y = (v: number) => figH - 22 - (v / mx) * (figH - 40);
    return { pts: d.map((v, i) => ({ x: x(i), y: y(v), v })), last: d.at(-1)! };
  });

  const fmt = (ts: number) => new Date(ts).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

  /** Index de la première session « mix » (seule à proposer la reprise du mix courant). */
  const firstMix = $derived(H.findIndex((h) => h.mode === 'mix'));

  function action(h: SessionRecord, i: number): { label: string; run: () => void } | null {
    const st = $game.state;
    if (h.mode === 'lesson') {
      const p = st.lessons[h.lessonId];
      if (p && !p.done && p.pos > 0 && $game.lesson(h.lessonId)) return { label: 'Reprendre', run: () => g.startLesson(h.lessonId, false) };
    } else if (h.mode === 'mix' && i === firstMix && st.mix && !st.mix.done) return { label: 'Reprendre', run: () => g.startMix(false) };
    else if (h.mode === 'learn') return { label: 'Continuer', run: () => g.startLearn() };
    return null;
  }

  function exportFile() {
    const blob = new Blob([g.exportJson()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `typeops-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function copy() {
    navigator.clipboard.writeText(g.exportJson()).then(
      () => ui.toast('Données copiées'),
      () => ui.toast('Copie refusée par le navigateur'),
    );
  }

  async function importFile(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f) return;
    try {
      g.importJson(await f.text());
      ui.toast('Données importées');
    } catch (err) {
      ui.toast('Import impossible : ' + (err instanceof Error ? err.message : 'fichier illisible'));
    }
    if (fileInput) fileInput.value = '';
  }
</script>

<section aria-label="Historique">
  <div class="kpis">
    {#each kpis as [k, v] (k)}<div class="stat"><div class="k2">{k}</div><div class="v">{v}</div></div>{/each}
  </div>

  <div class="card mb">
    <h3>Vitesse des 30 dernières sessions (MPM)</h3>
    <div class="fig" bind:clientWidth={figW}>
      <svg width={figW} height={figH} role="img" aria-label="Courbe de vitesse">
        {#if spark}
          <polyline fill="none" stroke="var(--acc)" stroke-width="2.5" points={spark.pts.map((p) => `${p.x},${p.y}`).join(' ')} />
          {#each spark.pts as p, i (i)}<circle cx={p.x} cy={p.y} r="3" fill="var(--acc)"><title>{p.v} MPM</title></circle>{/each}
          <text x={spark.pts.at(-1)!.x} y={spark.pts.at(-1)!.y - 10} text-anchor="end" font-size="12" fill="currentColor">{spark.last} MPM</text>
        {:else}
          <text x="8" y="24" fill="currentColor" opacity=".6" font-size="13">Au moins deux sessions pour tracer la courbe.</text>
        {/if}
      </svg>
    </div>
  </div>

  <div class="card">
    <div class="head">
      <h3>Sessions</h3>
      <span class="btns">
        <button onclick={exportFile}>Exporter (JSON)</button>
        <button onclick={copy}>Copier</button>
        <button onclick={() => fileInput?.click()}>Importer…</button>
        <button onclick={() => (askWipe = true)}>Effacer l'historique</button>
      </span>
      <input bind:this={fileInput} type="file" accept="application/json,.json" class="hide" onchange={importFile} />
    </div>
    {#if askWipe}
      <div class="ask" role="alert">
        Effacer tout l'historique, l'XP et la progression ?
        <button class="pri" onclick={() => { g.wipe(); askWipe = false; }}>Oui, effacer</button>
        <button onclick={() => (askWipe = false)}>Annuler</button>
      </div>
    {/if}
    {#if H.length}
      <table class="stack">
        <thead><tr><th>Date</th><th>Exercice</th><th>Mode</th><th>Lignes</th><th>MPM</th><th>Précision</th><th>XP</th><th></th></tr></thead>
        <tbody>
          {#each H as h, i (h.id)}
            {@const a = action(h, i)}
            <tr>
              <td data-l="Date">{fmt(h.t)}</td>
              <td data-l="Exercice">{h.title}</td>
              <td data-l="Mode">{modeLabel[h.mode] ?? h.mode}</td>
              <td data-l="Lignes" class="n">{h.mode === 'lesson' || h.mode === 'mix' ? `${h.from + 1}→${h.to}` : h.lines}</td>
              <td data-l="MPM" class="n">{h.wpm}</td>
              <td data-l="Précision" class="n">{h.acc} %</td>
              <td data-l="XP" class="n">+{Math.round(h.xp)}</td>
              <td>{#if a}<button onclick={() => { a.run(); ui.show('train'); }}>{a.label}</button>{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {:else}
      <p class="empty">Aucune session pour l'instant. Tape quelques lignes et reviens ici.</p>
    {/if}
  </div>
</section>

<style>
  .kpis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
  @media (max-width: 600px) { .kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .mb { margin-bottom: 12px; }
  .fig { position: relative; height: 160px; }
  .fig svg { position: absolute; inset: 0; }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }
  .btns { display: flex; gap: 6px; flex-wrap: wrap; }
  .ask { margin: 8px 0; display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .empty { color: var(--mut); }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { padding: 8px 6px; border-bottom: 1px solid var(--line); text-align: left; }
  th { font-size: 12.5px; color: var(--mut); font-weight: 600; }
  td.n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  @media (max-width: 600px) {
    table { font-size: 13px; }
    .stack thead { display: none; }
    .stack tr { display: grid; padding-block: 10px; border-bottom: 1px solid var(--line); }
    .stack td { display: flow-root; border: 0; padding: 3px 0; padding-inline-start: 8em; text-align: start; }
    .stack td::before { content: attr(data-l); float: inline-start; width: 7.5em; margin-inline-start: -8em; white-space: normal; color: var(--mut); }
    .stack td:empty { display: none; }
  }
</style>
