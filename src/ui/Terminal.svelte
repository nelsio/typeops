<script lang="ts">
  import { segments } from '../engine';
  import { useUi } from './store';

  const ui = useUi();
  const { game, shake, focusRequest, view } = ui;
  const g = ui.engine;

  let input: HTMLInputElement | undefined = $state();
  let line: HTMLDivElement | undefined = $state();
  let focused = $state(false);
  let composing = false;

  const kind = $derived($game.run?.kind);
  const over = $derived(!!$game.run?.over);
  const typed = $derived($game.run?.typed ?? '');
  const item = $derived($game.current ? { ...$game.current } : null);
  const segs = $derived(item ? segments(item.c, typed) : []);
  const out = $derived($game.run && !over ? $game.run.out.slice(-5) : []);
  const guideHint = $derived($game.state.options.showKeyboard ? ($game.guide()?.hint ?? '') : '');
  const progress = $derived.by(() => {
    const r = $game.run;
    if (!r || r.over) return '';
    if (r.kind === 'lesson' || r.kind === 'mix') return `${r.idx + 1} / ${r.items.length}`;
    if (r.kind === 'learn') return `étape ${$game.learnStage}/${$game.stages.length}`;
    return '';
  });
  const summary = $derived($game.run?.summary ? { ...$game.run.summary } : null);
  const nextLesson = $derived($game.run?.kind === 'lesson' && $game.run.lessonId ? $game.nextLesson($game.run.lessonId) : null);

  /** Lit la valeur du champ caché et la soumet au moteur. */
  function handle() {
    if (!input) return;
    const v = g.input(input.value);
    if (input.value !== v) input.value = v;
  }

  function onInput(e: Event) {
    // Touches mortes (^ ¨) : on attend compositionend.
    if ((e as InputEvent).isComposing || composing) return;
    handle();
  }

  /** Touches qui déplaceraient le curseur du champ caché (la saisie se fait toujours en fin de ligne). */
  const NAV_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']);

  function onKeydown(e: KeyboardEvent) {
    if (e.isComposing) return;
    if (NAV_KEYS.has(e.key)) {
      e.preventDefault();
      return;
    }
    // Curseur déplacé malgré tout (clic, raccourci système) : on le remet en fin de saisie
    // avant l'action par défaut, sinon ⌫ efface ailleurs et l'erreur reste affichée.
    if (input && input.selectionStart === input.selectionEnd && input.selectionStart !== input.value.length) {
      input.setSelectionRange(input.value.length, input.value.length);
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      g.submit();
    } else if (e.key === 'Tab') e.preventDefault();
    else if (e.key === 'Escape') g.finish(false);
  }

  const focus = () => input?.focus({ preventScroll: true });

  // Garde le champ caché aligné sur la saisie retenue par le moteur (bloquer sur erreur, nouvelle ligne…).
  $effect(() => {
    if (input && !composing && input.value !== typed) input.value = typed;
  });

  // Focus demandé (nouvel exercice, touche tapée sur la page…).
  $effect(() => {
    if ($focusRequest && $view === 'train') queueMicrotask(focus);
  });

  // Entrée refusée : secousse.
  $effect(() => {
    if (!$shake || !line) return;
    line.classList.remove('shake');
    void line.offsetWidth;
    line.classList.add('shake');
  });

  function again() {
    g.again();
    focus();
  }
  function next(id: string) {
    g.startLesson(id, false);
    focus();
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="term" class:focus={focused || over || !$game.run} onclick={focus}>
  <div class="tbar">
    <span class="tab">{$game.run?.tab ?? 'typeops'}</span>
    <span class="title">{$game.run?.title ?? ''}</span>
    <span class="sp"></span>
    <span>{progress}</span>
  </div>
  <div class="screen">
    {#if !$game.run}
      <div class="sum"><div class="big">Prêt ?</div><p>Choisis un exercice à gauche.</p></div>
    {:else if over && summary}
      <div class="sum">
        <div class="big">{summary.wpm} MPM · {summary.acc} %</div>
        <p>
          {summary.completed ? (kind === 'chrono' || kind === 'focus' ? 'Temps écoulé' : 'Terminé') : 'Session enregistrée'}
          · {summary.lines} lignes · +{Math.round(summary.xp)} XP
        </p>
        {#if nextLesson}<button class="pri" onclick={(e) => { e.stopPropagation(); next(nextLesson); }}>Leçon suivante</button>{/if}
        <button onclick={(e) => { e.stopPropagation(); again(); }}>
          {kind === 'chrono' || kind === 'focus' || kind === 'mix' ? 'Rejouer' : kind === 'learn' ? "Reprendre l'apprentissage" : 'Refaire la leçon'}
        </button>
      </div>
    {:else if item}
      <div class="out" aria-hidden="true">
        {#each out as o, i (i)}
          <div><span class="ok">✓</span> {o.p} {o.c}{#if o.e && kind !== 'learn'}{' '}<em># {o.e}</em>{/if}</div>
        {/each}
      </div>
      <div class="cur" bind:this={line} aria-hidden="true">
        <span class="pr">{item.p}</span>{#each segs as s, i (i)}<span class="c-{s.kind}" class:caret={s.caret}>{s.text}</span>{/each}
      </div>
      <p class="sr-only" aria-live="polite">{item.c}</p>
      <div class="hint">
        <span>{item.e ? '# ' + item.e : ''}</span>
        <span class="nk">{guideHint}</span>
      </div>
      <div class="hint keys"><span><b>Entrée</b> exécuter · <b>Échap</b> terminer</span></div>
    {/if}
  </div>
  <div class="blur">Clique ici (ou appuie sur une touche) pour taper</div>
  <input
    bind:this={input}
    class="ki"
    autocomplete="off"
    autocapitalize="off"
    spellcheck="false"
    aria-label="Zone de frappe"
    oninput={onInput}
    oncompositionstart={() => (composing = true)}
    oncompositionend={() => {
      composing = false;
      handle();
    }}
    onkeydown={onKeydown}
    onfocus={() => (focused = true)}
    onblur={() => (focused = false)}
  />
</div>

<style>
  .term { background: var(--term); color: var(--tink); border-radius: 16px; overflow: hidden; box-shadow: 0 18px 40px -20px #0008; position: relative; }
  .tbar { display: flex; align-items: center; gap: 8px; padding: 8px 12px; background: #151c1f; font: 13px var(--mono); color: var(--tdim); }
  .tab { background: var(--term); color: var(--tink); padding: 4px 10px; border-radius: 8px 8px 0 0; white-space: nowrap; }
  .title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .sp { flex: 1; }
  .screen { padding: 16px 18px 10px; font: clamp(16px, 1.9vw, 22px) / 1.55 var(--mono); min-height: 250px; cursor: text; }
  .out { color: var(--tdim); font-size: 0.72em; max-height: 150px; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-end; margin-bottom: 10px; }
  .out div { white-space: pre-wrap; word-break: break-all; }
  .out .ok { color: #3ddc97; }
  .out em { font-style: normal; color: #55666b; }
  .cur { white-space: pre-wrap; word-break: break-all; }
  .pr { color: #3ddc97; margin-right: 0.6ch; }
  .c-ok { color: #e9f3f5; }
  .c-todo { color: #5c6e73; }
  .c-bad { color: #fff; background: var(--bad); border-radius: 3px; }
  .c-extra { color: #fff; background: #8a2129; border-radius: 3px; }
  .caret { box-shadow: inset 0 -3px 0 var(--hot); }
  .hint { margin-top: 14px; font-size: 0.62em; color: var(--tdim); display: flex; justify-content: space-between; gap: 6px 12px; flex-wrap: wrap; }
  .hint.keys { margin-top: 4px; }
  .hint b { color: #9fb0b5; font-weight: 600; }
  .nk { color: #ffd2c7; }
  :global(.shake) { animation: sh 0.25s; }
  @keyframes sh { 25% { transform: translateX(-6px); } 75% { transform: translateX(6px); } }
  .ki { position: absolute; left: 0; top: 0; width: 1px; height: 1px; opacity: 0; font-size: 16px; }
  .blur { position: absolute; inset: 44px 0 0; display: none; place-items: center; background: #0b0f11c0; font: 15px var(--sans); color: #fff; text-align: center; padding: 12px; }
  .term:not(.focus) .blur { display: grid; }
  .sum { text-align: center; padding: 24px 10px; font-family: var(--sans); position: relative; z-index: 1; }
  .big { font-size: clamp(34px, 5vw, 52px); font-weight: 800; color: #3ddc97; line-height: 1.05; }
  .sum p { color: #9fb0b5; font-size: 15px; }
  .sum button { margin: 6px; }

  /* Grand écran : le terminal prend la hauteur restante, la ligne courante est centrée verticalement. */
  @media (min-width: 1100px) and (min-aspect-ratio: 4/3) {
    .term { flex: 1; min-height: 0; display: flex; flex-direction: column; }
    .screen {
      flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr) auto minmax(0, 1fr); align-items: start;
      font-size: clamp(17px, min(1.5vw, 3.1vh), 34px); padding: 0.8em 1em 0.5em;
    }
    .screen > * { grid-column: 1; }
    .screen > .out { align-self: end; max-height: 100%; }
    .screen > .sum { grid-row: 2; }
    .hint { grid-row: 3; align-self: start; }
    .hint.keys { align-self: end; }
  }
</style>
