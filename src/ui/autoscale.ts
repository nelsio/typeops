/*
 * Mise à l'échelle automatique sur grand écran.
 * L'interface est conçue pour ~1320 × 840 px ; au-delà, on l'agrandit d'un seul bloc
 * (CSS zoom sur la racine) pour qu'elle occupe l'écran au lieu de rester une colonne
 * de 1280 px au milieu. On ne réduit jamais : en dessous, la mise en page responsive habituelle s'applique.
 */

/** Largeur de référence : colonne de 1280 px + marges. */
export const BASE_WIDTH = 1320;
/** Hauteur de référence : terminal, clavier et stats visibles sans défiler. */
export const BASE_HEIGHT = 840;
export const MAX_SCALE = 3;

/** Facteur d'échelle pour une fenêtre donnée (1 = taille normale), arrondi au centième. */
export function uiScale(width: number, height: number): number {
  const s = Math.min(width / BASE_WIDTH, height / BASE_HEIGHT);
  return Math.round(Math.min(MAX_SCALE, Math.max(1, s)) * 100) / 100;
}

/** Applique l'échelle à la racine et la recalcule à chaque redimensionnement. */
export function installAutoscale(win: Window = window): () => void {
  const root = win.document.documentElement;
  const apply = () => {
    const s = uiScale(win.innerWidth, win.innerHeight);
    root.style.zoom = s > 1 ? String(s) : '';
  };
  apply();
  win.addEventListener('resize', apply);
  return () => win.removeEventListener('resize', apply);
}
