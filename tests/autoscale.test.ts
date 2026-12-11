import { describe, expect, it } from 'vitest';
import { MAX_SCALE, uiScale } from '../src/ui/autoscale';

describe('mise à l’échelle automatique', () => {
  it('taille normale jusqu’à 1320 × 840, et jamais de réduction', () => {
    expect(uiScale(1280, 800)).toBe(1);
    expect(uiScale(1320, 840)).toBe(1);
    expect(uiScale(390, 844)).toBe(1);
    expect(uiScale(2560, 600)).toBe(1);
  });

  it('agrandit selon la dimension la plus contraignante', () => {
    expect(uiScale(1920, 1080)).toBe(1.29); // hauteur
    expect(uiScale(2560, 1440)).toBe(1.71); // hauteur
    expect(uiScale(1920, 2000)).toBe(1.45); // largeur (écran vertical)
  });

  it('plafonné', () => {
    expect(uiScale(10000, 10000)).toBe(MAX_SCALE);
  });
});
