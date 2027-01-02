# AGENTS.md — Contexte du projet Veille-actualite

Ce fichier s'adresse à tout agent (session de code, tâche planifiée) travaillant sur ce dépôt.
Il résume le système et énonce les règles de vigilance à respecter sans exception.

## Le système en bref

- Page de veille informationnelle quotidienne publiée sur GitHub Pages :
  https://g-terrien.github.io/Veille-actualite/
- Architecture « coquille » : `index.html` statique, pilotée par des fichiers de données
  (`data/base.json` + un `data/veille-AAAA-MM-JJ.json` par jour, listés dans `data/manifest.json`,
  plafonnés à 15 fichiers, un plafond de dix articles par onglet à l'affichage).
- `etat.txt` mémorise les articles déjà relevés (détection des nouveautés).
- Chaque matin à 6 h 30 (heure de Paris), une tâche planifiée externe écrit le fichier du jour,
  met à jour le manifeste et l'état, puis commite. La procédure complète est dans
  `docs/tache-quotidienne.md` ; la version active vit dans la tâche planifiée elle-même.
- Tests : `node tests/test_coquille.js` (dix-neuf vérifications). À exécuter après toute
  modification de `index.html` ou du format des données.
- Historique détaillé et architecture complète : `README.md`.

## Règles de vigilance

1. **Ne jamais faire transiter le contenu de la page par l'IA.** La page est assemblée dans
   le navigateur à partir des fichiers de données ; aucun contenu de la page ne doit passer
   par un modèle de langage pour être réécrit, résumé ou « amélioré ».
2. **Ne jamais supprimer ni désactiver le workflow GitHub Actions « Veille quotidienne »**
   (`.github/workflows/veille.yml`, cron 4 h 15 UTC) ni son schedule. Il tourne indépendamment
   de toute session de code ; aucun travail ici ne doit le modifier sans accord explicite du
   propriétaire. Le dossier `workflow/` est une implémentation prête non déployée : elle ne
   remplace pas le workflow actif. Jusqu'à la bascule validée, la tâche planifiée Vibe
   (6 h 30) reste la source du fichier du jour.
3. **Ne jamais afficher, committer ni journaliser la clé d'API Mistral** : le secret
   `MISTRAL_API_KEY` vit uniquement dans les secrets GitHub du dépôt et est référencé par
   `${{ secrets.MISTRAL_API_KEY }}` dans le workflow ; le script la lit dans son environnement.
4. **Expurger les données personnelles du dépôt public.** Ce dépôt est public : ne jamais
   y écrire d'adresse électronique, de coordonnée privée ou de donnée personnelle.
   Les références publiées (README, docs) sont volontairement expurgées.
5. **Limiter les modifications de la tâche quotidienne** aux seuls fichiers
   `data/veille-AAAA-MM-JJ.json`, `data/manifest.json` et `etat.txt`. Ne jamais modifier
   `index.html`, `data/base.json`, `scripts/` ou `robots.txt` lors de la veille.
6. **Ne pas utiliser Google Drive** ni aucun autre service de fichiers : le dépôt Git est la
   source de vérité.
7. **Le JSON doit être strictement valide** : pas de commentaire, pas de virgule superflue,
   guillemets échappés ; vérifier la validité avant chaque envoi
   (`node scripts/valider-donnees.js` et `node tests/test_coquille.js`).
8. **Conservation** : le manifeste garde au maximum 15 fichiers ; après rotation, le fichier
   quotidien le plus ancien est supprimé du dépôt (aucune archive dans `data/`). L'archive
   durable est l'historique Git.
9. **Fichiers générés par workflows** : `veille.xml` (flux Atom) est produit par
   `scripts/generer-rss.js` dans le workflow « Flux Atom » — ni la tâche de veille
   ni une session de code ne le modifie à la main.
