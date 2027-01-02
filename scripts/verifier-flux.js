// Vérification de fraîcheur du flux Atom : veille.xml doit couvrir le dernier
// fichier de données du manifeste. Sort avec un message d'erreur sinon.
// Usage : node scripts/verifier-flux.js
const fs = require('fs');

const RACINE = __dirname + '/..';

function majIsoDepuisMaj(s) {
  const m = String(s || '').match(/(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/);
  if (!m) { return null; }
  return new Date(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10), parseInt(m[4], 10), parseInt(m[5], 10));
}

const manifest = JSON.parse(fs.readFileSync(RACINE + '/data/manifest.json', 'utf8'));
const dernierFichier = (manifest.fichiers || []).filter(f => f !== 'data/base.json').pop();
if (!dernierFichier) {
  console.error('Aucun fichier de données dans le manifeste.');
  process.exit(1);
}
const dernier = JSON.parse(fs.readFileSync(RACINE + '/' + dernierFichier, 'utf8'));
const majFichier = majIsoDepuisMaj(dernier.maj);

const flux = fs.readFileSync(RACINE + '/veille.xml', 'utf8');
const mUpdated = flux.match(/<updated>([^<]+)<\/updated>/);
if (!mUpdated) {
  console.error('veille.xml ne contient pas de date <updated>.');
  process.exit(1);
}
const majFlux = new Date(mUpdated[1]);

const memeJour = majFichier && majFlux && majFichier.getFullYear() === majFlux.getFullYear() &&
  majFichier.getMonth() === majFlux.getMonth() && majFichier.getDate() === majFlux.getDate();

if (!memeJour) {
  console.error(
    'Flux Atom périmé : veille.xml couvre le ' + majFlux.toLocaleDateString('fr-FR') +
    ' alors que les données du jour sont du ' + (majFichier ? majFichier.toLocaleDateString('fr-FR') : '?') +
    ' (' + dernierFichier + '). Le workflow « Flux Atom » n\'a probablement pas régénéré le flux après le commit de la veille.'
  );
  process.exit(1);
}

const nbEntrees = (flux.match(/<entry>/g) || []).length;
console.log('OK - flux Atom à jour (' + majFlux.toLocaleDateString('fr-FR') + ', ' + nbEntrees + ' entrées).');
