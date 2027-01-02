# Tests unitaires de la logique pure du script de veille (GitHub Actions).
# Usage : python3 tests/test_action.py  (aucune dépendance requise)
import importlib.util
import json
import os
import sys
from datetime import date

spec = importlib.util.spec_from_file_location(
    "veille_action", os.path.join(os.path.dirname(__file__), "..", "action", "veille.py")
)
veille = importlib.util.module_from_spec(spec)
spec.loader.exec_module(veille)

ok, ko = 0, 0
def check(label, cond):
    global ok, ko
    print(("OK   " if cond else "ECHEC") + " - " + label)
    ok, ko = (ok + 1, ko) if cond else (ok, ko + 1)

AUJOURDHUI = date(2027, 1, 4)

check("JSON nu extrait", veille._parse_json_modele('{"a": 1}') == {"a": 1})
check("JSON dans clôture Markdown extrait", veille._parse_json_modele('```json\n{"a": [1]}\n```') == {"a": [1]})
check("JSON précédé de texte extrait", veille._parse_json_modele('Voici : [{"t": "x"}]') == [{"t": "x"}])
check("JSON invalide -> None", veille._parse_json_modele("pas du tout") is None)

valide = {"titre": "T", "url": "https://a.fr/x", "resume": "R", "source": "S — 04/01/2027"}
check("article valide accepté", veille._valider_article(valide, AUJOURDHUI) is not None)
check("article sans https rejeté", veille._valider_article({**valide, "url": "http://a.fr"}, AUJOURDHUI) is None)
check("article incomplet rejeté", veille._valider_article({**valide, "resume": ""}, AUJOURDHUI) is None)

arts = [
    {"titre": "OM victoire", "url": "https://a.fr/om", "resume": "R", "source": "S — 04/01/2027", "onglet": "tab-om"},
    {"titre": "OM victoire (foot)", "url": "https://a.fr/om", "resume": "R", "source": "S — 04/01/2027", "onglet": "tab-foot"},
    {"titre": "Grève nationale", "url": "https://a.fr/greve", "resume": "R", "source": "S — 04/01/2027", "onglet": "tab-syndicat"},
]
par_onglet, renvois = veille.dedupliquer(arts)
check("dédoublonnage : article gardé dans le premier onglet", len(par_onglet["tab-om"]) == 1)
check("dédoublonnage : renvoi généré dans le second onglet", len(renvois["tab-foot"]) == 1 and "renvoi" in renvois["tab-foot"][0])
check("dédoublonnage : aucun article en double", sum(len(v) for v in par_onglet.values()) == 2)

lignes = ["- Titre ancien | S | 01/01/2027 | https://a.fr/ancien"]
check("article déjà relevé -> pas nouveau", not veille.est_nouveau({"titre": "Titre ancien", "url": "https://a.fr/ancien"}, lignes))
check("article absent -> nouveau", veille.est_nouveau(valide, lignes))

alune = veille.composer_alune({"tab-syndicat": [arts[2]]}, AUJOURDHUI)
check("À la une : alerte grève rendue", 'alerte-mot">Alerte — Grève' in alune)
check("À la une vide sans nouveauté", veille.composer_alune({}, AUJOURDHUI) == "")

vp = {"synthese": "Un texte", "sections": [{"titre": "Mathématiques", "elements": [{"reference": "BO", "url": "https://edu.fr/bo", "resume": "R", "impact": "Fort & sensible"}]}], "priorite": ["BO"], "surveiller": [], "notes": ""}
html_vp = veille.composer_vp(vp, AUJOURDHUI)
check("vp : structure complète rendue", all(s in html_vp for s in ("vp-head", "Date de la veille", "<h3>Mathématiques</h3>", "Textes à lire en priorité")))
check("vp : contenu échappé", "Fort &amp; sensible" in html_vp)
check("vp : vide si rien de nouveau", veille.composer_vp({"sections": [], "priorite": []}, AUJOURDHUI) == "")

lignes_etat = ["[Thème]", "- Très ancien | S | 01/11/2026 | https://a.fr/vieux",
               "- Récent | S | 20/12/2026 | https://a.fr/recent", "(conservés : utile)"]
nouvel_etat = veille.composer_etat(lignes_etat, [arts[0]], AUJOURDHUI)
check("etat : entrée de plus de 30 jours supprimée", "vieux" not in nouvel_etat)
check("etat : entrée récente conservée", "recent" in nouvel_etat)
check("etat : mention conservés conservée", "(conservés" in nouvel_etat)
check("etat : entrée du jour ajoutée sous son thème", "[OM]" in nouvel_etat and "https://a.fr/om" in nouvel_etat)

jour_valide = {
    "maj": "04/01/2027 06:30", "titre": "À la une — lundi 4 janvier 2027",
    "aLaUne": "", "echeances": [], "meteo": [], "veillePedagogique": "",
    "onglets": {o: {"articles": [], "renvois": []} for o in veille.ONGLETS},
}
jour_valide["onglets"]["tab-om"]["articles"] = [valide]
try:
    veille.valider_donnees_jour(jour_valide); sch1 = True
except ValueError: sch1 = False
check("schéma du jour valide accepté", sch1)
cas = dict(jour_valide); cas["maj"] = "04/01/2027"
try:
    veille.valider_donnees_jour(cas); res = False
except ValueError: res = True
check("maj mal formée rejetée", res)
cas = dict(jour_valide); cas["onglets"] = {o: {"articles": [], "renvois": []} for o in veille.ONGLETS[:-1]}
try:
    veille.valider_donnees_jour(cas); res = False
except ValueError: res = True
check("onglet manquant rejeté", res)
cas = dict(jour_valide)
cas["onglets"] = {o: {"articles": [], "renvois": []} for o in veille.ONGLETS}
cas["onglets"]["tab-om"]["articles"] = [{**valide, "url": "http://a.fr/x"}]
try:
    veille.valider_donnees_jour(cas); res = False
except ValueError: res = True
check("article non https rejeté par le schéma", res)

check("données du jour sérialisables en JSON strict", json.loads(json.dumps(jour_valide, ensure_ascii=False)) == jour_valide)

print("\n" + str(ok) + " test(s) réussi(s), " + str(ko) + " en échec.")
sys.exit(1 if ko else 0)
