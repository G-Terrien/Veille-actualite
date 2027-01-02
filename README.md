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
| scripts/valider-donnees.js | Validation du manifeste et du schéma de chaque fichier de données : node scripts/valider-donnees.js |
| tests/test_coquille.js | Tests automatisés : node tests/test_coquille.js |
| sw.js | Service worker : affichage hors-ligne (réseau d'abord, cache de repli) |
| manifest.webmanifest, icon.svg | Manifeste PWA : page installable sur l'écran d'accueil d'un téléphone |
| veille.xml | Flux Atom du jour (articles du dernier fichier de données), régénéré automatiquement à chaque commit touchant data/ |
| scripts/generer-rss.js | Génération du flux Atom : node scripts/generer-rss.js |
| scripts/verifier-flux.js | Vérification de fraîcheur du flux Atom (utilisée par le garde-fou) : node scripts/verifier-flux.js |
| .github/workflows/ | veille quotidienne (cron 4 h 15 UTC, script action/veille.py, un seul commit avec les trois fichiers), CI (tests de la page et du workflow + validation à chaque push), flux Atom régénéré à chaque commit de données, garde-fou quotidien (issue si aucun commit du jour ou flux périmé, 12 h 23 heure de Paris en hiver, minute creuse), audit hebdomadaire (empreinte de la page publiée + Lighthouse) |
| action/ | Script Python de la veille exécuté chaque matin par le workflow GitHub Actions « Veille quotidienne » : recherche web et résumés via l'API Mistral (clé dans un secret GitHub, jamais dans le dépôt), détection de nouveautés, validation, écriture des trois fichiers |
| workflow/ | Implémentation prête mais **non déployée** de la veille en workflow Mistral (bloquée : les déploiements gérés exigent le pay-as-you-go) ; conservée comme modèle |
| tests/test_workflow.py | Tests de la logique pure du workflow : python3 tests/test_workflow.py |
| tests/test_action.py | Tests de la logique pure du script GitHub Actions : python3 tests/test_action.py |
| robots.txt | Anti-indexation |

## Fonctionnement quotidien

1. Le workflow GitHub Actions « Veille quotidienne » (cron 4 h 15 UTC, soit 5 h 15 à Paris en hiver et 6 h 15 en été) exécute action/veille.py : recherche des actualités (dix thèmes + veille pédagogique) via l'API Mistral, détection des nouveautés via etat.txt, écriture de data/veille-AAAA-MM-JJ.json, du manifeste et de l'état en **un seul commit**. La procédure fonctionnelle de référence est documentée dans docs/tache-quotidienne.md.
   La tâche planifiée Vibe d'origine est supprimée par le propriétaire après la première exécution validée du workflow (bascule directe).
2. La page charge le manifeste puis les fichiers de données, marque les articles du dernier jour (bordure rouge, badges sur les onglets), plafonne chaque onglet à dix articles.
3. Chaque commit quotidien constitue une archive dans l'historique Git.

## Fonctionnalités de la page

Onglets (À la une, actualités, sport, proximité, veille pédagogique), recherche, filtre par source, thème clair/sombre mémorisé, taille de police ajustable, articles « lus » et « Marquer l'onglet comme lu », marqueur « nouveau depuis la dernière visite » (point rouge sur les articles publiés depuis la consultation précédente), « À lire plus tard » (avec export JSON téléchargeable), rappels personnels, synthèse vocale du résumé du jour, échéances à venir (exportables en calendrier .ics), météo, alerte d'obsolescence (plus de 26 heures sans mise à jour), diagnostic de chargement (un fichier du manifeste manquant est nommément signalé), mode hors-ligne via service worker, installation sur écran d'accueil (PWA), dédoublonnage entre onglets, adaptation mobile, feuille de style d'impression.

## Politique de conservation

Le manifeste garde au maximum 15 fichiers de données : `data/base.json` en tête, puis les fichiers quotidiens. À chaque rotation, le fichier quotidien le plus ancien est **supprimé du dépôt** — aucune archive intermédiaire n'est conservée dans `data/`. L'archive durable reste l'historique Git : chaque commit quotidien conserve le fichier du jour correspondant.

## Diffusion et audit

- **Flux Atom** : `veille.xml` à la racine, contenant les articles du jour ; l'ajouter à un agrégateur de flux pour suivre la veille hors de la page. Régénéré automatiquement par le workflow « Flux Atom » **à chaque commit touchant `data/`** (indépendant du planificateur GitHub, donc toujours synchrone avec la veille), commité automatiquement — la tâche de veille n'est pas concernée.
- **Audit hebdomadaire** (lundi, workflow « Audit hebdomadaire ») : vérifie que la page publiée sur GitHub Pages est identique à l'octet près à `index.html` du dépôt (empreinte SHA-256), puis note la page avec Lighthouse (performance ≥ 0,85, accessibilité et bonnes pratiques ≥ 0,9 ; seuils dans `.github/lighthouse-budget.json`).

## Si la veille n'a pas tourné

Le workflow « Garde-fou veille quotidienne » ouvre automatiquement une issue si aucun commit n'est fait un jour donné. Pour rattraper un jour manquant :

1. Créer le fichier du jour `data/veille-AAAA-MM-JJ.json` au format normal (voir docs/tache-quotidienne.md) ; en l'absence de nouveauté, un fichier minimal suffit : `maj` et `titre` à jour, `aLaUne` et `veillePedagogique` vides, dix onglets vides, `echeances` et `meteo` de la veille.
2. L'ajouter en fin de tableau `fichiers` dans `data/manifest.json` (base en tête, maximum 15 entrées ; supprimer le plus ancien si besoin).
3. Vérifier : `node scripts/valider-donnees.js` puis `node tests/test_coquille.js`.
4. Commiter et pousser sur `main`.

## Tests

```bash
node tests/test_coquille.js
python3 tests/test_workflow.py
python3 tests/test_action.py
node scripts/valider-donnees.js
```

Trente-quatre vérifications : rendu des données (attendus calculés depuis les fichiers de données, donc robustes à la mise à jour quotidienne), badges, recherche, filtre par source, export « À lire plus tard », marqueur de visite, marquage en bloc, export .ics des échéances, thème, police, rappels, synthèse vocale, gestion d'erreur de chargement, diagnostic de fichier manquant, rotation du manifeste à 16 fichiers, service worker, manifeste PWA, flux Atom complet.

## Historique

- 2026-12-19 : première version sur Google Drive, dix onglets, mise à jour quotidienne par tâche planifiée à 7 h 30.
- 2026-12-19 au 2026-12-30 : enrichissements progressifs (recherche, badges, rappels, météo, synthèse vocale, dédoublonnage, archivage hebdomadaire, passage à 6 h 30).
- 2026-12-31 : migration vers GitHub Pages, puis passage à l'architecture pilotée par données ; Google Drive retiré de la chaîne ; chaque matin devient un commit Git.
- 2026-12-31 (suite) : tests rendus robustes à la donnée du jour ; filtre par source, export « À lire plus tard », diagnostic de chargement, mode hors-ligne (service worker) ; validation de schéma des données, CI et garde-fou quotidien sur GitHub Actions ; politique de conservation documentée (suppression après rotation, historique Git comme archive).
- 2026-12-31 (vague 2) : marqueur « nouveau depuis la dernière visite », « Marquer l'onglet comme lu », export des échéances en .ics, installation sur écran d'accueil (manifeste PWA + icône), flux Atom quotidien généré par workflow, audit hebdomadaire (empreinte de la page publiée + Lighthouse).
- 2027 (vague 3) : implémentation de la veille en workflow Mistral (`workflow/`, planifié pour un déploiement à 6 h 30 Europe/Paris) ; le déploiement est différé faute de pay-as-you-go, la tâche planifiée Vibe reste active et le code est conservé comme modèle.
- 2027 (vague 4) : la veille passe sur GitHub Actions (`action/veille.py` + workflow « Veille quotidienne », cron 4 h 15 UTC, un seul commit) : horloge fiable, journaux publics, seul secret requis MISTRAL_API_KEY ; bascule directe après première exécution validée, suppression de la tâche Vibe.
