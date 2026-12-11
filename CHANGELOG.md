# Journal des modifications

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/), versions : [SemVer](https://semver.org/lang/fr/).

## [Non publié]

## [0.2.0] - 2026-12-11

### Ajouté

- Démo en ligne sur GitHub Pages : https://nelsio.github.io/typeops/, déployée à chaque fusion sur `main`.
- Pack Rez (environnements, paquets & dépôts, build & release) et son badge « Environnement résolu ».
- Au moins 30 commandes par pack : nouvelles leçons pour Ansible, Bash, Git, Podman, PowerShell, zsh, Salt, kitty et Proxmox, compléments pour Kubernetes, Rez et Français.

### Modifié

- Grand écran : l'interface s'agrandit automatiquement avec la fenêtre (au-delà de 1320 × 840 px, jusqu'à ×3) au lieu de rester une colonne de 1280 px ; terminal, clavier et stats restent visibles sans défiler. Rien ne change en dessous, ni sur mobile.
- Apprentissage : départ avec 2 lettres seulement (f j) ; tant que moins de 6 lettres sont débloquées, les lignes ne contiennent que des pseudo-mots de 2 à 4 lettres. La progression déjà enregistrée est conservée.

### Technique

- `@types/node` passe en version 26, alignée sur Node.js 26.
- Dependabot ne propose plus TypeScript 7 tant que svelte-check ne le prend pas en charge.

## [0.1.0] - 2026-12-08

### Ajouté

- Moteur de frappe ligne par ligne (Entrée pour valider), modes Apprendre, Leçon, Pack global, Mix, Chrono 60 s et Défi ciblé.
- Packs YAML validés au build (Rocky, kitty, Kubernetes, git, podman, bash, ansible, PowerShell, Proxmox, Salt, zsh, français) et dictionnaire du mode Apprendre.
- Dispositions AZERTY PC, AZERTY Mac, QWERTY US, QWERTZ DE avec clavier virtuel coloré par doigt.
- XP, niveaux, combo, badges, série de jours ; historique, reprise de leçon, export et import JSON.

[Non publié]: https://github.com/nelsio/typeops/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/nelsio/typeops/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/nelsio/typeops/releases/tag/v0.1.0
