# Contribuer à TypeOps

Merci de ton intérêt ! Ce guide résume comment signaler un problème, proposer une évolution et soumettre du code.

## 1. Esprit du projet

TypeOps est une application statique d'entraînement à la frappe, orientée DevOps / admin infra. Contraintes non négociables :

- **Aucun serveur, aucune donnée envoyée** : la progression reste dans le navigateur (IndexedDB, repli localStorage) ; seul l'export JSON la fait sortir, à l'initiative de l'utilisateur.
- **Le contenu est des données** : un pack s'ajoute avec un fichier `packs/<id>.yaml`, sans toucher au code.
- **Le moteur (`src/engine/`) reste du TypeScript pur, sans DOM**, testé à part.

## 2. Signaler un bug

Passe par les [modèles d'issue](https://github.com/nelsio/typeops/issues/new/choose). Une faille de sécurité ne se signale pas en issue publique : voir [`SECURITY.md`](SECURITY.md).

## 3. Proposer une évolution

Ouvre une issue **Idée d'évolution** avant de coder. Un nouveau pack de commandes peut venir directement en PR.

## 4. Développer

Prérequis et commandes : section [Développement du README](README.md#développement).

## 5. Règles du code

- TypeScript strict, Svelte 5 (runes) pour l'interface.
- La logique de jeu (saisie, scoring, XP, badges, sessions) va dans `src/engine/`, jamais dans les composants.
- Tout changement du format de sauvegarde passe par une migration dans `src/engine/state.ts`, avec son test.
- Packs : règles vérifiées au build (voir README, « Ajouter un pack »). `packs/_dictionary.yaml` est généré : modifier `scripts/dictionary/` puis `npm run dictionary`.

## 6. Tests attendus

- Chaque PR arrive avec ses tests verts : `npm run check`, `npm test`, `npm run build`, `npm run e2e` (les vérifications de la CI).
- Une règle de calcul ou un bug corrigé dans le moteur vient avec un test Vitest.

## 7. Branches et commits

- Une branche par évolution ou correctif : `<type>-<sujet>` (ex. `feat-pack-terraform`, `fix-combo-reset`).
- Messages de commit en français, à l'impératif.
- PR vers `main`, avec le modèle de PR rempli.

## 8. Versions

- [SemVer](https://semver.org/lang/fr/), procédure « Publier une version » du README.
- Chaque version a son entrée dans [`CHANGELOG.md`](CHANGELOG.md).

## 9. Code de conduite

Les échanges suivent le [code de conduite](CODE_OF_CONDUCT.md).
