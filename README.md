# TypeOps

[![CI](https://github.com/nelsio/typeops/actions/workflows/ci.yml/badge.svg)](https://github.com/nelsio/typeops/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/nelsio/typeops)](https://github.com/nelsio/typeops/releases)
[![Licence](https://img.shields.io/github/license/nelsio/typeops)](LICENSE)

Entraînement à la frappe gamifié pour les admins infra et DevOps : on apprend à taper vite et juste les commandes qu'on utilise vraiment (Rocky Linux, Kubernetes, git, podman, bash, ansible, PowerShell…), avec XP, combos et badges.

**Démo : https://nelsio.github.io/typeops/** · Téléchargement : [dernière release](https://github.com/nelsio/typeops/releases/latest) (site statique à servir tel quel) · Nouveautés : [`CHANGELOG.md`](CHANGELOG.md) · Brief complet : [`specs/HANDOFF.md`](specs/HANDOFF.md) · Prototype de référence : [`specs/prototype.html`](specs/prototype.html)

![TypeOps en pleine leçon, thème sombre : terminal, clavier virtuel coloré par doigt et statistiques](docs/capture.png)

## Ce que fait TypeOps

- **Modes** : Apprendre (touche par touche), Leçon (reprenable), Pack global, Mix, Chrono 60 s, Défi ciblé (caractères les plus ratés).
- **Packs YAML** : un fichier par pack dans `packs/`, ajoutés sans toucher au code.
- **Dispositions** : AZERTY PC, AZERTY Mac, QWERTY US, QWERTZ DE, avec clavier virtuel coloré par doigt.
- **Progression** : XP, niveaux, combo, badges, série de jours, historique et reprise à la ligne près.

## Confidentialité

Aucun serveur, aucun compte, aucune donnée envoyée : la progression reste dans le navigateur (IndexedDB, repli localStorage). L'export JSON permet de la sauvegarder ou de la transférer.

## Développement

Prérequis : Node.js 26 (voir `.nvmrc`) et Google Chrome pour les tests de bout en bout.

```sh
npm ci
npm run dev
```

| Commande | Effet |
|---|---|
| `npm run dev` | Serveur de dev (rechargement auto quand un pack YAML change) |
| `npm run build` | Build statique dans `dist/` (échoue si un pack est invalide) |
| `npm test` | Tests Vitest (moteur, contenu, stockage) |
| `npm run validate-packs` | Valide uniquement `packs/*.yaml` |
| `npm run check` | Typage TypeScript + Svelte |
| `npm run e2e` | Parcours Playwright (utilise le Chrome installé) |

### Arborescence

```
packs/            un YAML par pack ; _dictionary.yaml = mots du mode Apprendre
src/engine/       pur TS, sans DOM : typing, metrics, xp, badges, session, layouts, learn, state (migrate), game (contrôleur)
src/content/      schéma zod + plugin Vite → module virtuel `virtual:typeops-content`
src/storage/      StorageAdapter, LocalAdapter (IndexedDB + repli localStorage), SaveScheduler, mergeStates (v2)
src/ui/           composants Svelte 5
tests/            Vitest      e2e/  Playwright
```

### Ajouter un pack

Créer `packs/<id>.yaml` (format en section 8 du HANDOFF) : il apparaît sans toucher au code. Règles vérifiées au build : ids uniques, 8 à 20 lignes par leçon, commande ≤ 90 caractères, ni tabulation, ni guillemet/apostrophe typographique, ni espace insécable. Champs optionnels : `order` (tri), `defaultInMix: false`. Les packs livrés dans le dépôt comptent au moins 30 commandes (vérifié par les tests).

### Dictionnaire du mode Apprendre

`packs/_dictionary.yaml` est **généré** : ne pas le modifier à la main. Éditer les listes de `scripts/dictionary/` (`tech.txt`, `fr-base.txt`, `blocklist.txt`) puis lancer `npm run dictionary` (options `-- --fr 4000 --en 2000`). Les sources sont téléchargées une fois dans `.cache/dictionary/`.

## Publier une version

1. Dans la branche de l'évolution : monter `version` dans `package.json` (`npm version X.Y.Z --no-git-tag-version`) et remplir la section de la version dans `CHANGELOG.md`.
2. Ouvrir la PR vers `main` ; la fusionner une fois la CI verte.
3. Sur le commit de fusion : `git switch main && git pull --ff-only && git tag vX.Y.Z && git push origin vX.Y.Z`.
4. Le workflow `release.yml` vérifie que le tag égale la version du manifeste, relance les contrôles, construit le site et publie la release avec `typeops-vX.Y.Z.zip`. Seule la plus haute version est marquée « Latest ».

## Contribuer

Voir [`CONTRIBUTING.md`](CONTRIBUTING.md), le [code de conduite](CODE_OF_CONDUCT.md) et, pour une faille, [`SECURITY.md`](SECURITY.md).

## Licences et mentions

- Code : [MIT](LICENSE).
- `packs/_dictionary.yaml` : **CC BY-SA 4.0**, car dérivé de Lexique 3.83 (fr) et de FrequencyWords 2018 (en), tous deux CC BY-SA 4.0 ; dwyl/english-words (Unlicense) sert à filtrer l'anglais. Attribution complète dans l'en-tête du fichier. Les listes de monkeytype (GPL-3.0) et de keybr (AGPL-3.0) ont été écartées pour leur licence.
- Polices JetBrains Mono et Sora : SIL Open Font License 1.1.
