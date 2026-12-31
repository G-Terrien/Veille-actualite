// Validation des fichiers de données de la page de veille.
// Usage : node scripts/valider-donnees.js
// Vérifie le manifeste et le schéma de chaque fichier de données ; code de sortie 1 en cas d'erreur.
const fs = require('fs');
const path = require('path');

const RACINE = path.join(__dirname, '..');
const ONGLETS = ['tab-general', 'tab-education', 'tab-maths', 'tab-orientation', 'tab-om', 'tab-foot', 'tab-sportfr', 'tab-insolite', 'tab-syndicat', 'tab-local'];
const RE_MAJ = /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/;
const RE_DATE_FICHIER = /^data\/veille-\d{4}-\d{2}-\d{2}\.json$/;

let erreurs = 0;
const ko = (msg) => { console.error('ERREUR - ' + msg); erreurs++; };

let manifest = null;
try {
  manifest = JSON.parse(fs.readFileSync(path.join(RACINE, 'data/manifest.json'), 'utf8'));
} catch (e) {
  ko('data/manifest.json illisible ou JSON invalide : ' + e.message);
  console.error('\n' + erreurs + ' erreur(s).');
  process.exit(1);
}
const fichiers = manifest && Array.isArray(manifest.fichiers) ? manifest.fichiers : null;
if (!fichiers || fichiers.length === 0) { ko('manifeste : clé « fichiers » absente ou vide'); }
else {
  if (fichiers[0] !== 'data/base.json') { ko('manifeste : data/base.json doit rester en tête, trouvé « ' + fichiers[0] + ' »'); }
  if (fichiers.length > 15) { ko('manifeste : ' + fichiers.length + ' fichiers (maximum 15)'); }
  for (let i = 1; i < fichiers.length; i++) {
    if (!RE_DATE_FICHIER.test(fichiers[i])) { ko('manifeste : nom de fichier inattendu « ' + fichiers[i] + ' »'); }
    if (fichiers.indexOf(fichiers[i]) !== i) { ko('manifeste : doublon « ' + fichiers[i] + ' »'); }
  }
}

if (fichiers) {
  for (const f of fichiers) {
    const plein = path.join(RACINE, f);
    if (!fs.existsSync(plein)) { ko(f + ' : fichier absent du dépôt'); continue; }
    let d = null;
    try {
      d = JSON.parse(fs.readFileSync(plein, 'utf8'));
    } catch (e) {
      ko(f + ' : JSON invalide (' + e.message + ')');
      continue;
    }
    const p = (msg) => ko(f + ' : ' + msg);
    if (typeof d.maj !== 'string' || !RE_MAJ.test(d.maj)) { p('« maj » absent ou mal formatté (attendu JJ/MM/AAAA HH:MM)'); }
    if (typeof d.titre !== 'string' || !d.titre.trim()) { p('« titre » absent ou vide'); }
    if (typeof d.aLaUne !== 'string') { p('« aLaUne » doit être une chaîne (éventuellement vide)'); }
    if (!Array.isArray(d.echeances) || d.echeances.some(x => typeof x !== 'string' || !x.startsWith('<li'))) { p('« echeances » doit être un tableau de chaînes <li>…</li>'); }
    if (!Array.isArray(d.meteo) || d.meteo.some(x => typeof x !== 'string' || !x.startsWith('<li'))) { p('« meteo » doit être un tableau de chaînes <li>…</li>'); }
    if (typeof d.veillePedagogique !== 'string') { p('« veillePedagogique » doit être une chaîne (éventuellement vide)'); }
    if (!d.onglets || typeof d.onglets !== 'object') { p('« onglets » absent'); }
    else {
      for (const o of ONGLETS) {
        const og = d.onglets[o];
        if (!og || typeof og !== 'object') { p('onglet « ' + o + ' » manquant'); continue; }
        if (!Array.isArray(og.articles)) { p('onglet « ' + o + ' » : « articles » doit être un tableau'); }
        else {
          og.articles.forEach((a, k) => {
            const prefix = 'onglet « ' + o + ' », article ' + (k + 1);
            for (const champ of ['titre', 'resume', 'source']) {
              if (typeof a[champ] !== 'string' || !a[champ].trim()) { p(prefix + ' : champ « ' + champ + ' » absent ou vide'); }
            }
            if (typeof a.url !== 'string' || !/^https:\/\//.test(a.url)) { p(prefix + ' : « url » absente ou non https'); }
          });
        }
        if (!Array.isArray(og.renvois) || og.renvois.some(x => typeof x !== 'string')) { p('onglet « ' + o + ' » : « renvois » doit être un tableau de chaînes'); }
      }
    }
  }
}

if (erreurs === 0) {
  console.log('OK - manifeste et fichiers de données valides (' + (fichiers ? fichiers.length : 0) + ' fichier(s)).');
  process.exit(0);
}
console.error('\n' + erreurs + ' erreur(s).');
process.exit(1);
