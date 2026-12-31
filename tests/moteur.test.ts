import { describe, expect, it } from "vitest";
import { EXEMPLES } from "@/lib/assistant";
import { repondreLocalement } from "@/lib/assistant-local";
import type { Champ } from "@/lib/catalogue";
import { type Decision, type DemandeSignature, type Evenement, type Pilote, executer } from "@/lib/moteur";
import type { Ligne } from "@/lib/recette";

const recette = repondreLocalement(EXEMPLES[1].demande, { recette: null, bilan: null }).recette!;
const devis = (client: string, email = `${client}@x.example`, jours = "20"): Ligne =>
  ({ numero: `D-${client}`, client, email, chantier: "Toit", montant: "10,00 €", jours, statut: "Envoyé" });

class Faux implements Pilote {
  form: Record<string, string> = {};
  envoyes: Ligne[] = [];
  clics = 0;
  bouton = "Envoyer le message";
  perd = false;
  casse: string | null = null;
  constructor(public lignes: Ligne[]) {}
  async ouvrir() { this.form = {}; }
  async lireTableau() { return { lignes: this.lignes, retrouves: [] }; }
  async lireListe() { return this.envoyes; }
  async saisir(c: Champ, v: string) { if (this.casse && v.includes(this.casse)) throw new Error("Champ introuvable."); this.form[c.id] = v; return null; }
  async lireChamp(c: Champ) { return this.form[c.id] ?? ""; }
  async viserBouton() { return { libelle: this.bouton, retrouve: null }; }
  async cliquer() { this.clics++; if (!this.perd) this.envoyes.push({ ...this.form }); }
}

async function lancer(p: Faux, reponses: Decision[] | ((d: DemandeSignature, n: number) => Decision), signal?: AbortSignal) {
  const demandes: DemandeSignature[] = [];
  const evenements: Evenement[] = [];
  const bilan = await executer(recette, {
    pilote: p, signal, attenteResultat: 0, emettre: (e) => evenements.push(e),
    signer: async (d) => {
      demandes.push(d);
      const r = typeof reponses === "function" ? reponses(d, demandes.length) : reponses[demandes.length - 1];
      if (!r) throw new Error("signature inattendue");
      return r;
    },
  });
  return { bilan, demandes, evenements, etats: bilan.resultats.map((r) => r.etat) };
}

describe("moteur", () => {
  it("ne clique jamais sans accord", async () => {
    const p = new Faux([devis("a"), devis("b")]);
    const r = await lancer(p, ["passer", "arreter"]);
    expect(p.clics).toBe(0);
    expect(r.bilan.etat).toBe("arrete");
    expect(r.etats).toEqual(["passee"]);
  });
  it("s'arrête si le nom à exclure n'existe pas", async () => {
    const p = new Faux([devis("Garage Mistral"), devis("Zoé")]);
    const r = await executer({ ...recette, filtres: [{ colonne: "client", operateur: "different", valeur: "Garage Mistrall" }] }, { pilote: p, signer: async () => "tout_signer", emettre: () => {} });
    expect([p.clics, r.etat]).toEqual([0, "echec"]);
    expect(r.message).toContain("Vouliez-vous dire « Garage Mistral »");
  });
  it("signe ligne par ligne puis tout", async () => {
    const p = new Faux([devis("a"), devis("b"), devis("c")]);
    const r = await lancer(p, ["signer", "tout_signer"]);
    expect(p.clics).toBe(3);
    expect(r.demandes).toHaveLength(2);
    expect(r.etats).toEqual(["faite", "faite", "faite"]);
  });
  it("redemande si le formulaire change pendant la lecture, et envoie ce qui a été signé", async () => {
    const p = new Faux([devis("a")]);
    const r = await lancer(p, (_, n) => { if (n === 1) p.form.objet = "Autre objet"; return "signer"; });
    expect(r.demandes).toHaveLength(2);
    expect(r.demandes[1]!.motif).toContain("a changé");
    expect(r.demandes[1]!.contenu[1]!.valeur).toBe("Autre objet");
    expect(p.envoyes[0]!.objet).toBe("Autre objet");
    expect(r.etats).toEqual(["faite"]);
  });
  it("« tout signer » ne couvre pas un autre bouton", async () => {
    const p = new Faux([devis("a"), devis("b")]);
    const r = await lancer(p, (_, n) => { if (n === 1) queueMicrotask(() => { p.bouton = "Envoyer à tous"; }); return n === 1 ? "tout_signer" : "passer"; });
    expect(r.demandes).toHaveLength(2);
    expect(p.clics).toBe(1);
  });
  it("met de côté les lignes incomplètes", async () => {
    const p = new Faux([devis("a", ""), devis("b")]);
    const r = await lancer(p, ["signer"]);
    expect(r.etats).toEqual(["incomplete", "faite"]);
    expect(r.bilan.resultats[0]!.detail).toContain("E-mail");
  });
  it("ne refait pas ce qui est déjà fait", async () => {
    const p = new Faux([devis("a")]);
    await lancer(p, ["signer"]);
    const r = await lancer(p, []);
    expect(r.etats).toEqual(["deja"]);
    expect(p.clics).toBe(1);
  });
  it("sans preuve, la ligne est à vérifier et n'est pas recommencée", async () => {
    const p = new Faux([devis("a")]);
    p.perd = true;
    const r = await lancer(p, ["signer"]);
    expect(r.etats).toEqual(["a_verifier"]);
    expect(p.clics).toBe(1);
  });
  it("une ligne en échec ne bloque pas la suivante", async () => {
    const p = new Faux([devis("a"), devis("b")]);
    p.casse = "a@x";
    expect((await lancer(p, ["signer"])).etats).toEqual(["echec", "faite"]);
  });
  it("s'arrête pendant la signature sans rien envoyer", async () => {
    const p = new Faux([devis("a")]);
    const ac = new AbortController();
    const r = await lancer(p, () => { ac.abort(); return "signer"; }, ac.signal);
    expect(r.bilan.etat).toBe("arrete");
    expect(p.clics).toBe(0);
  });
  it("refuse une recette invalide et gère zéro ligne", async () => {
    const o = { pilote: new Faux([]), emettre: () => {}, signer: async () => "signer" as const };
    expect((await executer({ ...recette, champs: [] }, o)).etat).toBe("echec");
    expect((await executer(recette, o)).message).toContain("Aucune ligne");
  });
});
