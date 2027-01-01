// Harnais de tests de la page pilotée par données (index.html + data/)
// Usage : node tests/test_coquille.js
const fs = require('fs');
const vm = require('vm');

const PAGE = __dirname + '/../index.html';
const DATA = __dirname + '/../data';
const html = fs.readFileSync(PAGE, 'utf8');

const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
if (!scriptMatch) { console.error('ECHEC: script introuvable'); process.exit(1); }
const script = scriptMatch[1];
const htmlSansScript = html.replace(/<script>[\s\S]*?<\/script>/, '<script></script>');

const VOID = new Set(['meta','link','br','input','img','hr','path','source','col','area','base','wbr']);
class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.attributes = {};
    this.children = [];
    this.style = {};
    this._listeners = {};
    this.parentNode = null;
  }
  get classList() {
    const self = this;
    const list = () => (this.attributes['class'] || '').split(/\s+/).filter(Boolean);
    return {
      add: c => { if (!list().includes(c)) self.setAttribute('class', list().concat(c).join(' ')); },
      remove: c => self.setAttribute('class', list().filter(x => x !== c).join(' ')),
      contains: c => list().includes(c),
      toggle: (c, force) => {
        const has = list().includes(c);
        const want = force === undefined ? !has : !!force;
        if (want && !has) self.setAttribute('class', list().concat(c).join(' '));
        if (!want && has) self.setAttribute('class', list().filter(x => x !== c).join(' '));
        return want;
      }
    };
  }
  getAttribute(n) { return n in this.attributes ? this.attributes[n] : null; }
  setAttribute(n, v) { this.attributes[n] = String(v); }
  get href() { return this.attributes['href'] || ''; }
  appendChild(c) { if (c instanceof El) { c.parentNode = this; } this.children.push(c); return c; }
  removeChild(c) { const i = this.children.indexOf(c); if (i !== -1) { this.children.splice(i, 1); } if (c instanceof El) { c.parentNode = null; } return c; }
  addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); }
  click() { (this._listeners['click'] || []).forEach(f => f({ target: this })); }
  focus() {}
  get textContent() {
    let s = '';
    for (const c of this.children) { s += (c instanceof El) ? c.textContent : String(c); }
    return s;
  }
  set textContent(v) { this.children = [String(v)]; }
  set innerHTML(v) {
    this.children = [];
    if (v) {
      const frag = parse('<div>' + v + '</div>');
      const cont = frag.children[0];
      const enfants = Array.prototype.slice.call(cont.children);
      for (const e of enfants) { this.appendChild(e); }
    }
  }
  matchesSel(sel) {
    const m = sel.match(/^([a-zA-Z][a-zA-Z0-9]*)?(#[a-zA-Z0-9_-]+)?((?:\.[a-zA-Z0-9_-]+)*)((?:\[[^\]]+\])?)$/);
    if (!m) return false;
    if (m[1] && this.tagName !== m[1].toUpperCase()) return false;
    if (m[2] && this.getAttribute('id') !== m[2].slice(1)) return false;
    const classes = (m[3] || '').split('.').filter(Boolean);
    const have = (this.attributes['class'] || '').split(/\s+/);
    for (const c of classes) { if (!have.includes(c)) return false; }
    if (m[4]) {
      const am = m[4].match(/^\[([a-zA-Z-]+)="([^"]*)"\]$/);
      if (am && this.getAttribute(am[1]) !== am[2]) return false;
    }
    return true;
  }
  matchesFull(sel) {
    const parts = sel.trim().split(/\s+/);
    let node = this;
    for (let i = parts.length - 1; i >= 0; i--) {
      if (i === parts.length - 1) {
        if (!node.matchesSel(parts[i])) return false;
      } else {
        let p = node.parentNode;
        while (p && !(p instanceof El && p.matchesSel(parts[i]))) { p = p.parentNode; }
        if (!p) return false;
        node = p;
      }
    }
    return true;
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = n => { for (const c of n.children) { if (c instanceof El) { if (c.matchesFull(sel)) out.push(c); walk(c); } } };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
function parse(src) {
  const root = new El('html');
  const stack = [root];
  const tokens = src.replace(/<!--[\s\S]*?-->/g, '').match(/<[^>]+>|[^<]+/g) || [];
  for (const tok of tokens) {
    if (!tok.startsWith('<')) {
      if (tok.trim()) { const top = stack[stack.length - 1]; top.children.push(tok); }
      continue;
    }
    if (tok.startsWith('<!')) { continue; }
    if (tok.startsWith('</')) {
      const tag = tok.match(/<\/([a-zA-Z][a-zA-Z0-9]*)/)[1].toUpperCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName === tag) { stack.length = i; break; }
      }
      continue;
    }
    const tagM = tok.match(/<([a-zA-Z][a-zA-Z0-9]*)/);
    const el = new El(tagM[1]);
    const attrRe = /([a-zA-Z-]+)="([^"]*)"/g;
    let am;
    while ((am = attrRe.exec(tok))) { el.attributes[am[1]] = am[2]; }
    stack[stack.length - 1].appendChild(el);
    if (!tok.endsWith('/>') && !VOID.has(el.tagName.toLowerCase())) { stack.push(el); }
  }
  return root;
}
const root = parse(htmlSansScript);

function makeEnv(storage, racine) {
  const docRoot = racine || root;
  const doc = {
    documentElement: docRoot,
    _listeners: {},
    addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); },
    getElementById(id) { return docRoot.querySelectorAll('#' + id)[0] || null; },
    querySelector(sel) { return docRoot.querySelector(sel); },
    querySelectorAll(sel) { return docRoot.querySelectorAll(sel); },
    createElement(tag) { return new El(tag); },
    createTextNode(t) { return String(t); }
  };
  Object.defineProperty(doc, 'body', { get: () => docRoot.querySelectorAll('body')[0] });
  const win = {
    matchMedia: () => ({ matches: false }),
    addEventListener: () => {},
    scrollTo: () => {},
    scrollY: 0
  };
  const fetchStub = (url) => {
    const chemin = DATA + '/' + String(url).replace(/^data\//, '');
    if (!fs.existsSync(chemin)) { return Promise.resolve({ ok: false, json: () => Promise.resolve({}) }); }
    return Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(fs.readFileSync(chemin, 'utf8'))) });
  };
  return { document: doc, window: win, localStorage: storage, console, setTimeout, clearTimeout, fetch: fetchStub };
}

const storage = { _d: {}, getItem(k) { return k in this._d ? this._d[k] : null; }, setItem(k, v) { this._d[k] = String(v); }, removeItem(k) { delete this._d[k]; } };
const env = makeEnv(storage);
const ctx = vm.createContext(env);
vm.runInContext(script, ctx, { timeout: 10000 });

let ok = 0, ko = 0;
const check = (label, cond) => { console.log((cond ? 'OK   ' : 'ECHEC') + ' - ' + label); cond ? ok++ : ko++; };

(async () => {
  await new Promise(r => setTimeout(r, 300));

  // Attendus calculés depuis les fichiers de données (robustes à la mise à jour quotidienne)
  const manifestChemin = DATA + '/manifest.json';
  const manifestData = JSON.parse(fs.readFileSync(manifestChemin, 'utf8'));
  const fichiersM = manifestData.fichiers || [];
  const fichiersCharges = fichiersM.map(f => JSON.parse(fs.readFileSync(DATA + '/' + f.replace(/^data\//, ''), 'utf8')));
  const dernier = fichiersCharges[fichiersCharges.length - 1];
  const ONGLETS_LISTE = ['tab-general','tab-education','tab-maths','tab-orientation','tab-om','tab-foot','tab-sportfr','tab-insolite','tab-syndicat','tab-local'];
  const sansTags = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  const ongletDernier = id => (dernier.onglets && dernier.onglets[id]) ? dernier.onglets[id] : { articles: [], renvois: [] };

  check('majline renseignée', env.document.getElementById('majTexte').textContent.indexOf(dernier.maj) !== -1);
  check('titre « À la une » renseigné', env.document.getElementById('laluneTitre').textContent === (dernier.titre || 'À la une'));
  const texteAlune = sansTags(dernier.aLaUne).replace(/\s+/g, '');
  const extraitAlune = texteAlune.slice(0, 12);
  const contenuAlune = sansTags(env.document.getElementById('laluneContenu').textContent).replace(/\s+/g, '');
  check('contenu À la une chargé', extraitAlune ? contenuAlune.indexOf(extraitAlune) !== -1 : contenuAlune === '');
  check('échéances chargées', env.document.querySelectorAll('#echeancesListe li').length === (dernier.echeances || []).length);
  check('lignes météo chargées', env.document.querySelectorAll('#meteoListe li').length === (dernier.meteo || []).length);
  const texteVp = sansTags(dernier.veillePedagogique).slice(0, 20);
  const contenuVp = sansTags(env.document.getElementById('vpContenu').textContent);
  check('veille pédagogique chargée', texteVp ? contenuVp.indexOf(texteVp) !== -1 : contenuVp === '');

  let articlesOk = true, nouveauOk = true, badgeOk = true, renvoisAttendus = 0, totalAttendu = 0;
  for (const id of ONGLETS_LISTE) {
    let nbTotal = 0, nbRenvois = 0;
    for (let i = 0; i < fichiersCharges.length; i++) {
      const og = (fichiersCharges[i].onglets && fichiersCharges[i].onglets[id]) ? fichiersCharges[i].onglets[id] : { articles: [], renvois: [] };
      nbTotal += (og.articles || []).length;
      nbRenvois += (og.renvois || []).length;
    }
    const nbDernier = (ongletDernier(id).articles || []).length;
    const attendu = Math.min(10, nbTotal);
    totalAttendu += attendu;
    renvoisAttendus += nbRenvois;
    const sec = env.document.getElementById(id);
    const arts = sec.querySelectorAll('article');
    if (arts.length !== attendu) { articlesOk = false; }
    if (sec.querySelectorAll('article.nouveau').length !== Math.min(nbDernier, 10)) { nouveauOk = false; }
    const btn = env.document.querySelector('nav.tabs button[data-tab="' + id + '"]');
    const badge = btn.querySelector('.badge');
    if (nbDernier > 0) { if (!badge || badge.textContent !== String(nbDernier)) { badgeOk = false; } }
    else if (badge) { badgeOk = false; }
  }
  check(totalAttendu + ' articles répartis dans les 10 onglets', articlesOk);
  check('tous les articles du fichier le plus récent marqués « nouveau »', nouveauOk);
  check('badges cohérents sur les boutons d’onglets', badgeOk);
  check('renvois de dédoublonnage rendus (' + renvoisAttendus + ')', env.document.querySelectorAll('p.renvoi').length === renvoisAttendus);

  let maxBadge = 0, idxMax = -1;
  for (let i = 0; i < ONGLETS_LISTE.length; i++) {
    const n = (ongletDernier(ONGLETS_LISTE[i]).articles || []).length;
    if (n > maxBadge) { maxBadge = n; idxMax = i; }
  }
  const ongletAttendu = (maxBadge > 0) ? ONGLETS_LISTE[idxMax] : 'tab-lalune';
  const visible = env.document.querySelectorAll('section.tab').filter(s => s.classList.contains('visible'));
  check('ouverture intelligente sur l’onglet le plus fourni', visible.length === 1 && visible[0].getAttribute('id') === ongletAttendu);

  check('boutons « À lire plus tard » injectés', env.document.querySelectorAll('button.etoile').length >= Math.min(totalAttendu, 10));

  let motRecherche = '';
  chercher: for (const id of ONGLETS_LISTE) {
    const arts = ongletDernier(id).articles || [];
    for (const a of arts) {
      const mots = String(a.titre).split(/\s+/).filter(m => m.length >= 6 && /^[A-Za-zÀ-ÿ'’0-9-]+$/.test(m));
      if (mots.length) { motRecherche = mots[0]; break chercher; }
    }
  }
  if (!motRecherche) {
    chercher2: for (let i = fichiersCharges.length - 1; i >= 0 && !motRecherche; i--) {
      for (const id of ONGLETS_LISTE) {
        const arts = (fichiersCharges[i].onglets && fichiersCharges[i].onglets[id] && fichiersCharges[i].onglets[id].articles) || [];
        for (const a of arts) {
          const mots = String(a.titre).split(/\s+/).filter(m => m.length >= 6 && /^[A-Za-zÀ-ÿ'’0-9-]+$/.test(m));
          if (mots.length) { motRecherche = mots[0]; break chercher2; }
        }
      }
    }
  }
  if (motRecherche) {
    ctx.rechercheArticles(motRecherche);
    const pRes = env.document.getElementById('resultatRecherche');
    check('recherche « ' + motRecherche + ' » fonctionnelle', pRes.style.display === 'block' && /trouvé/.test(pRes.textContent) && parseInt(pRes.textContent, 10) > 0);
    ctx.rechercheArticles('');
  } else {
    check('recherche fonctionnelle (aucun mot disponible : non testée)', true);
  }
  check('réinitialisation de la recherche', env.document.querySelectorAll('section.tab').filter(s => s.classList.contains('visible')).length === 1);

  ctx.toggleTheme();
  check('bascule thème sombre', env.document.body.classList.contains('dark'));
  ctx.taillePolice(1);
  check('A+ -> 110%', env.document.documentElement.style.fontSize === '110%');
  const inp = env.document.getElementById('rappelInput');
  inp.value = 'Conseil de classe le 8 janvier';
  ctx.ajoutRappel();
  check('rappel ajouté', env.document.getElementById('rappelsBtn').textContent === 'Mes rappels (1)');

  const btnEcouter = env.document.querySelector('section#tab-lalune .bouton-ecouter');
  let ecouteOk = true;
  try { ctx.ecouterAlune(); } catch (e) { ecouteOk = false; }
  check('Écouter sans erreur sans synthèse', ecouteOk && btnEcouter.textContent === 'Synthèse vocale indisponible sur ce navigateur');

  const env2 = makeEnv({ _d: {}, getItem() { return null; }, setItem() {}, removeItem() {} });
  const ctx2 = vm.createContext(env2);
  const manifest = DATA + '/manifest.json';
  fs.renameSync(manifest, manifest + '.bak');
  vm.runInContext(script, ctx2, { timeout: 10000 });
  await new Promise(r => setTimeout(r, 300));
  const message = env2.document.getElementById('laluneContenu').textContent;
  check('échec de chargement -> message d’erreur propre', /Impossible de charger/.test(message));
  fs.renameSync(manifest + '.bak', manifest);

  // Manifeste : structure, fichiers présents et valides
  check('manifeste : base.json en tête et plafond de 15 respecté', fichiersM.length > 0 && fichiersM[0] === 'data/base.json' && fichiersM.length <= 15);
  let tousPresents = true, tousValides = true;
  for (const f of fichiersM) {
    const chemin = DATA + '/' + f.replace(/^data\//, '');
    if (!fs.existsSync(chemin)) { tousPresents = false; continue; }
    try { JSON.parse(fs.readFileSync(chemin, 'utf8')); } catch (e) { tousValides = false; }
  }
  check('tous les fichiers du manifeste présents', tousPresents);
  check('tous les fichiers du manifeste strictement valides en JSON', tousValides);

  // Filtre par source
  const selSrc = env.document.getElementById('sourceSelect');
  const optionsSrc = selSrc ? selSrc.querySelectorAll('option') : [];
  check('filtre par source renseigné', optionsSrc.length > 5 && optionsSrc[0].textContent === 'Toutes les sources');
  let filtreOk = false;
  try {
    ctx.filtrerParSource(optionsSrc[1].textContent);
    filtreOk = /article\(s\) pour la source/.test(env.document.getElementById('resultatRecherche').textContent);
  } catch (e) { filtreOk = false; }
  check('filtrage par source fonctionnel', filtreOk);
  let filtreReinitOk = false;
  try { ctx.filtrerParSource(''); filtreReinitOk = env.document.querySelectorAll('section.tab').filter(s => s.classList.contains('visible')).length === 1; } catch (e) { filtreReinitOk = false; }
  check('réinitialisation du filtre par source', filtreReinitOk);

  // Export « À lire plus tard »
  let hrefExport = '';
  try { ctx.setAlire([{ titre: 'Test export', url: 'https://example.com/article' }]); hrefExport = ctx.exportAlire(); } catch (e) {}
  check('export « À lire plus tard » en JSON téléchargeable', /^data:application\/json/.test(hrefExport) && decodeURIComponent(hrefExport).indexOf('https://example.com/article') !== -1);
  ctx.setAlire([]);

  // Marqueur « nouveau depuis la dernière visite » (première visite : tout est nouveau)
  const visites = env.document.querySelectorAll('section.tab article.visite').length;
  check('marqueur de première visite sur les articles', visites >= 10 && env.document.querySelectorAll('#tab-general article.visite').length > 0);

  // Bouton « Marquer l’onglet comme lu »
  let marques = -1, marquerOk = false;
  try {
    const visibleAvant = env.document.querySelectorAll('section.tab.visible')[0];
    const nbAvant = visibleAvant ? visibleAvant.querySelectorAll('article').length : 0;
    marques = ctx.toutMarquerLu();
    const lusVisibles = visibleAvant ? visibleAvant.querySelectorAll('article.lu').length : 0;
    marquerOk = marques === nbAvant && nbAvant > 0 && lusVisibles === nbAvant;
  } catch (e) { marquerOk = false; }
  check('marquage de l’onglet courant comme lu (' + Math.max(marques, 0) + ' article(s))', marquerOk);

  // Export des échéances au format .ics
  let ics = null;
  try { ics = ctx.exporterEcheancesICS(); } catch (e) {}
  const icsTexte = ics ? decodeURIComponent(ics.href) : '';
  check('export des échéances en .ics avec dates parsées', !!ics && ics.evenements >= 5 && /BEGIN:VCALENDAR/.test(icsTexte) && /DTSTART;VALUE=DATE:\d{8}/.test(icsTexte) && /END:VCALENDAR/.test(icsTexte));

  // PWA : manifeste, icône, flux Atom
  let manifestPwa = null;
  try { manifestPwa = JSON.parse(fs.readFileSync(__dirname + '/../manifest.webmanifest', 'utf8')); } catch (e) {}
  check('manifeste PWA présent, valide et lié à la page', !!manifestPwa && manifestPwa.display === 'standalone' && /manifest\.webmanifest/.test(html) && fs.existsSync(__dirname + '/../icon.svg'));
  let flux = '';
  try { flux = fs.readFileSync(__dirname + '/../veille.xml', 'utf8'); } catch (e) {}
  const nbEntrees = (flux.match(/<entry>/g) || []).length;
  // Le flux doit couvrir complètement le fichier de données correspondant à sa date <updated>
  // (tolérant au décalage d'une minute entre le commit de la veille et la régénération du flux).
  const mUpdated = flux.match(/<updated>([^<]+)<\/updated>/);
  let fluxAttendu = null;
  if (mUpdated) {
    const dUpdated = new Date(mUpdated[1]);
    for (let i = fichiersCharges.length - 1; i >= 0; i--) {
      const mm = String(fichiersCharges[i].maj || '').match(/^(\d{2})\/(\d{2})\/(\d{4})/);
      if (mm && dUpdated.getFullYear() === +mm[3] && dUpdated.getMonth() === +mm[2] - 1 && dUpdated.getDate() === +mm[1]) {
        fluxAttendu = 0;
        for (const id of ONGLETS_LISTE) { fluxAttendu += (fichiersCharges[i].onglets && fichiersCharges[i].onglets[id] ? (fichiersCharges[i].onglets[id].articles || []).length : 0); }
        break;
      }
    }
  }
  check('flux Atom cohérent et complet (' + nbEntrees + ' entrées)', /<feed/.test(flux) && /rel="self"/.test(flux) && nbEntrees > 0 && (fluxAttendu === null || nbEntrees === fluxAttendu));

  // Mode hors-ligne
  check('service worker présent et référencé (mode hors-ligne)', fs.existsSync(__dirname + '/../sw.js') && /serviceWorker/.test(script));

  // Diagnostic : fichier du manifeste manquant signalé dans l'alerte
  const manifestContenu = fs.readFileSync(manifest, 'utf8');
  const env3 = makeEnv({ _d: {}, getItem() { return null; }, setItem() {}, removeItem() {} }, parse(htmlSansScript));
  const ctx3 = vm.createContext(env3);
  fs.writeFileSync(manifest, JSON.stringify({ fichiers: ['data/base.json', 'data/veille-2099-01-01.json'] }));
  vm.runInContext(script, ctx3, { timeout: 10000 });
  await new Promise(r => setTimeout(r, 300));
  const alerte = env3.document.getElementById('alerteMaj');
  check('diagnostic : fichier manquant signalé dans l’alerte', alerte.style.display === 'block' && /veille-2099-01-01\.json/.test(alerte.textContent));

  // Rotation : 16 fichiers dans le manifeste -> plafond de 15, base.json sorti du chargement
  const nomsRot = [];
  for (let i = 1; i <= 15; i++) {
    const nom = 'rot-' + String(i).padStart(2, '0') + '.json';
    const d = { maj: '01/01/2027 06:30', titre: 'Rotation ' + i, aLaUne: '<p>ROT' + i + '</p>', echeances: [], meteo: [], veillePedagogique: '', onglets: {} };
    for (const o of ['tab-general','tab-education','tab-maths','tab-orientation','tab-om','tab-foot','tab-sportfr','tab-insolite','tab-syndicat','tab-local']) { d.onglets[o] = { articles: [], renvois: [] }; }
    fs.writeFileSync(DATA + '/' + nom, JSON.stringify(d));
    nomsRot.push('data/' + nom);
  }
  const envRot = makeEnv({ _d: {}, getItem() { return null; }, setItem() {}, removeItem() {} }, parse(htmlSansScript));
  const ctxRot = vm.createContext(envRot);
  fs.writeFileSync(manifest, JSON.stringify({ fichiers: ['data/base.json'].concat(nomsRot) }));
  vm.runInContext(script, ctxRot, { timeout: 10000 });
  await new Promise(r => setTimeout(r, 300));
  const rotOk = /01\/01\/2027 06:30/.test(envRot.document.getElementById('majTexte').textContent) && envRot.document.querySelectorAll('#tab-general article').length === 0;
  check('rotation : 16 fichiers -> plafond de 15, base.json non chargé', rotOk);
  for (const nom of nomsRot) { fs.unlinkSync(DATA + '/' + nom.replace(/^data\//, '')); }
  fs.writeFileSync(manifest, manifestContenu);

  console.log('\n' + ok + ' test(s) réussi(s), ' + ko + ' en échec.');
  process.exit(ko ? 1 : 0);
})();
