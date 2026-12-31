# Veille-actualite

Page de veille informationnelle quotidienne, publiée sur GitHub Pages :
https://g-terrien.github.io/Veille-actualite/

## Architecture

La page est une coquille statique pilotée par données :

| Fichier | Rôle |
|---|---|
| index.html | Page « coquille » : charte graphique, onglets, outils ; charge les données et assemble l'affichage dans le navigateur |
| data/manifest.json | Liste des fichiers de données à charger (base puis un fichier par jour, 15 maximum) |
| data/base.json | Données initiales (historique au 31/12/2026) |
| data/veille-AAAA-MM-JJ.json | Fichier du jour, écrit chaque matin par la tâche planifiée (nouveautés uniquement) |
| etat.txt | Mémoire des articles déjà relevés (détection des nouveautés) |
| scripts/migrer.js | Script de migration unique (page statique vers données), conservé pour mémoire |
| tests/test_coquille.js | Tests automatisés : node tests/test_coquille.js |
| robots.txt | Anti-indexation |

## Fonctionnement quotidien

1. 6 h 30 (heure de Paris) : une tâche planifiée recherche les actualités (dix thèmes + veille pédagogique), détecte les nouveautés via etat.txt, écrit data/veille-AAAA-MM-JJ.json, met à jour le manifeste et l'état. La procédure complète est documentée dans docs/tache-quotidienne.md.
2. La page charge le manifeste puis les fichiers de données, marque les articles du dernier jour (bordure rouge, badges sur les onglets), plafonne chaque onglet à dix articles.
3. Chaque commit quotidien constitue une archive dans l'historique Git.

## Fonctionnalités de la page

Onglets (À la une, actualités, sport, proximité, veille pédagogique), recherche, thème clair/sombre mémorisé, taille de police ajustable, articles « lus », « À lire plus tard », rappels personnels, synthèse vocale du résumé du jour, échéances à venir, météo, alerte d'obsolescence (plus de 26 heures sans mise à jour), dédoublonnage entre onglets, adaptation mobile, feuille de style d'impression.

## Tests

```bash
node tests/test_coquille.js
```

Dix-neuf vérifications : rendu des données, badges, recherche, thème, police, rappels, synthèse vocale, gestion d'erreur de chargement.

## Historique

- 2026-12-19 : première version sur Google Drive, dix onglets, mise à jour quotidienne par tâche planifiée à 7 h 30.
- 2026-12-19 au 2026-12-30 : enrichissements progressifs (recherche, badges, rappels, météo, synthèse vocale, dédoublonnage, archivage hebdomadaire, passage à 6 h 30).
- 2026-12-31 : migration vers GitHub Pages, puis passage à l'architecture pilotée par données ; Google Drive retiré de la chaîne ; chaque matin devient un commit Git.
