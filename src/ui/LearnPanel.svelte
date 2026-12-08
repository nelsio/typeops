<script lang="ts">
  import { handPosition, lineMeets, type LineLength } from '../engine';
  import { useUi } from './store';

  const ui = useUi();
  const { game } = ui;
  const g = ui.engine;

  // Copies superficielles : un $derived qui renvoie le même objet ne propage pas ses mutations.
  const o = $derived({ ...$game.state.options });
  const L = $derived({ ...$game.learnProgress });
  const stages = $derived($game.stages);
  const n = $derived(Math.min(L.n, stages.length));
  const next = $derived(stages[n]);
  const hands = $derived(handPosition($game.layout));
  const rules = $derived({ lines: o.learnLines, minAcc: o.learnMinAcc, targetWpm: o.learnTargetWpm });
  const recent = $derived(L.recent.slice(-o.learnLines));
  const learning = $derived($game.run?.kind === 'learn' && !$game.run.over);

  /** Couleur de soulignement d'une touche débloquée selon sa précision. */
  function quality(c: string) {
    const k = L.keys[c];
    const t = k ? k.ok + k.err : 0;
    const a = t ? k!.ok / t : 1;
    return {
      color: t < 10 ? 'var(--line)' : a >= 0.95 ? 'var(--acc)' : a >= 0.85 ? 'var(--warn)' : 'var(--bad)',
      title: t ? `${Math.round(100 * a)} % sur ${t} frappes` : 'pas encore tapée',
    };
  }
  const short = (s: string) => ([...s].length > 6 ? [...s].slice(0, 6).join('') + '…' : s);

  function go() {
    if (!learning) g.startLearn();
    ui.show('train');
  }
</script>

<h3>{$game.layout.name} · {n}/{stages.length} étapes</h3>
<div class="bar"><i style:width="{(100 * n) / stages.length}%"></i></div>

<div class="keys" aria-label="Touches débloquées">
  {#each stages.slice(0, n) as st, idx (idx)}
    {#if [...st].length > 3}
      <span class="key" class:new={idx === n - 1}>{[...st].slice(0, 3).join('')}…</span>
    {:else}
      {#each [...st] as c (c)}
        {@const q = quality(c)}
        <span class="key" class:new={idx === n - 1} style:--q={q.color} title={q.title}>{c}</span>
      {/each}
    {/if}
  {/each}
</div>

<p class="small">{$game.typableWordCount()} mots du dictionnaire déjà tapables.</p>
<p class="small">
  {#if next}
    Prochaine : <b>{short(next)}</b>. Débloquée après {o.learnLines} ligne{o.learnLines > 1 ? 's' : ''} d'affilée à {o.learnMinAcc} % de
    précision et {o.learnTargetWpm} MPM.
  {:else}
    Tout est débloqué : passe aux packs complets.
  {/if}
</p>

<div class="prog" aria-label="Dernières lignes">
  {#each Array.from({ length: o.learnLines }, (_, i) => recent[i]) as x, i (i)}
    <span class={x ? (lineMeets(x, rules) ? 'ok' : 'ko') : ''} title={x ? `${x.w} MPM · ${x.a} %` : 'à venir'}></span>
  {/each}
</div>

<div class="sets">
  <label class="small">Vitesse
    <select value={o.learnTargetWpm} onchange={(e) => g.setOption('learnTargetWpm', +e.currentTarget.value)}>
      {#each [10, 15, 20, 25, 30, 40, 50] as v (v)}<option value={v}>{v} MPM</option>{/each}
    </select>
  </label>
  <label class="small">Lignes
    <select value={o.learnLines} onchange={(e) => g.setOption('learnLines', +e.currentTarget.value)}>
      {#each [1, 2, 3, 4, 5, 7, 10] as v (v)}<option value={v}>{v}</option>{/each}
    </select>
  </label>
  <label class="small">Précision
    <select value={o.learnMinAcc} onchange={(e) => g.setOption('learnMinAcc', +e.currentTarget.value)}>
      {#each [90, 95, 98, 100] as v (v)}<option value={v}>{v} %</option>{/each}
    </select>
  </label>
  <label class="small">Longueur de ligne
    <select value={o.learnLineLength} onchange={(e) => g.setOption('learnLineLength', +e.currentTarget.value as LineLength)}>
      {#each [[40, 'Courte (40)'], [60, 'Moyenne (60)'], [90, 'Longue (90)'], [130, 'Très longue (130)']] as [v, t] (v)}
        <option value={v}>{t}</option>
      {/each}
    </select>
  </label>
</div>
<label class="opt"><input type="checkbox" checked={o.learnAccents} onchange={(e) => g.setOption('learnAccents', e.currentTarget.checked)} /> Inclure les accents (é è à ç ù…)</label>
<label class="opt"><input type="checkbox" checked={o.learnDigits} onchange={(e) => g.setOption('learnDigits', e.currentTarget.checked)} /> Inclure les chiffres</label>

<button class="pri full" onclick={go}>{learning ? 'Apprentissage en cours' : "Continuer l'apprentissage"}</button>

<details open={L.lines < 3}>
  <summary>Position des mains</summary>
  <ul class="hands">
    <li>Index gauche sur <b>{hands.leftIndex}</b>, index droit sur <b>{hands.rightIndex}</b> : les touches avec un repère en relief.</li>
    <li>Les autres doigts sur la rangée du milieu : <b>{hands.left.join(' ')}</b> à gauche, <b>{hands.right.join(' ')}</b> à droite.</li>
    <li>Pouces au-dessus de la barre d'espace, poignets légèrement relevés.</li>
    <li>Chaque touche se tape avec le doigt de sa couleur, puis le doigt revient sur sa touche de repos.</li>
    <li>Maj : avec la main opposée à la touche. Regarde l'écran, pas tes mains.</li>
  </ul>
</details>
<button class="full reset" onclick={() => g.resetLearn()}>Recommencer l'apprentissage sur ce clavier</button>

<style>
  .prog { display: flex; gap: 6px; margin: 6px 0 10px; }
  .prog span { flex: 1; height: 8px; border-radius: 4px; background: var(--line); }
  .prog span.ok { background: var(--acc); }
  .prog span.ko { background: var(--hot); }
  .sets { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .sets select { width: 100%; }
  details { margin-top: 12px; }
  summary { cursor: pointer; font-weight: 600; font-size: 14px; }
  .hands { margin: 10px 0 0; padding-left: 18px; font-size: 13.5px; }
  .hands li { margin: 4px 0; }
  .reset { font-size: 13px; }
</style>
