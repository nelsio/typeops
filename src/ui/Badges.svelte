<script lang="ts">
  import { BADGES, BADGE_CATEGORIES } from '../engine';
  import { useUi } from './store';

  const ui = useUi();
  const { game } = ui;

  const got = $derived({ ...$game.state.badges });
  const total = $derived(BADGES.filter((b) => got[b.id]).length);
</script>

<section class="badges" aria-label="Badges">
  <h2>{total} / {BADGES.length} badges débloqués</h2>
  {#each BADGE_CATEGORIES as cat (cat)}
    {@const list = BADGES.filter((b) => b.category === cat)}
    <h3>{cat} · {list.filter((b) => got[b.id]).length}/{list.length}</h3>
    {#each list as b (b.id)}
      {@const on = got[b.id]}
      <div class="bdg" class:off={!on}>
        <svg width="46" height="52" viewBox="0 0 46 52" aria-hidden="true">
          <path d="M23 2 44 14v24L23 50 2 38V14z" fill={on ? 'var(--acc)' : 'var(--line)'} />
          <path d="M23 9 38 17.5v17L23 43 8 34.5v-17z" fill="none" stroke="#fff" stroke-opacity=".5" />
          <text x="23" y="31" text-anchor="middle" font-family="JetBrains Mono" font-weight="700" font-size="12" fill="#fff">{b.name.slice(0, 2).toUpperCase()}</text>
        </svg>
        <div>
          <b>{b.name}</b>
          <span>{b.desc}{on ? ' · ' + new Date(on).toLocaleDateString('fr-FR') : ''}</span>
          <span class="sr-only">{on ? 'obtenu' : 'verrouillé'}</span>
        </div>
      </div>
    {/each}
  {/each}
</section>

<style>
  .badges { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 12px; }
  h2 { grid-column: 1 / -1; font-size: 16px; margin: 4px 0 0; }
  h3 { grid-column: 1 / -1; margin-top: 10px; }
  .bdg { display: flex; gap: 12px; align-items: center; padding: 12px; border-radius: 14px; border: 1px solid var(--line); background: var(--panel); }
  .bdg svg { flex: none; }
  .bdg.off { opacity: 0.45; filter: grayscale(1); }
  .bdg b { display: block; font-size: 14px; }
  .bdg span { font-size: 12.5px; color: var(--mut); }
</style>
