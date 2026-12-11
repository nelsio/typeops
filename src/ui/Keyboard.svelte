<script lang="ts">
  import { FINGERS, keyLabel, keyId } from '../engine';
  import { FINGER_COLORS, useUi } from './store';

  const ui = useUi();
  const { game } = ui;

  const layout = $derived($game.layout);
  const hi = $derived(new Set($game.guide()?.keys ?? []));
  /** Touches ratées 3 fois ou plus (point rouge). */
  const missed = $derived.by(() => {
    const map = $game.keyMap;
    const s = new Set<string>();
    for (const [ch, n] of Object.entries($game.state.miss)) {
      const k = map[ch];
      if (k && n >= 3 && k.r < 4) s.add(keyId(k.r, k.i));
    }
    return s;
  });

  interface K {
    id: string;
    w: number;
    label?: string;
    shift?: string;
    alt?: string;
    finger?: number;
    mod?: boolean;
    home?: boolean;
    bump?: boolean;
  }

  function physical(r: number, i: number): K | null {
    const k = layout.rows[r][i];
    if (!k) return null;
    const [b, sh = ' ', al = ' ', sa = ' '] = [...k.padEnd(4, ' ')];
    const letter = /\p{L}/u.test(b);
    return {
      id: keyId(r, i),
      w: 1,
      label: letter ? b.toUpperCase() : b,
      shift: !letter && sh !== ' ' ? sh : undefined,
      alt: (al + sa).trim() || undefined,
      finger: FINGERS[r][i],
      home: r === 2 && [0, 1, 2, 3, 6, 7, 8, 9].includes(i),
      bump: r === 2 && (i === 3 || i === 6),
    };
  }
  const row = (r: number) => layout.rows[r].map((_, i) => physical(r, i)).filter((k): k is K => !!k);
  const mod = (id: string, label: string, w: number): K => ({ id, label, w, mod: true });

  const rows = $derived.by((): K[][] => {
    const L = layout;
    const bottom = L.mac
      ? [mod('ctl', 'ctrl', 1.25), mod('alt', 'option', 1.25), mod('cmd', 'cmd', 1.5), { id: 'sp', w: 6, finger: 4 }, mod('cmd2', 'cmd', 1.5), mod('alt2', 'option', 1.25)]
      : [mod('ctl', 'Ctrl', 1.5), mod('win', 'Win', 1.25), mod('alt', 'Alt', 1.25), { id: 'sp', w: 6.25, finger: 4 }, mod('altgr', 'AltGr', 1.5), mod('ctl2', 'Ctrl', 1.5)];
    return [
      [...row(0), mod('bs', '⌫', 2)],
      [mod('tab', 'Tab', 1.5), ...row(1), ...(L.iso ? [mod('ent', '', 1.5)] : [])],
      [mod('caps', 'Verr. maj', 1.75), ...row(2), mod('ent2', 'Entrée', L.iso ? 1.25 : 2.25)],
      [mod('shl', 'Maj', L.iso ? 1.25 : 2.25), ...row(3), mod('shr', 'Maj', 2.75)],
      bottom,
    ];
  });

  const legend: [number, string][] = [[0, 'Auriculaires'], [1, 'Annulaires'], [2, 'Majeurs'], [3, 'Index'], [4, 'Pouces']];
</script>

<div class="kb" aria-hidden="true">
  {#each rows as r, ri (ri)}
    <div class="kr">
      {#each r as k (k.id)}
        <div
          class="k"
          class:mod={k.mod}
          class:home={k.home}
          class:bump={k.bump}
          class:hi={hi.has(k.id)}
          class:ms={missed.has(k.id)}
          style:flex="{k.w} 1 0"
          style:--f={k.finger !== undefined ? FINGER_COLORS[k.finger] : undefined}
        >
          {#if k.shift}<i>{k.shift}</i>{/if}<b>{k.label ?? ''}</b>{#if k.alt}<s>{k.alt}</s>{/if}
        </div>
      {/each}
    </div>
  {/each}
  <div class="kleg">
    {#each legend as [f, n] (f)}<span style:--c={FINGER_COLORS[f]}>{n}</span>{/each}
    <span style:--c="transparent">Repères en relief : {keyLabel(layout, 2, 3)} et {keyLabel(layout, 2, 6)}</span>
  </div>
</div>

<style>
  .kb { background: var(--panel); border: 1px solid var(--line); border-radius: 16px; padding: 10px; display: flex; flex-direction: column; gap: 4px; }
  .kr { display: flex; gap: 4px; }
  .k { position: relative; height: 40px; border-radius: 7px; background: var(--bg); border: 1px solid var(--line); border-bottom: 3px solid var(--f, var(--line)); font: 12px var(--mono); display: grid; place-items: center; color: var(--ink); transition: background 0.08s; }
  .k b { font-size: 14px; font-weight: 600; }
  .k i { position: absolute; left: 4px; top: 1px; font-style: normal; font-size: 10px; color: var(--mut); }
  .k s { position: absolute; right: 4px; bottom: 1px; text-decoration: none; font-size: 10px; color: var(--acc); }
  .k.mod { font-family: var(--sans); font-size: 11px; color: var(--mut); }
  .k.mod b { font-size: 11px; font-weight: 400; }
  .k.home { background: color-mix(in srgb, var(--f) 16%, var(--bg)); }
  .k.bump::after { content: ''; position: absolute; left: 38%; right: 38%; bottom: 4px; height: 2px; border-radius: 2px; background: var(--ink); opacity: 0.55; }
  .k.hi { background: var(--f, var(--acc)); color: #06140e; border-color: transparent; box-shadow: 0 0 0 2px var(--hot); z-index: 1; }
  .k.hi i, .k.hi s { color: #06140e; }
  .k.mod.hi { background: var(--hot); color: #fff; }
  .k.ms::before { content: ''; position: absolute; right: 4px; top: 4px; width: 6px; height: 6px; border-radius: 50%; background: var(--bad); }
  .kleg { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12.5px; color: var(--mut); margin-top: 6px; }
  .kleg span::before { content: ''; display: inline-block; width: 10px; height: 10px; border-radius: 3px; background: var(--c); margin-right: 5px; vertical-align: -1px; }
  @media (max-width: 560px) {
    .k { height: 30px; border-radius: 5px; }
    .k i, .k s { display: none; }
    .k b { font-size: 11px; }
    .kr { gap: 2px; }
    .kb { padding: 6px; }
    .k.mod b { font-size: 0; }
  }
  /* Grand écran : le clavier suit la hauteur de la fenêtre. */
  @media (min-width: 1100px) and (min-aspect-ratio: 4/3) {
    .kb { flex: none; padding: clamp(6px, 1vh, 12px); gap: clamp(3px, 0.5vh, 6px); }
    .kr { gap: clamp(3px, 0.5vh, 6px); }
    .k { height: clamp(28px, 5.4vh, 62px); border-radius: clamp(5px, 0.8vh, 9px); }
    .k b { font-size: clamp(12px, 1.9vh, 22px); }
    .k i, .k s { font-size: clamp(9px, 1.15vh, 13px); }
    .k.mod, .k.mod b { font-size: clamp(10px, 1.4vh, 15px); }
    .k.ms::before { width: clamp(5px, 0.7vh, 8px); height: clamp(5px, 0.7vh, 8px); }
    .kleg { font-size: clamp(11.5px, 1.25vh, 14px); }
  }
  @media (min-width: 1100px) and (min-aspect-ratio: 4/3) and (max-height: 760px) {
    .kleg { display: none; }
  }
</style>
