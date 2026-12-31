import { describe, expect, it } from "vitest";
import type { Geste, Repere } from "@/lib/gestes/page";
import { type Demande, type Poste, type Rangee, type Suivi, type Tache, apprendre, deviner, enClair, enRangees, estGrave, ranger, refaire, remplir, trouverPreuve, verifierTache } from "@/lib/gestes/tache";
import { lireGardee } from "@/lib/gestes/gardee";
import { associer } from "@/lib/gestes/terrain";
import { prochain } from "../extension/armoire";
import type { Resultat } from "@/lib/moteur";

const rep = (genre: Repere["genre"], libelle: string, plus: Partial<Repere> = {}): Repere => ({ genre, libelle, id: "", nom: "", chemin: "", rang: 0, ligne: "", ...plus });
const ecrire = (libelle: string, valeur: string, plus: Partial<Geste> = {}): Geste => ({ type: "ecrire", repere: rep("champ", libelle), valeur, page: "/f", ...plus });
const clic = (libelle: string, plus: Partial<Geste> = {}): Geste => ({ type: "cliquer", repere: rep("bouton", libelle), valeur: "", page: "/f", valide: true, ...plus });

const RANGEES = enRangees({ colonnes: ["Numéro", "Fournisseur", "Montant TTC", "Échéance"], lignes: [
  ["F-1", "Atelier Brisant", "1 200,50 €", "20/01/2027"], ["F-2", "Énergie Suroît", "90,00 €", "21/01/2027"], ["F-3", "Atelier Brisant", "15,00 €", ""], ["F-4", "Papeterie Noroît", "7,00 €", "23/01/2027"],
] });
const UN = RANGEES[0]!;

/** Un site en mémoire : un formulaire, un bouton, la liste de ce qui a été enregistré. */
class Faux implements Poste {
  champs: Record<string, string> = {};
  liste: string[] = [];
  statut = "";
  clics = 0;
  bouton = "Enregistrer";
  muet = false;
  async ouvrir() { this.champs = {}; this.statut = ""; }
  async faire(g: Pick<Geste, "type" | "repere" | "valeur">, o: { seulementViser?: boolean } = {}) {
    const libelle = g.type === "cliquer" ? this.bouton : g.repere.libelle;
    if (o.seulementViser) return { libelle, retrouve: libelle === g.repere.libelle ? null : libelle };
    if (g.type === "cliquer") { this.clics++; if (!this.muet) { this.liste.push(Object.values(this.champs).join(" ")); this.statut = "C'est enregistré."; this.champs = {}; } } else this.champs[g.repere.libelle] = g.valeur;
    return { libelle, retrouve: null };
  }
  async lire(r: Repere) { return this.champs[r.libelle] ?? null; }
  async lignes() { return [this.statut, "Nouvelle facture", ...this.liste].filter(Boolean); }
}
const tache = (plus: Partial<Tache> = {}): Tache => ({
  ...apprendre({ gestes: [ecrire("N°", "F-1"), ecrire("Tiers", "Atelier Brisant"), ecrire("Total", "1200.5"), clic("Enregistrer")], exemple: UN, rangees: RANGEES, depart: "/f", avant: ["Nouvelle facture"], apres: ["C'est enregistré.", "Nouvelle facture", "F-1 Atelier Brisant 1200.5"], source: null, titre: "Essai" }), ...plus,
});
const suivre = (poste: Poste, reponse: (d: Demande) => "signer" | "tout_signer" | "passer" | "arreter", plus: Partial<Suivi> = {}) => {
  const demandes: Demande[] = [], vus: Resultat[] = [];
  return { demandes, vus, o: { poste, signal: new AbortController().signal, rythme: () => 0, patience: 400, seul: false, demander: async (d: Demande) => { demandes.push(d); return reponse(d); }, secret: async () => {}, surLigne: () => {}, surResultat: (r: Resultat) => vus.push(r), ...plus } satisfies Suivi };
};

describe("comprendre ce qui a été montré", () => {
  it("relie une valeur à sa colonne, même tapée autrement", () => {
    expect(deviner("F-1", UN)).toEqual([{ colonne: "Numéro", forme: "tel" }]);
    expect(deviner("atelier brisant", UN)).toEqual([{ colonne: "Fournisseur", forme: "tel" }]);
    expect(deviner("1200,5", UN)).toEqual([{ colonne: "Montant TTC", forme: "nombre" }]);
    expect(deviner("1200.5", UN)).toEqual([{ colonne: "Montant TTC", forme: "point" }]);
    expect(deviner("1200.50", UN)).toEqual([{ colonne: "Montant TTC", forme: "point2" }]);
    expect(deviner("2027-01-20", UN)).toEqual([{ colonne: "Échéance", forme: "iso" }]);
    expect(deviner("1\u202f200,50\u00a0€", UN)).toEqual([{ colonne: "Montant TTC", forme: "tel" }]);
  });
  it("retrouve plusieurs valeurs dans une phrase, sans couper un mot", () => {
    expect(enClair(deviner("Facture F-1 de Atelier Brisant,\nmerci.", UN))).toBe("Facture [Numéro] de [Fournisseur],\nmerci.");
    expect(enClair(deviner("Relance pour atelier BRISANT : F-1", UN))).toBe("Relance pour [Fournisseur] : [Numéro]");
    expect(enClair(deviner("Pour energie suroit.", RANGEES[1]!))).toBe("Pour [Fournisseur].");
    expect(deviner("Parisien", { Ville: "Paris" })).toEqual(["Parisien"]);
    expect(deviner("Achats", UN)).toEqual(["Achats"]);
  });
  it("à valeur égale, choisit la colonne qui ressemble au champ", () => {
    expect(deviner("Lyon", { Départ: "Lyon", Arrivée: "Lyon" }, "Ville d'arrivée")).toEqual([{ colonne: "Arrivée", forme: "tel" }]);
  });
  it("change de forme à chaque ligne, et voit les cases vides", () => {
    expect(remplir([{ colonne: "Montant TTC", forme: "point" }], RANGEES[1]!).texte).toBe("90");
    expect(remplir([{ colonne: "Échéance", forme: "iso" }], RANGEES[2]!)).toEqual({ texte: "", vides: ["Échéance"] });
  });
  it("une correction remplace la première saisie", () => {
    expect(ranger([ecrire("N°", "F-9"), ecrire("Tiers", "A"), ecrire("N°", "F-1"), clic("OK"), ecrire("N°", "x")]).map((g) => g.valeur)).toEqual(["A", "F-1", "", "x"]);
  });
  it("prend pour preuve ce qui distingue les lignes", () => {
    expect(enClair(trouverPreuve(["Accueil"], ["Accueil", "Enregistré.", "Atelier Brisant", "F-1 Atelier Brisant"], UN, RANGEES))).toBe("[Numéro] [Fournisseur]");
    expect(trouverPreuve(["a"], ["a"], UN)).toEqual([]);
    expect(enClair(trouverPreuve([], ["Dossier 48213 créé pour Atelier Brisant"], UN))).toBe("créé pour [Fournisseur]");
    expect(enClair(trouverPreuve([], ["F-1 : 1 200,50 €, solde 1200.5"], UN))).toBe("[Numéro] : [Montant TTC], solde [Montant TTC]");
  });
  it("demande l'accord au bon geste et refuse une tâche vide de sens", () => {
    expect(tache().etapes.map((e) => e.accord)).toEqual([false, false, false, true]);
    expect(verifierTache(tache())).toBeNull();
    expect(verifierTache({ ...tache(), etapes: [] })).toMatch(/aucun geste/);
    expect(verifierTache(apprendre({ gestes: [ecrire("N°", "toujours pareil"), clic("OK")], exemple: UN, rangees: RANGEES, depart: "/", avant: [], apres: [], source: null, titre: "" }))).toMatch(/ne vient du tableau/);
    expect(estGrave("Payer maintenant")).toBe(true);
    expect(estGrave("Enregistrer")).toBe(false);
  });
});

describe("refaire tout seul", () => {
  it("fait chaque ligne après un seul accord, et laisse les cases vides de côté", async () => {
    const p = new Faux(), s = suivre(p, () => "tout_signer");
    const t = tache({ etapes: [...tache().etapes.slice(0, 3), { geste: ecrire("Échéance", ""), valeur: [{ colonne: "Échéance", forme: "iso" }], ligne: [], accord: false }, tache().etapes[3]!] });
    const r = await refaire(t, RANGEES, s.o);
    expect(r.resultats.map((x) => x.etat)).toEqual(["faite", "faite", "incomplete", "faite"]);
    expect(s.demandes).toHaveLength(1);
    expect(p.liste).toEqual(["F-1 Atelier Brisant 1200.5 2027-01-20", "F-2 Énergie Suroît 90 2027-01-21", "F-4 Papeterie Noroît 7 2027-01-23"]);
    expect(r.resultats[0]!.contenu).toMatchObject({ "N°": "F-1", Total: "1200.5" });
  });
  it("une délégation signée ne demande rien, sauf pour un bouton sensible ou renommé", async () => {
    const p = new Faux(), s = suivre(p, () => "signer", { seul: true });
    expect((await refaire(tache(), RANGEES, s.o)).resultats.every((x) => x.etat === "faite")).toBe(true);
    expect(s.demandes).toHaveLength(0);
    const q = new Faux(); q.bouton = "Payer"; const u = suivre(q, () => "passer", { seul: true });
    await refaire(tache(), RANGEES.slice(0, 1), u.o);
    expect(u.demandes[0]).toMatchObject({ grave: true, bouton: "Payer" });
    expect(q.clics).toBe(0);
  });
  it("ne refait jamais une ligne déjà là, ni deux lignes identiques", async () => {
    const p = new Faux(); p.liste = ["F-1 Atelier Brisant 1200.5"];
    const s = suivre(p, () => "signer", { seul: true });
    const r = await refaire(tache(), [RANGEES[0]!, RANGEES[1]!, { ...RANGEES[1]! }], s.o);
    expect(r.resultats.map((x) => x.etat)).toEqual(["deja", "faite", "deja"]);
    expect(p.clics).toBe(1);
  });
  it("deux lignes qui laissent la même trace sont faites toutes les deux", async () => {
    const p = new Faux(), s = suivre(p, () => "signer", { seul: true });
    const t = tache({ preuve: [{ colonne: "Fournisseur", forme: "tel" }] });
    expect((await refaire(t, [RANGEES[0]!, RANGEES[2]!], s.o)).resultats.map((x) => x.etat)).toEqual(["faite", "faite"]);
  });
  it("ne clique pas si la page a changé pendant la lecture", async () => {
    const p = new Faux(); let n = 0;
    const s = suivre(p, () => { if (n++ === 0) { p.champs["Total"] = "9999"; return "signer"; } return "passer"; });
    const r = await refaire(tache(), RANGEES.slice(0, 1), s.o);
    expect(s.demandes[1]!.motif).toMatch(/changé pendant/);
    expect(r.resultats[0]!.etat).toBe("passee");
    expect(p.clics).toBe(0);
  });
  it("s'arrête après deux clics sans confirmation", async () => {
    const p = new Faux(); p.muet = true;
    const s = suivre(p, () => "signer", { seul: true });
    const r = await refaire(tache(), RANGEES, s.o);
    expect(r).toMatchObject({ arrete: true });
    expect(r.resultats.map((x) => x.etat)).toEqual(["a_verifier", "a_verifier"]);
    expect(p.clics).toBe(2);
  });
  it("un bouton renommé se fait accepter une seule fois", async () => {
    const p = new Faux(); p.bouton = "Enregistrer la facture";
    const s = suivre(p, () => "signer", { seul: true });
    expect((await refaire(tache(), RANGEES, s.o)).resultats.every((x) => x.etat === "faite")).toBe(true);
    expect(s.demandes.map((d) => d.motif)).toEqual(["Le bouton s'appelait « Enregistrer ». Il s'appelle maintenant « Enregistrer la facture »."]);
  });
  it("un arrêt laisse tout en l'état", async () => {
    const p = new Faux(), s = suivre(p, () => "arreter");
    const r = await refaire(tache(), RANGEES, s.o);
    expect(r).toMatchObject({ arrete: true, resultats: [] });
    expect(p.clics).toBe(0);
  });
});

describe("garder une tâche", () => {
  const g = { id: "1", tache: tache(), faites: ["a"], seul: true, heure: "08:30", dernier: null };
  it("relit une tâche gardée et refuse ce qui n'en est pas une", () => {
    expect(lireGardee(JSON.parse(JSON.stringify(g)))).toEqual(g);
    expect(lireGardee({ ...g, heure: "25:99" })!.heure).toBeNull();
    for (const x of [null, {}, { ...g, tache: { ...g.tache, etapes: [{}] } }, { ...g, tache: { ...g.tache, depart: "javascript:alert(1)" } }, { ...g, tache: { ...g.tache, depart: "//ailleurs.example" } }, { ...g, tache: { ...g.tache, source: { page: "file:///etc/passwd", titre: "" } } }]) expect(lireGardee(x)).toBeNull();
  });
  it("retrouve les colonnes d'un tableau remanié, sans deviner", () => {
    expect(associer(tache(), { titre: "", colonnes: ["Nom fournisseur", "Montant total TTC", "Numéro pièce"], lignes: [["A", "1 €", "F-1"]] })).toEqual([{ Numéro: "F-1", Fournisseur: "A", "Montant TTC": "1 €" }]);
    expect(associer(tache(), { titre: "", colonnes: ["Nom", "Ville"], lignes: [["A", "B"]] })).toBeNull();
  });
  it("calcule le prochain réveil", () => {
    const t = new Date(2027, 0, 12, 9, 0);
    expect(new Date(prochain("09:30", t)).getDate()).toBe(12);
    expect(new Date(prochain("08:30", t)).getDate()).toBe(13);
  });
});
