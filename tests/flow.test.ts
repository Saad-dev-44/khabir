import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Geste, Repere } from "@/lib/gestes/page";
import { type Poste, refaire } from "@/lib/gestes/tache";
import { creerArmoire } from "@/lib/navigateur/armoire";
import { composer, engage, laisseTrace, lignesPour, lireFlow, preuvesPossibles } from "@/lib/navigateur/flow";

const rep = (genre: Repere["genre"], libelle: string, plus: Partial<Repere> = {}): Repere => ({ genre, libelle, id: "", nom: "", chemin: "", rang: 0, ligne: "", parmi: 1, ...plus });
const ecrire = (libelle: string, valeur: string): Geste => ({ type: "ecrire", repere: rep("champ", libelle), valeur, page: "/" });
const clic = (libelle: string, plus: Partial<Repere> = {}, valide = false): Geste => ({ type: "cliquer", repere: rep("bouton", libelle, plus), valeur: "", page: "/", valide });
const base = { nom: "Essai", depart: "https://exemple.fr/", demandees: {}, preuve: "", seul: false };

class Site implements Poste {
  vus: string[] = []; ecran = ["Accueil"];
  async ouvrir(u: string) { this.vus.push(`ouvrir ${u}`); }
  async faire(g: Pick<Geste, "type" | "repere" | "valeur">, o: { seulementViser?: boolean } = {}) { if (!o.seulementViser) this.vus.push(`${g.type} ${g.repere.libelle}${g.repere.ligne ? ` @${g.repere.ligne}` : ""} ${g.valeur}`.trim()); return { libelle: g.repere.libelle, retrouve: null }; }
  async lire() { return null; }
  async lignes() { return this.ecran; }
}
const passer = (f: ReturnType<typeof composer>, site: Site, rangees = [f.valeurs]) => {
  const demandes: string[] = [];
  return refaire(f.tache, rangees, { poste: site, signal: new AbortController().signal, rythme: () => 0, patience: 200, seul: f.seul, demander: async (d) => { demandes.push(d.bouton); return "signer"; }, secret: async () => {}, surLigne: () => {}, surResultat: () => {} }).then((r) => ({ ...r, demandes }));
};

describe("composer un flow", () => {
  it("une valeur demandée change, les autres restent", async () => {
    const f = composer({ ...base, gestes: [ecrire("Client", "Mistral"), ecrire("Ville", "Rabat"), clic("Enregistrer", {}, true)], demandees: { 0: "Client" }, preuve: "Fiche créée pour Mistral" });
    expect(f.tache.colonnes).toEqual(["Client"]);
    expect(f.valeurs).toEqual({ Client: "Mistral" });
    const s = new Site();
    await passer(f, s, [{ Client: "Ozanne" }]);
    expect(s.vus).toEqual(["ouvrir https://exemple.fr/", "ecrire Client Ozanne", "ecrire Ville Rabat", "cliquer Enregistrer"]);
  });
  it("suit la valeur demandée dans la ligne et dans le nom du lien", async () => {
    const f = composer({ ...base, gestes: [ecrire("Recherche", "Mistral"), clic("Garage Mistral"), clic("Ouvrir", { ligne: "Mistral 2027 Ouvrir", parmi: 3 })], demandees: { 0: "Client" } });
    const s = new Site();
    await passer(f, s, [{ Client: "Ozanne" }]);
    expect(s.vus.slice(2)).toEqual(["cliquer Garage Ozanne", "cliquer Ouvrir @Ozanne"]);
  });
  it("garde la ligne quand plusieurs boutons portent le même nom, et seulement là", () => {
    const f = composer({ ...base, gestes: [clic("Ouvrir", { ligne: "Fiche A Ouvrir", parmi: 2 }), clic("Panier", { ligne: "Panier 3", parmi: 1 })] });
    expect(f.tache.etapes.map((e) => e.ligne)).toEqual([["Fiche A Ouvrir"], []]);
  });
  it("ne demande un accord que pour ce qui engage", () => {
    for (const x of ["Enregistrer", "Send message", "Save", "Publier", "إرسال", "Sign and send"]) expect(engage(x, false), x).toBe(true);
    for (const x of ["Rechercher", "Search", "Se connecter", "Sign in", "Login", "Suivant"]) expect(engage(x, true), x).toBe(false);
    for (const x of ["Continuer et payer", "Suivant : supprimer", "حذف"]) expect(engage(x, true), x).toBe(true);
    expect(engage("Go", true)).toBe(true);
    expect(engage("Menu", false)).toBe(false);
  });
  it("sans accord ni confirmation, il finit « fait »", async () => {
    const r = await passer(composer({ ...base, gestes: [clic("Menu"), clic("Rapport du jour")] }), new Site());
    expect(r.demandes).toEqual([]);
    expect(r.resultats.map((x) => x.etat)).toEqual(["faite"]);
  });
  it("un bouton qui engage sans confirmation reste à vérifier, et l'accord est demandé", async () => {
    const r = await passer(composer({ ...base, gestes: [clic("Envoyer")] }), new Site());
    expect(r.demandes).toEqual(["Envoyer"]);
    expect(r.resultats[0]!.etat).toBe("a_verifier");
  });
  it("un bouton grave demande même en autonomie", async () => {
    expect((await passer(composer({ ...base, seul: true, gestes: [clic("Envoyer")] }), new Site())).demandes).toEqual([]);
    expect((await passer(composer({ ...base, seul: true, gestes: [clic("Supprimer")] }), new Site())).demandes).toEqual(["Supprimer"]);
  });
  it("ne garde jamais un secret, même s'il arrive par erreur", () => {
    const f = composer({ ...base, gestes: [{ ...ecrire("Mot de passe", "hunter2"), type: "secret" }, clic("Login", {}, true)], demandees: { 0: "Mot de passe" } });
    expect(JSON.stringify(f)).not.toContain("hunter2");
    expect(f.tache.colonnes).toEqual([]);
  });
  it("refuse un flow vide, sans nom, ou deux valeurs du même nom", () => {
    expect(() => composer({ ...base, gestes: [] })).toThrow(/étape/);
    expect(() => composer({ ...base, nom: " ", gestes: [clic("A")] })).toThrow(/nom/);
    expect(() => composer({ ...base, gestes: [ecrire("A", "1"), ecrire("B", "2")], demandees: { 0: "X", 1: "X" } })).toThrow(/« X »/);
  });
  it("propose d'abord ce qui est nouveau à l'écran", () => {
    expect(preuvesPossibles(["Menu", "Formulaire"], ["C'est enregistré.", "Menu", "C'est enregistré.", "ok", "12/01/2027"])).toEqual(["C'est enregistré."]);
    expect(preuvesPossibles([], ["Menu principal", "Message envoyé à Karim"])[0]).toBe("Message envoyé à Karim");
  });
  it("ne cherche une confirmation que si quelque chose est parti", () => {
    expect(laisseTrace([ecrire("Recherche", "Rabat"), clic("Rechercher", {}, true)])).toBe(false);
    expect(laisseTrace([ecrire("Nom", "Ali"), clic("Enregistrer", {}, true)])).toBe(true);
  });
});

describe("les pages que la fabrique injecte", () => {
  it("la copie injectée est à jour (node scripts/navigateur.mjs)", async () => {
    const { enTexte } = await import("../scripts/navigateur.mjs");
    expect((await import("@/lib/navigateur/page.texte")).PAGE).toBe(await enTexte());
  });
});

describe("relire un flow", () => {
  const f = composer({ ...base, gestes: [{ type: "aller", repere: rep("autre", ""), valeur: "https://exemple.fr/b", page: "/" }, clic("Menu")] });
  it("accepte ce qu'il a écrit", () => expect(lireFlow(JSON.parse(JSON.stringify(f)))).toEqual(f));
  it("refuse toute adresse qui n'est pas une page web", () => {
    for (const u of ["file:///etc/passwd", "javascript:alert(1)", "/bac", "chrome://settings"]) {
      expect(lireFlow({ ...f, tache: { ...f.tache, depart: u } }), u).toBeNull();
      const g = structuredClone(f); g.tache.etapes[0]!.valeur = [u]; expect(lireFlow(g), u).toBeNull();
    }
  });
  it("refuse un geste inconnu", () => { const g = structuredClone(f); (g.tache.etapes[1]!.geste as { type: string }).type = "executer"; expect(lireFlow(g)).toBeNull(); });
});

describe("prendre les lignes d'un tableau", () => {
  const f = composer({ ...base, gestes: [ecrire("Nom", "a"), ecrire("Montant", "1"), clic("Enregistrer")], demandees: { 0: "Client", 1: "Montant" } });
  it("associe les colonnes", () => expect(lignesPour(f, { titre: "", colonnes: ["montant", "Ville", "CLIENT"], lignes: [["5", "Fès", "Ozanne"]] })).toEqual([{ Client: "Ozanne", Montant: "5" }]));
  it("nomme la colonne qui manque", () => expect(() => lignesPour(f, { titre: "", colonnes: ["Client", "Ville"], lignes: [["a", "b"]] })).toThrow("Montant"));
});

describe("les écritures non latines", () => {
  it("distingue deux lignes en arabe", async () => {
    const f = composer({ ...base, seul: true, gestes: [ecrire("الاسم", "فاس"), clic("Menu")], demandees: { 0: "المدينة" } });
    const r = await passer(f, new Site(), [{ المدينة: "الرباط" }, { المدينة: "طنجة" }, { المدينة: "طنجة" }]);
    expect(r.resultats.map((x) => x.etat)).toEqual(["faite", "faite", "deja"]);
  });
});

describe("garder les flows", () => {
  const f = composer({ ...base, gestes: [clic("Menu")] });
  it("range, relit, enlève, pour cet utilisateur seulement", async () => {
    const d = join(mkdtempSync(join(tmpdir(), "flow-")), "p"), a = creerArmoire(d);
    expect(await a.lire()).toEqual([]);
    await Promise.all([a.ranger(f), a.ranger({ ...f, id: "b" })]);
    expect((await a.lire()).map((x) => x.id).sort()).toEqual([f.id, "b"].sort());
    expect(statSync(join(d, "flows.json")).mode & 0o777).toBe(0o600);
    await a.enlever("b");
    expect(await a.lire()).toEqual([f]);
  });
  it("met de côté un fichier abîmé au lieu de l'écraser", async () => {
    for (const contenu of ["{pas du json", JSON.stringify([f, { id: 3 }])]) {
      const d = mkdtempSync(join(tmpdir(), "flow-")), a = creerArmoire(d);
      writeFileSync(join(d, "flows.json"), contenu);
      await a.lire(); await a.ranger({ ...f, id: "neuf" });
      const copie = readdirSync(d).find((x) => x.includes("abime"));
      expect(copie && existsSync(join(d, copie)) && readFileSync(join(d, copie), "utf8")).toBe(contenu);
      expect((await a.lire())[0]!.id).toBe("neuf");
    }
  });
});
