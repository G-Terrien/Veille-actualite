// Migration : convertit la page statique veille.html en fichier de donnees data/base.json
// Usage : node scripts/migrer.js index.html
const fs = require('fs');

const source = process.argv[2] || 'index.html';
const html = fs.readFileSync(source, 'utf8');

// --- Mini-parseur HTML (texte brut conserve, entites preservees) ---
const VOID = new Set(['meta','link','br','input','img','hr','path','source','col','area','base','wbr']);
class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.attributes = {};
    this.children = [];
    this.parentNode = null;
  }
  getAttribute(n) { return n in this.attributes ? this.attributes[n] : null; }
  get href() { return this.attributes['href'] || ''; }
  appendChild(c) { if (c instanceof El) { c.parentNode = this; } this.children.push(c); return c; }
  get textContent() {
    let s = '';
    for (const c of this.children) { s += (c instanceof El) ? c.textContent : String(c); }
    return s;
  }
  matchesSel(sel) {
    const m = sel.match(/^([a-zA-Z][a-zA-Z0-9]*)?(#[a-zA-Z0-9_-]+)?((?:\.[a-zA-Z0-9_-]+)*)?$/);
    if (!m) return false;
    if (m[1] && this.tagName !== m[1].toUpperCase()) return false;
    if (m[2] && this.getAttribute('id') !== m[2].slice(1)) return false;
    const classes = (m[3] || '').split('.').filter(Boolean);
    const have = (this.attributes['class'] || '').split(/\s+/);
    for (const c of classes) { if (!have.includes(c)) return false; }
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
      if (tok.trim()) { stack[stack.length - 1].children.push(tok); }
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

// --- Serialiseur : restitue le HTML tel que parse (valeurs brutes) ---
function serialiser(n) {
  if (!(n instanceof El)) { return String(n); }
  let attrs = '';
  for (const k of Object.keys(n.attributes)) { attrs += ' ' + k + '="' + n.attributes[k] + '"'; }
  let inner = '';
  for (const c of n.children) { inner += serialiser(c); }
  const tag = n.tagName.toLowerCase();
  return '<' + tag + attrs + '>' + inner + '</' + tag + '>';
}

// --- Extraction ---
const page = parse(html.replace(/<script>[\s\S]*?<\/script>/, '<script></script>'));
const q = sel => page.querySelectorAll(sel);

const ONGLETS = ['tab-general','tab-education','tab-maths','tab-orientation','tab-om','tab-foot','tab-sportfr','tab-insolite','tab-syndicat','tab-local'];

const maj = (q('div.majline')[0].textContent.match(/Dernière mise à jour : (\d{2}\/\d{2}\/\d{4} \d{2}:\d{2})/) || [null, ''])[1];

const lalune = q('section#tab-lalune')[0];
let titre = '';
const morceauxALaUne = [];
for (const c of lalune.children) {
  if (!(c instanceof El)) { continue; }
  if (c.tagName === 'H2') { titre = c.textContent.trim(); continue; }
  if (c.tagName === 'BUTTON') { continue; }
  morceauxALaUne.push(serialiser(c));
}

const echeances = q('div.echeances li').map(serialiser);
const meteo = q('div.meteo li').map(serialiser);

const vp = q('section#tab-vp')[0];
const morceauxVP = [];
for (const c of vp.children) {
  if (!(c instanceof El)) { continue; }
  if (c.tagName === 'H2') { continue; }
  morceauxVP.push(serialiser(c));
}

const onglets = {};
let totalArticles = 0;
for (const id of ONGLETS) {
  const sec = page.querySelector('#' + id);
  const articles = [];
  const renvois = [];
  for (const art of sec.querySelectorAll('article')) {
    const lien = art.querySelector('h3 a');
    const resume = art.querySelector('.resume');
    const meta = art.querySelector('.meta');
    if (!lien) { continue; }
    let source = meta ? meta.textContent : '';
    source = source.replace(/\s*—\s*Lire l'article complet\s*$/, '').trim();
    articles.push({
      titre: lien.textContent.trim(),
      url: lien.href,
      resume: resume ? resume.textContent.trim() : '',
      source: source
    });
  }
  for (const r of sec.querySelectorAll('p.renvoi')) { renvois.push(serialiser(r)); }
  onglets[id] = { articles: articles, renvois: renvois };
  totalArticles += articles.length;
}

const base = {
  maj: maj,
  titre: titre,
  aLaUne: morceauxALaUne.join('\n'),
  echeances: echeances,
  meteo: meteo,
  veillePedagogique: morceauxVP.join('\n'),
  onglets: onglets
};

fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/base.json', JSON.stringify(base, null, 1));
fs.writeFileSync('data/manifest.json', JSON.stringify({ fichiers: ['data/base.json'] }, null, 1));
let nbRenvois = 0;
for (const id of ONGLETS) { nbRenvois += onglets[id].renvois.length; }
console.log('Migration OK : ' + totalArticles + ' articles, ' + ONGLETS.length + ' onglets, ' + nbRenvois + ' renvois.');
