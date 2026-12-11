# TypeOps : handoff pour Claude Code

Application web d'entraînement à la frappe au clavier, gamifiée, orientée DevOps / admin infra (studio d'animation 3D). Ce document sert de brief à Claude Code pour écrire la vraie application.

- Prototype interactif de référence (UI + règles de jeu) : https://claude.ai/artifact/Swv8DNNEU1JTAaB3ZoXyer
- Source du prototype : `prototype.html` (même dossier). Il est volontairement monolithique ; la vraie app doit être découpée comme décrit plus bas, mais reprendre ses règles de calcul (section 5) telles quelles.

---

## 1. Objectif et périmètre

**But** : apprendre à taper vite et juste les commandes qu'on utilise vraiment (Rocky Linux, kitty, Kubernetes/Helm, git, podman/docker, bash, ansible, PowerShell), plus du français courant, avec une boucle de jeu motivante et un historique qui permet de reprendre une leçon exactement là où on l'a laissée.

**MVP (v1)**
1. Moteur de frappe ligne par ligne, Entrée pour « exécuter » la ligne (comme dans un terminal).
2. Packs de contenu chargés depuis des fichiers YAML (un fichier par pack), sans toucher au code pour en ajouter.
3. Modes : **Apprendre** (progression touche par touche, section 4 bis), Leçon (séquentiel, reprenable), **Pack global** (toutes les leçons de tous les packs, avec progression globale), **Mix** (packs cochés mélangés, reprenable), Chrono 60 s (sur un pack, le global ou la sélection du mix), Défi ciblé (lignes contenant les caractères les plus ratés).
3 bis. Choix de la disposition du clavier (AZERTY PC, AZERTY Mac, QWERTY US, QWERTZ DE ; BÉPO et QWERTY UK en v2) avec clavier virtuel coloré par doigt, section 4 ter.
4. Gamification : XP, niveaux + titres, combo avec multiplicateur, badges, série de jours.
5. Historique des sessions + reprise de leçon (position par leçon).
6. Persistance locale (IndexedDB ou localStorage), export/import JSON.

**v2 (hors MVP, prévoir l'archi)** : synchronisation serveur multi-postes, comptes (SSO/LDAP du studio), classement d'équipe, éditeur de packs dans l'UI, packs Maya/Houdini/Nuke/Deadline (CLI de la ferme de rendu), heatmap complète des erreurs sur le clavier, layouts BÉPO / QWERTY UK / QWERTZ CH.

**Non-objectifs** : exécuter réellement les commandes, faire un cours théorique.

---

## 2. Stack suggérée

| Couche | Choix proposé | Pourquoi |
|---|---|---|
| Front | Vite + TypeScript + Svelte (ou React si préférence) | SPA légère, build statique servable par nginx |
| Style | CSS natif avec variables (thème clair/sombre), pas de framework lourd | Le prototype tient en ~150 lignes de CSS |
| État | Store simple (Svelte stores / Zustand) + couche `storage` abstraite | Permet de passer de local à serveur sans toucher l'UI |
| Persistance v1 | IndexedDB via `idb-keyval` (fallback localStorage) | L'historique peut grossir |
| Contenu | `packs/*.yaml`, validés au build par un schéma (zod) | Ajout de packs sans code |
| Tests | Vitest (moteur, calculs, migrations) + Playwright (parcours) | Le moteur est le cœur, il doit être testé à part |
| Backend v2 | FastAPI + SQLite/PostgreSQL, conteneur podman sur Rocky | Cohérent avec l'outillage Python/Rocky existant |
| Déploiement | Image nginx statique (podman/quadlet ou k8s) | Interne au studio |

Arborescence proposée :

```
typeops/
  packs/                  # contenu, un YAML par pack
    rocky.yaml  kitty.yaml  k8s.yaml  git.yaml  podman.yaml  bash.yaml  ansible.yaml  powershell.yaml  fr.yaml
  src/
    engine/               # pur TS, sans DOM : saisie, scoring, sessions
      typing.ts           # comparaison saisie/cible, erreurs, combo
      metrics.ts          # MPM, précision, temps actif
      xp.ts               # XP, niveaux, titres
      badges.ts           # définitions + évaluation
      session.ts          # cycle de vie d'une session, record()
    content/              # chargement + validation des packs (zod)
    storage/              # interface StorageAdapter + LocalAdapter (+ RemoteAdapter v2)
    ui/                   # composants : Header, PackList, Terminal, Stats, History, Badges, Options
    app.ts
  tests/
```

---

## 3. Écrans et parcours

**Mise en page responsive (écrans 16/9 en priorité)**
- **Grand écran paysage** (largeur ≥ 1100 px et ratio ≥ 4/3) : l'app occupe exactement la hauteur de la fenêtre (`100dvh`), sans défilement de page. En-tête sur une ligne (logo, onglets S'entraîner/Historique/Badges, niveau, série, clavier, sauvegarde). Dessous, 3 colonnes : **panneau Apprendre/Packs/Mix** (`clamp(260px,17vw,340px)`, défile en interne) | **terminal + clavier virtuel** (colonne centrale élastique) | **rail de stats** (`clamp(240px,15vw,320px)` : tuiles 2×2, touches à travailler, options, défile en interne).
- Le terminal prend toute la hauteur restante (`flex:1`), avec la ligne courante centrée verticalement. Taille de police `clamp(17px, min(1.5vw, 3.1vh), 34px)`.
- Le clavier virtuel suit la **hauteur** de l'écran : touches `clamp(28px, 5.4vh, 62px)`, libellés en `vh`. Sous 760 px de haut, la légende des doigts disparaît et les marges se resserrent.
- Historique et Badges défilent dans leur propre zone sous l'en-tête.
- **900–1100 px** : 2 colonnes (panneau à gauche, terminal + clavier puis stats à droite). **< 900 px / mobile** : une colonne (terminal, clavier compact, stats, puis panneau) ; la page défile normalement.
- Testé dans le prototype en 1920×1080, 1366×768, 2560×1440 et 390 px de large.

**En-tête (toujours visible)** : niveau (pastille), titre, barre d'XP vers le niveau suivant, série de jours, état de sauvegarde.

**Onglet S'entraîner** (écran par défaut)
- Colonne gauche : sélecteur à 3 onglets **Apprendre / Packs / Mix**.
  - Apprendre : disposition et étape (`6/60`), barre de progression, touches débloquées (soulignées vert/orange/rouge selon la précision, la plus récente entourée), prochaine touche, 3 voyants pour les 3 dernières lignes (critère de déblocage), objectif MPM, bouton Continuer, encart repliable « Position des mains » (texte généré selon la disposition : touches de repos, repères F/J), bouton « Recommencer l'apprentissage sur ce clavier ».
  - Packs : puce **Global** en premier (toutes les leçons groupées par pack, compteur `x/16 leçons terminées`), puis une puce par pack.
  - Mix : cases à cocher des packs, Tout/Aucun, longueur (10/20/40), « Nouveau mix », « Reprendre le mix (7/20) », « Chrono 60 s sur la sélection ».
- Carte de leçon (onglets Packs et Global) : chaque leçon affiche son état : `N lignes` / `Reprendre ligne 7/12` / `Terminée · record 52 MPM`, avec barre de progression. Bouton « Recommencer au début » pour la leçon en cours, bouton « Défi chrono 60 s sur ce pack ».
- Zone principale : fenêtre façon kitty (onglet = pack, titre = leçon, compteur `n / N`).
  - Les 5 dernières lignes validées en sortie grisée, avec ✓ et l'explication en commentaire `# …`.
  - Ligne courante : prompt du pack + caractères colorés (juste / faux / à taper), curseur souligné.
  - Sous la ligne : l'explication de la commande + rappel `Entrée exécuter · Échap terminer`.
  - Voile « Clique pour taper » quand le champ n'a pas le focus.
  - Fin de session : écran récap (MPM, précision, lignes, XP) + « Leçon suivante » / « Refaire ».
- **Clavier virtuel** sous le terminal (désactivable) : touches colorées par doigt (bord inférieur + teinte sur la rangée de repos), repères en relief sur F/J (ou équivalents), touche suivante surlignée avec contour corail, modificateur nécessaire surligné (Maj côté opposé à la main qui frappe, AltGr ou Option), ⌫ surligné si la saisie contient une erreur, Entrée surlignée quand la ligne est complète. Point rouge sur les touches ratées 3 fois ou plus. Sous le terminal, texte d'aide : `AltGr + touche 4 · index gauche`.
- Tuiles live : Vitesse (MPM), Précision, Combo (+ multiplicateur), XP session (ou temps restant en chrono).
- Carte « Touches à travailler » (top 10 des caractères attendus ratés) + bouton « Défi ciblé 60 s ».
- Carte Options : bloquer sur erreur, son sur erreur.

**Onglet Historique** : KPIs (sessions, temps de frappe, meilleure vitesse, lignes validées), courbe MPM des 30 dernières sessions, tableau des sessions (date, leçon, mode, lignes `de→à`, MPM, précision, XP, bouton Reprendre si la leçon n'est pas finie), export JSON, effacement avec confirmation intégrée (pas de `confirm()`).

**Onglet Badges** : grille, badges verrouillés grisés, date d'obtention.

**Au chargement** : on rouvre directement la dernière leçon ouverte (`state.cur`) à sa position ; l'utilisateur peut taper immédiatement.

---

## 4. Moteur de frappe (règles exactes)

- Un `<input>` caché reçoit la saisie ; on lit `input` (pas `keydown`) pour les caractères, afin de gérer **les touches mortes AZERTY** (`^`, `¨`) : ignorer les événements `input` avec `isComposing === true` et traiter sur `compositionend`. `keydown` ne sert qu'à Entrée, Tab (bloqué), Échap.
- Comparaison de chaque caractère ajouté à la cible à la même position :
  - **juste** si le caractère est égal ET que tout le préfixe déjà tapé est juste → `ok++`, `combo++`, XP ;
  - sinon **erreur** → `err++`, `combo = 0`, et si le préfixe était juste, `miss[caractère attendu]++` (statistique des touches ratées).
  - Option « Bloquer sur erreur » : le caractère faux est compté mais n'est pas ajouté à la saisie.
- Retour arrière (et Ctrl+Retour arrière) libres, ils ne comptent ni en juste ni en erreur.
- Entrée : si saisie === cible → ligne validée ; sinon animation « shake », rien d'autre.
- Affichage : un espace attendu mais faux s'affiche `·` ; les caractères en trop au-delà de la cible s'affichent en rouge foncé.
- Le texte est comparé **à l'identique** (casse, espaces, guillemets ASCII). Les packs ne doivent contenir ni tabulations ni guillemets typographiques (validation au build).

---

## 4 bis. Apprentissage progressif (mémoire musculaire)

Inspiré de keybr / typing.com : on débloque les touches petit à petit, en partant de la rangée de repos.

**Ordre des étapes**, calculé à partir de la disposition choisie (positions physiques, donc valable pour tous les layouts) :
1. Liste de positions `[rangée, touche]` qui débloque très tôt des voyelles pour former de vrais mots : rangée du milieu index → annulaire (f j d k s l), puis **e i** (majeurs, rangée du haut), puis auriculaires du milieu (q m / a ;), r u, g h, z o / w o, t y, a p / q p, puis la rangée du bas de l'index vers l'extérieur. Liste exacte :
   `[2,3],[2,6],[2,2],[2,7],[2,1],[2,8],[1,2],[1,7],[2,0],[2,9],[1,3],[1,6],[2,4],[2,5],[1,1],[1,8],[1,4],[1,5],[1,0],[1,9],[3,4],[3,7],[3,3],[3,8],[3,2],[3,9],[3,5],[3,6],[3,1],[3,10]` (seules les lettres sont retenues).
2. Lettres restantes, puis **toutes les majuscules d'un coup** (étape Maj).
3. Symboles par ordre d'utilité DevOps : `` - . / _ : = | $ ~ " ' @ > { } [ ] * # < ! ? , ; ( ) & + % \ ^ ` ``.
4. **Optionnel** (case « Inclure les accents », cochée par défaut) : lettres accentuées présentes sur la disposition (é è à ç ù, ü ö ä ß…).
5. **Optionnel** (case « Inclure les chiffres », cochée par défaut) : chiffres (groupe).
Les étapes optionnelles sont en fin de liste : les activer ou désactiver ne fait qu'ajouter ou retirer la fin, sans décaler la progression (`n` est ramené au nombre d'étapes si besoin). Sans accents, les mots accentués du dictionnaire ne sortent jamais.
Un symbole absent de la disposition (ou seulement accessible par touche morte non gérée) est sauté.

**Départ** : 2 lettres seulement (les index sur les repères : f j). Tant que moins de 6 lettres sont débloquées (f j d k s), les lignes ne contiennent **que des pseudo-mots de 2 à 4 lettres** (« jf fjj jjf… »), chacun contenant la touche la plus récente : on ancre la position des index avant tout. Chaque lettre suivante se débloque une à une avec la règle de déblocage ci-dessous. À partir de 6 lettres, les mots réels et les morceaux de commandes entrent dans le tirage ; avec e i (étapes 7-8) on tape déjà « les », « fils », « side », « disks »…

**Génération des lignes (vrais mots + « commandes incomplètes »)** : deux sources.
- **Dictionnaire** `packs/_dictionary.yaml` : mots français courants (sans accents au début, avec accents une fois débloqués) + mots tech anglais (file, disk, mount, salt, pillar, deploy…). Un mot est tapable si toutes ses lettres sont débloquées. Le panneau affiche « N mots déjà tapables ».
- **Fragments de commandes** : on découpe les commandes des packs en mots, puis en morceaux faits uniquement de caractères débloqués (longueur ≥ 2, coupés à 12).
Tirage pour chaque élément d'une ligne dont la longueur est réglable (Courte 40, **Moyenne 60 par défaut**, Longue 90, Très longue 130 caractères) : 35 % mot contenant la touche la plus récente, 25 % mot tapable quelconque, 20 % fragment contenant la touche récente, 10 % autre fragment, 10 % pseudo-mot de 2 à 4 lettres contenant la touche récente (repli si une source est vide). Une fois les majuscules débloquées, 20 % des éléments prennent une capitale. Les packs complets restent disponibles tels quels à côté.
Amélioration v2 : cibler la touche débloquée la plus faible (précision < 92 % sur ≥ 20 frappes) plutôt que la plus récente, comme keybr.

**Déblocage** : après chaque ligne validée, on calcule MPM et précision **de la ligne**. Si les N dernières lignes ont toutes une précision ≥ seuil et une vitesse ≥ objectif, l'étape suivante est débloquée (+30 XP, toast « Nouvelle touche : a · AltGr… · auriculaire gauche »), et l'historique des lignes repart à zéro. Quatre réglages dans le panneau Apprendre : **Longueur de ligne** (voir plus haut), **Vitesse** (10 à 50 MPM, défaut 20), **Lignes** d'affilée (1, 2, 3, 4, 5, 7, 10, défaut 3), **Précision** (90, 95, 98, 100 %, défaut 95). Les voyants sous les réglages, un par ligne exigée, montrent les dernières lignes réussies ou ratées.

**Statistiques par touche** (mode apprentissage) : `{ok, err}` par caractère attendu, servent aux couleurs des puces.

**Progression par disposition** : `learn[layoutId] = {n, recent, keys, lines}` ; changer de clavier ne fait pas perdre la progression de l'autre.

## 4 ter. Dispositions de clavier

Chaque disposition = 4 rangées de touches (chiffres, haut, milieu, bas) ; chaque touche est décrite par une chaîne `base shift alt shift+alt` (espace = vide), ex. AZERTY PC `'é2~'`, Mac `'(5{['`. Plus : `mac` (bool, libellé Option/cmd), `iso` (touche `<` en bas à gauche, Entrée en L), `alt` (`AltGr`/`Option`), `dead` (caractères en touche morte, ex. `^¨~\``, indication « puis Espace »).

Doigts par position (indice de touche dans la rangée, 0 = auriculaire G … 9 = auriculaire D, 4/5 = pouces) :

```
rangée chiffres : [0,0,1,2,3,3,6,6,7,8,9,9,9]
rangée haut     : [0,1,2,3,3,6,6,7,8,9,9,9,9]
rangée milieu   : [0,1,2,3,3,6,6,7,8,9,9,9]
rangée bas (ISO): [0,0,1,2,3,3,6,6,7,8,9]   (QWERTY US : première case vide)
```

On construit une table `caractère → {rangée, touche, modificateur, doigt}` en gardant le modificateur le plus simple si un caractère existe deux fois. La saisie elle-même ne dépend pas de la disposition (on compare des caractères) : la disposition ne sert qu'au guide visuel et à l'ordre d'apprentissage. Disposition par défaut devinée depuis `navigator.language` + plateforme (fr + Mac → AZERTY Mac), modifiable dans l'en-tête.
À vérifier sur vrai matériel : symboles Option du Mac FR (`|` = Option+Maj+L, `\` = Option+Maj+:, `~` = Option+N, `{ [` = Option(+Maj)+( ), touches mortes AltGr de Windows FR.

---

## 5. Métriques et gamification (formules du prototype)

**Temps actif** : à chaque frappe, `ms += min(maintenant - dernièreFrappe, 3000)`. Les pauses de plus de 3 s ne gonflent pas le temps.

**MPM** (mots par minute) : `round((ok / 5) / (ms / 60000))`, 0 si `ms < 800`.

**Précision** : `ok / (ok + err)`, arrondie à 0,1 %.

**XP**
- par caractère juste : `1 × multiplicateur`, multiplicateur `= 1 + min(4, floor(combo / 25)) × 0,5` → x1, x1,5 (25), x2 (50), x2,5 (75), x3 (100+) ;
- +5 par ligne validée ;
- +50 par leçon terminée.

**Niveau** : `niveau = floor(sqrt(xp / 60)) + 1` ; XP requise pour le niveau L : `60 × (L-1)²`.
Titres par tranche de 3 niveaux : Stagiaire, Junior Ops, Admin sys, Admin confirmé, SRE, Platform engineer, Kube wizard, Root.

**Série** : nombre de jours consécutifs (date locale, pas UTC) avec au moins une ligne validée, en partant d'aujourd'hui ou d'hier.

**Badges** (53, évalués après chaque ligne validée et à chaque fin de session, affichés par catégorie avec compteur `x/y`)

**Premiers pas**

| id | Nom | Condition |
|---|---|---|
| first | Premier prompt | Valider ta première ligne |
| sess10 | Habitué | 10 sessions enregistrées |
| time60 | Une heure au clavier | 60 minutes de frappe active |

**Volume**

| id | Nom | Condition |
|---|---|---|
| l100 | Centurion | 100 lignes validées |
| l500 | Demi-millier | 500 lignes validées |
| l1000 | Marathon | 1 000 lignes validées |
| l5000 | Uptime 99,9 % | 5 000 lignes validées |
| k10k | 10 000 frappes | 10 000 caractères justes |

**Niveaux**

| id | Nom | Condition |
|---|---|---|
| lv4 | Junior Ops | Atteindre le niveau 4 |
| lv7 | Admin sys | Atteindre le niveau 7 |
| lv13 | SRE | Atteindre le niveau 13 |
| lv19 | Kube wizard | Atteindre le niveau 19 |
| lv22 | Root | Atteindre le niveau 22 |

**Vitesse & précision**

| id | Nom | Condition |
|---|---|---|
| w30 | 30 MPM | Session de 5 lignes ou plus à 30 MPM |
| w40 | 40 MPM | Session de 5 lignes ou plus à 40 MPM |
| w60 | 60 MPM | Session de 5 lignes ou plus à 60 MPM |
| w80 | 80 MPM | Session de 5 lignes ou plus à 80 MPM |
| w100 | Mode turbo | Session de 5 lignes ou plus à 100 MPM |
| c50 | Combo 50 | 50 touches justes d'affilée |
| c150 | Flux tendu | 150 touches justes d'affilée |
| acc99 | Tolérance zéro | Session de 10 lignes ou plus à 99 % de précision |
| perfect | Chirurgien | Terminer une leçon sans erreur |
| perfect5 | Bloc opératoire | Terminer 5 leçons sans erreur |

**Packs**

| id | Nom | Condition |
|---|---|---|
| rocky | Rocky solide | Toutes les leçons Rocky Linux |
| kitty | Chat de terminal | Toutes les leçons kitty |
| k8s | Capitaine de cluster | Toutes les leçons Kubernetes |
| git | Historique propre | Toutes les leçons Git |
| podman | Conteneur étanche | Toutes les leçons Podman & Docker |
| bash | Scripteur | Toutes les leçons Bash |
| ansible | Idempotent | Toutes les leçons Ansible |
| proxmox | Hyperviseur | Toutes les leçons Proxmox VE |
| salt | Grain de sel | Toutes les leçons Salt |
| rez | Environnement résolu | Toutes les leçons Rez |
| zsh | Globber | Toutes les leçons zsh |
| ps | Admin Windows | Toutes les leçons PowerShell |
| fr | Belle plume | Toutes les leçons Français |
| poly | Polyglotte | Une leçon finie dans 5 packs |
| global | Pack global | Terminer toutes les leçons de tous les packs |

**Apprentissage**

| id | Nom | Condition |
|---|---|---|
| home | Rangée de repos | Débloquer les 10 premières étapes |
| alpha | Alphabet complet | Atteindre l'étape des majuscules |
| sym | Maître des symboles | Débloquer toutes les étapes |
| learn100 | Mémoire musculaire | 100 lignes en apprentissage |
| altgr | Doigts de pianiste | 200 caractères AltGr / Option justes |
| pipe | Plombier | 100 pipes \| tapés juste |

**Modes de jeu**

| id | Nom | Condition |
|---|---|---|
| mix | Couteau suisse | Terminer un mix de 20 lignes ou plus |
| mix40 | Tout-terrain | Terminer un mix de 40 lignes |
| chrono | Contre la montre | Terminer un défi chrono |
| chrono10 | Sprint | 10 lignes ou plus dans un seul chrono |
| focus | Rééducation | Terminer un défi ciblé |

**Régularité**

| id | Nom | Condition |
|---|---|---|
| s3 | Régulier | 3 jours d'affilée |
| s7 | Increvable | 7 jours d'affilée |
| night | Nuit de rendu | Une session entre 23 h et 5 h |
| weekend | Astreinte du week-end | Une session le samedi ou le dimanche |

Compteurs ajoutés au state pour ces badges : `cnt = {perfect, chrono, mix, alt (caractères AltGr/Option justes), pipe}` et des drapeaux `flags` (acc99, weekend, mix40, chrono10, focus, night, perfect, chrono, mix).

Les badges sont déclaratifs (`{id, name, desc, test(state)}`) pour en ajouter facilement.

---

## 6. Modèle de données

```ts
type PackFile = {
  id: string;            // "rocky"
  name: string;          // "Rocky Linux"
  prompt: string;        // "[ops@rocky9 ~]$"
  lessons: { id: string; title: string; items: { c: string; e?: string }[] }[];
};

type LessonProgress = {
  pos: number;           // index de la prochaine ligne à taper (reprise)
  done: boolean;
  bestWpm: number;
  contentHash?: string;  // hash des items : si le pack change, on recale pos (voir 7)
};

type SessionRecord = {
  id: string;            // uuid
  t: number;             // début (epoch ms)
  lessonId: string;      // ou id du pack pour un chrono, "focus" pour le défi ciblé
  title: string;
  mode: 'lesson' | 'mix' | 'learn' | 'chrono' | 'focus';
  lines: number; ok: number; err: number; ms: number;
  wpm: number; acc: number; xp: number; maxCombo: number;
  from: number; to: number;   // positions de début/fin dans la leçon
  completed: boolean;
};

type State = {
  schemaVersion: 1;
  xp: number;
  totals: { lines: number; ok: number; err: number; ms: number; sessions: number };
  best: { wpm: number; combo: number };
  lessons: Record<string, LessonProgress>;
  history: SessionRecord[];        // les plus récentes d'abord, plafonné (ex. 500)
  days: string[];                  // "YYYY-MM-DD" locales
  miss: Record<string, number>;    // caractère attendu -> nb d'erreurs
  badges: Record<string, number>;  // id -> date d'obtention
  flags: Record<string, boolean>;   // perfect, night, chrono, chrono10, focus, mix, mix40, acc99, weekend
  cnt: { perfect: number; chrono: number; mix: number; alt: number; pipe: number };
  options: { blockOnError: boolean; sound: boolean; showKeyboard: boolean; learnTargetWpm: number; learnLines: number; learnMinAcc: number; learnLineLength: 40 | 60 | 90 | 130; mixLength: 10 | 20 | 40; learnAccents: boolean; learnDigits: boolean };
  layout: 'azerty-pc' | 'azerty-mac' | 'qwerty-us' | 'qwertz-de';
  learn: Record<string /* layoutId */, { n: number; recent: { w: number; a: number }[]; keys: Record<string, { ok: number; err: number }>; lines: number }>;
  mix: { packs: string[]; items: { c: string; e?: string; p: string }[]; pos: number; done: boolean } | null;
  mixSelection: string[];
  ui: { side: 'learn' | 'packs' | 'mix'; pack: string /* id ou 'global' */; current: string /* id de leçon | 'mix' | 'learn' */ };
  pending: SessionRecord | null;   // session en cours, voir 7
  updatedAt: number;
};
```

Prévoir une fonction `migrate(state)` dès v1 (champ `schemaVersion`).

---

## 7. Historique et reprise : règles

1. **Position sauvegardée à chaque ligne validée** : `lessons[id].pos = index suivant`, puis écriture du state. Fermer l'onglet n'importe quand ne perd au plus que la ligne en cours.
2. **Session en cours** : après chaque ligne validée, la session est copiée dans `pending`. Au chargement, si `pending` existe (onglet fermé sans fin propre), elle est finalisée dans `history` puis `pending = null`.
3. **Fin de session** (Échap, fin de leçon, fin de chrono, changement de leçon) : `record()` ajoute l'entrée si au moins une frappe a eu lieu ; met à jour totaux, records, flags, badges.
4. **Mix** : la liste tirée au sort est figée dans `state.mix.items` à la création, avec `pos` sauvegardé à chaque ligne : le mix se reprend comme une leçon. **Apprentissage** : rien à reprendre ligne à ligne (lignes générées), seule l'étape `n` compte ; au chargement on rouvre le dernier exercice (`ui.current`).
5. **Reprise** : ouvrir une leçon reprend à `pos` ; si `pos >= nb de lignes`, on repart de 0. « Recommencer » force 0. L'historique affiche « Reprendre » sur les sessions dont la leçon n'est pas terminée.
6. **Pack modifié** : stocker un hash des items par leçon ; s'il change et que `pos` dépasse la nouvelle longueur, ramener `pos` à la longueur ; sinon garder `pos`.
7. **Synchro v2** : `StorageAdapter` avec `load()`, `save(state)` (débouncé ~1,5 s, une écriture à la fois) ; résolution simple « le plus récent `updatedAt` gagne » au chargement, puis fusion de l'historique par `id` de session pour ne rien perdre entre deux postes.

---

## 8. Format des packs (YAML)

```yaml
id: rocky
name: Rocky Linux
prompt: "[ops@rocky9 ~]$"
lessons:
  - id: rocky-1
    title: Paquets & services
    items:
      - c: sudo dnf update -y
        e: Met à jour tous les paquets du système
      - c: sudo systemctl enable --now chronyd
        e: Active au boot et démarre chronyd
```

Règles de validation au build : ids uniques, 8 à 20 items par leçon, au moins 30 commandes par pack livré dans le dépôt (vérifié par les tests, pas par le schéma, pour qu'un pack en cours d'écriture reste chargeable), pas de tabulation ni de guillemet typographique dans `c`, longueur de `c` ≤ 90 caractères, `e` en français.

Le prototype contient déjà ~120 lignes réparties ainsi (à convertir en YAML) :
- **Proxmox VE** : VM & conteneurs (qm, pct, snapshots, clone de template, migration à chaud) ; Cluster, stockage & sauvegardes (pvecm, pvesm, pvesh, vzdump vers PBS, ha-manager, zpool).
- **Salt** : Ciblage & modules (salt '*', salt-key, grains, cmd.run, pkg, service) ; States & pillars (state.apply, test=True, pillar.get, salt-run, salt-call --local).
- **Rez** (gestion d'environnements/paquets du studio) : Environnements (rez-env avec `--`, `-c`, plages de versions, `--output`/`--input` de contexte .rxt, `--no-local`, `--paths`, rez-context, rez-status) ; Paquets & dépôts (rez-search, rez-view, rez-depends, rez-config, rez-bind, rez-pip) ; Build & release (rez-build -i / -c, rez-test, rez-release -m, rez-cp). Exemples avec maya, houdini, nuke, arnold : à adapter aux paquets réels du studio. Options à revalider sur la version de Rez déployée.
- **zsh** : Globbing & productivité (qualificateurs de glob `(.mh-24)`, `(/om[1,5])`, `(N)`, boucle courte, modificateurs `${f:r}`, flags `${(U)…}`, zmv, alias -g, zstyle, séquences de prompt).
- **Rocky Linux** : Paquets & services (dnf, rpm, systemctl, journalctl) ; Firewall & SELinux (firewall-cmd, semanage, restorecon, setsebool, ausearch) ; Stockage & réseau (lsblk, mount nfs4, lvextend, nmcli, ss, rsync).
- **kitty** : Kittens & remote control (`kitten ssh/icat/diff/themes`, `kitty @ …`, sessions) ; kitty.conf (fonts, layouts, `map …`, include).
- **Kubernetes** : kubectl de base ; Déploiements & maintenance (rollout, cordon/drain, jsonpath) ; Helm.
- **Git** (dont `git lfs track "*.exr"`), **Podman & Docker**, **Bash** (find/du/awk/sed sur /projects), **Ansible**, **PowerShell** (SMB, CIM, robocopy), **Français** (mots courants, vocabulaire studio, phrases avec accents).

Contenu à ajouter en priorité : Deadline/OpenCue (CLI de render farm), `nvidia-smi`, ZFS/TrueNAS, `oc`/k9s, Terraform, PowerShell AD.

---

## 9. Critères d'acceptation

- [ ] Taper `ê` ou `^` sur AZERTY (touches mortes) fonctionne et compte juste.
- [ ] Fermer l'onglet au milieu d'une leçon puis rouvrir : même leçon, même ligne, session précédente visible dans l'historique.
- [ ] Apprentissage : départ avec 2 touches (f j) et pseudo-mots de 2 à 4 lettres tant que < 6 lettres ; N lignes d'affilée à ≥ seuil de précision et ≥ objectif MPM (les 3 réglables) débloquent la suivante ; les lignes ne contiennent que des touches débloquées.
- [ ] Changer de disposition met à jour le clavier virtuel, l'ordre d'apprentissage et garde la progression de chaque disposition.
- [ ] Le clavier virtuel indique la bonne touche + le bon modificateur pour `{`, `|`, `~`, `$`, `@` sur AZERTY PC et Mac.
- [ ] Mix : fermer puis rouvrir reprend le même mix à la même ligne.
- [ ] MPM ne monte pas pendant une pause (temps actif plafonné à 3 s entre frappes).
- [ ] Ajouter un fichier `packs/terraform.yaml` fait apparaître le pack sans changer le code.
- [ ] Un pack invalide fait échouer le build avec un message clair.
- [ ] Export puis import JSON restaure tout (XP, badges, historique, positions).
- [ ] En 1920×1080 et 1366×768, l'écran S'entraîner tient sans défilement de page ; le clavier virtuel grandit avec la hauteur de l'écran.
- [ ] Lisible et utilisable à 360 px de large ; thèmes clair et sombre ; `prefers-reduced-motion` respecté.
- [ ] Tests unitaires du moteur : juste/faux, préfixe faux, bloquer sur erreur, combo/multiplicateur, MPM, niveaux, badges, migration.

---

## 10. Prompt de démarrage pour Claude Code

> Lis `HANDOFF.md` et `prototype.html`. Initialise un projet Vite + TypeScript + Svelte nommé `typeops` avec l'arborescence de la section 2. Commence par `src/engine/` (sans DOM, y compris `layouts.ts` et `learn.ts` des sections 4 bis/4 ter) et ses tests Vitest en reprenant exactement les formules de la section 5, puis le chargement/validation des packs YAML (section 8) en convertissant le contenu du prototype, puis l'UI. Persistance locale via une interface `StorageAdapter` (section 7). Pas de backend pour l'instant.
