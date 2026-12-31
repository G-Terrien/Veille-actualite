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

function makeEnv(storage) {
  const doc = {
    documentElement: root,
    _listeners: {},
    addEventListener(t, fn) { (this._listeners[t] = this._listeners[t] || []).push(fn); },
    getElementById(id) { return root.querySelectorAll('#' + id)[0] || null; },
    querySelector(sel) { return root.querySelector(sel); },
    querySelectorAll(sel) { return root.querySelectorAll(sel); },
    createElement(tag) { return new El(tag); },
    createTextNode(t) { return String(t); }
  };
  Object.defineProperty(doc, 'body', { get: () => root.querySelectorAll('body')[0] });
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

  check('majline renseignée', /31\/12\/2026 14:33/.test(env.document.getElementById('majTexte').textContent));
  check('titre « À la une » renseigné', env.document.getElementById('laluneTitre').textContent === 'À la une — jeudi 31 décembre 2026');
  check('contenu À la une chargé (tempête Éric)', /tempête Éric/.test(env.document.getElementById('laluneContenu').textContent));
  check('6 échéances chargées', env.document.querySelectorAll('#echeancesListe li').length === 6);
  check('2 lignes météo chargées', env.document.querySelectorAll('#meteoListe li').length === 2);
  check('veille pédagogique chargée', /Date de la veille/.test(env.document.getElementById('vpContenu').textContent));

  const ongletsAttendus = { 'tab-general': 10, 'tab-education': 10, 'tab-maths': 10, 'tab-orientation': 9, 'tab-om': 10, 'tab-foot': 10, 'tab-sportfr': 10, 'tab-insolite': 10, 'tab-syndicat': 8, 'tab-local': 10 };
  let articlesOk = true, nouveauOk = true, badgeOk = true;
  for (const [id, nb] of Object.entries(ongletsAttendus)) {
    const sec = env.document.getElementById(id);
    const arts = sec.querySelectorAll('article');
    if (arts.length !== nb) { articlesOk = false; }
    const nouveaux = sec.querySelectorAll('article.nouveau').length;
    if (nouveaux !== nb) { nouveauOk = false; }
    const btn = env.document.querySelector('nav.tabs button[data-tab="' + id + '"]');
    const badge = btn.querySelector('.badge');
    if (!badge || badge.textContent !== String(nb)) { badgeOk = false; }
  }
  check('97 articles répartis dans les 10 onglets', articlesOk);
  check('tous les articles du fichier le plus récent marqués « nouveau »', nouveauOk);
  check('badges cohérents sur les boutons d’onglets', badgeOk);
  check('renvois de dédoublonnage rendus (9)', env.document.querySelectorAll('p.renvoi').length === 9);

  const visible = env.document.querySelectorAll('section.tab').filter(s => s.classList.contains('visible'));
  check('ouverture intelligente sur l’onglet le plus fourni', visible.length === 1 && visible[0].getAttribute('id') === 'tab-general');

  check('boutons « À lire plus tard » injectés', env.document.querySelectorAll('button.etoile').length >= 90);

  const pRes = env.document.getElementById('resultatRecherche');
  ctx.rechercheArticles('handball');
  check('recherche « handball » fonctionnelle', pRes.style.display === 'block' && /trouvé/.test(pRes.textContent));
  ctx.rechercheArticles('');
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

  console.log('\n' + ok + ' test(s) réussi(s), ' + ko + ' en échec.');
  process.exit(ko ? 1 : 0);
})();
