// Génération du flux Atom (veille.xml) à partir des fichiers de données.
// Usage : node scripts/generer-rss.js
// Écrit veille.xml à la racine : les articles du dernier fichier de données deviennent les entrées du jour.
const fs = require('fs');
const path = require('path');

const RACINE = path.join(__dirname, '..');
const ONGLETS_ORDRE = ['tab-general', 'tab-education', 'tab-maths', 'tab-orientation', 'tab-om', 'tab-foot', 'tab-sportfr', 'tab-insolite', 'tab-syndicat', 'tab-local'];
const ONGLETS_NOMS = {
  'tab-general': 'Actualités générales', 'tab-education': 'Éducation nationale', 'tab-maths': 'Mathématiques et sciences',
  'tab-orientation': 'Orientation post-bac', 'tab-om': 'OM', 'tab-foot': 'Football européen', 'tab-sportfr': 'Sport français international',
  'tab-insolite': 'Insolite', 'tab-syndicat': 'Vie syndicale', 'tab-local': 'Nantes et Carquefou'
};
const BASE_URL = 'https://g-terrien.github.io/Veille-actualite/';

const echapper = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const sansTags = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const isoFromDateMaj = s => {
  const m = String(s || '').match(/(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})/);
  if (!m) { return new Date().toISOString(); }
  return new Date(parseInt(m[3], 10), parseInt(m[2], 10) - 1, parseInt(m[1], 10), parseInt(m[4], 10), parseInt(m[5], 10) + 60, 0).toISOString();
};

const manifest = JSON.parse(fs.readFileSync(path.join(RACINE, 'data/manifest.json'), 'utf8'));
const fichiers = (manifest.fichiers || []).slice(-15);
const donnees = fichiers.map(f => JSON.parse(fs.readFileSync(path.join(RACINE, f), 'utf8')));
const dernier = donnees[donnees.length - 1];
const maj = isoFromDateMaj(dernier.maj);
const idJour = String(dernier.maj || '').replace(/[^\d]/g, '');

const entrees = [];
for (const id of ONGLETS_ORDRE) {
  const og = (dernier.onglets && dernier.onglets[id]) ? dernier.onglets[id] : { articles: [] };
  for (const a of (og.articles || [])) {
    entrees.push(
      '  <entry>\n' +
      '    <title>' + echapper((ONGLETS_NOMS[id] ? ONGLETS_NOMS[id] + ' — ' : '') + a.titre) + '</title>\n' +
      '    <id>' + echapper(BASE_URL + '#' + idJour + '-' + entrees.length) + '</id>\n' +
      '    <link href="' + echapper(a.url) + '"/>\n' +
      '    <updated>' + maj + '</updated>\n' +
      '    <summary>' + echapper(sansTags(a.resume)) + '</summary>\n' +
      '    <author><name>' + echapper(String(a.source || '').split(' — ')[0]) + '</name></author>\n' +
      '  </entry>'
    );
  }
}

const atom =
  '<?xml version="1.0" encoding="utf-8"?>\n' +
  '<feed xmlns="http://www.w3.org/2005/Atom">\n' +
  '  <title>Veille informationnelle — G. Terrien</title>\n' +
  '  <id>' + BASE_URL + '</id>\n' +
  '  <link href="' + BASE_URL + '"/>\n' +
  '  <link rel="self" href="' + BASE_URL + 'veille.xml"/>\n' +
  '  <updated>' + maj + '</updated>\n' +
  '  <author><name>G. Terrien</name></author>\n' +
  entrees.join('\n') + '\n' +
  '</feed>\n';

fs.writeFileSync(path.join(RACINE, 'veille.xml'), atom);
console.log('OK - veille.xml généré (' + entrees.length + ' entrée(s), mise à jour ' + maj + ').');
