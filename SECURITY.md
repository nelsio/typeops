# Sécurité

## Ce qui est concerné

TypeOps est une application web statique : pas de serveur applicatif, pas de compte, aucune donnée envoyée. La progression est stockée dans le navigateur (IndexedDB, repli localStorage) et peut être exportée ou importée en JSON. Les packs YAML sont lus au build, pas à l'exécution.

Failles plausibles dans ce contexte :

- un fichier de sauvegarde JSON importé qui provoque une injection de contenu (XSS) ou corrompt l'état ;
- un pack YAML qui contourne la validation du build ;
- une dépendance npm compromise.

Les commandes affichées dans les packs ne sont jamais exécutées : leur contenu n'est pas une faille en soi.

## Versions corrigées

Seule la **dernière version** reçoit les correctifs.

| Version | Corrigée |
|---|---|
| Dernière release | Oui |
| Versions antérieures | Non |

## Signaler une faille

Ne pas ouvrir d'issue publique. Utiliser le signalement privé de GitHub : onglet **Security** du dépôt, bouton **« Report a vulnerability »**.

Indiquer la version, le navigateur, les étapes pour reproduire et, si besoin, un fichier d'exemple **sans données personnelles**.
