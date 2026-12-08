declare module 'virtual:typeops-content' {
  import type { Pack } from '../engine/types';
  /** Packs validés au build, triés par `order` puis id. */
  export const packs: Pack[];
  /** Mots du dictionnaire d'apprentissage (packs/_dictionary.yaml). */
  export const dictionary: string[];
}
