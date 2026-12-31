import { describe, expect, it } from "vitest";
import { repondreLocalement } from "@/lib/assistant-local";
import { type IdDestination, SOURCES } from "@/lib/catalogue";
import { versCsv } from "@/lib/csv";
import { EXEMPLE_TABLEAU, controler, decoder, decouper, lireFichier, proposerChamps, recetteFichier } from "@/lib/fichier";
import { CODE_LIGNES, versN8n } from "@/lib/n8n";
import { type Recette, defaut, estEmail, garder, lireDate, lireHeure, remplir, sourceDe, verifierRecette } from "@/lib/recette";
import { preparerLivrable, versEml, versIcs } from "@/lib/sorties";

const t = lireFichier(EXEMPLE_TABLEAU);
const vide = { recette: null, bilan: null };
const mail = recetteFichier(t, "messagerie", proposerChamps(t, "messagerie"));

describe("tableau de l'utilisateur", () => {
  it("lit guillemets, retours à la ligne et séparateurs", () => {
    expect(decouper('a;b\r\n"x;1";"dit ""oui""\nfin"\n\n')).toEqual([["a", "b"], ["x;1", 'dit "oui" fin']]);
    expect(decouper("nom,prix\nA,\"1,5\"")).toEqual([["nom", "prix"], ["A", "1,5"]]);
    expect(() => decouper('a;b\n"x;1')).toThrow(/guillemet/);
  });
  it("lit les CSV d'Excel en Windows-1252 et refuse un .xls avec un conseil", () => {
    expect(decoder(new Uint8Array([0xe9, 0x74, 0xe9]).buffer)).toBe("été");
    expect(decoder(new TextEncoder().encode("été").buffer as ArrayBuffer)).toBe("été");
    expect(() => decoder(new Uint8Array([0xd0, 0xcf, 3, 4]).buffer)).toThrow(/xlsx/);
  });
  it("devine types, statuts et identifiants, sans prendre un téléphone pour un nombre", () => {
    expect(t.source.colonnes.map((c) => [c.id, c.type])).toEqual([["client", "texte"], ["e_mail", "texte"], ["prestation", "texte"], ["montant", "nombre"], ["etat", "texte"]]);
    expect(t.source.colonnes[4]!.valeurs).toEqual(["À relancer", "Réglé"]);
    const x = lireFichier("Nom;Nom;Tél;2025\nA;B;0612345678;x").source.colonnes;
    expect(x.map((c) => c.libelle)).toEqual(["Nom", "Nom (2)", "Tél", "2025"]);
    expect(new Set(x.map((c) => c.id)).size).toBe(4);
    expect(x[2]!.type).toBe("texte");
  });
  it("refuse un tableau bancal au lieu de deviner", () => {
    expect(() => lireFichier("bonjour")).toThrow();
    expect(() => lireFichier("a;b")).toThrow();
    expect(() => lireFichier("a;b\n1;2;3")).toThrow(/ligne 2/);
    expect(lireFichier("a;b\n" + "1;2\n".repeat(230)).coupees).toBe(30);
  });
  it("propose un plan valable, que le chat sait affiner", () => {
    expect(verifierRecette(mail)).toEqual([]);
    const r = repondreLocalement("seulement plus de 500 € et à relancer", { ...vide, recette: mail }).recette!;
    expect(r.filtres).toEqual(expect.arrayContaining([{ colonne: "montant", operateur: "au_moins", valeur: "500" }, { colonne: "etat", operateur: "egal", valeur: "À relancer" }]));
  });
});

describe("formats", () => {
  it("vérifie adresses, dates et heures", () => {
    expect(["a@b.fr", "a b@c.fr", "a@b", "a@b.fr,c@d.fr", "a@b.fr\nBcc: x@y.fr"].map(estEmail)).toEqual([true, false, false, false, false]);
    expect([lireDate("31/12/2026"), lireDate("2026-02-03"), lireDate("31/02/2026"), lireDate("bientôt")]).toEqual([[2026, 12, 31], [2026, 2, 3], null, null]);
    expect([lireHeure("9h"), lireHeure("14:30"), lireHeure("14:30:00"), lireHeure("25h"), lireHeure("9")]).toEqual([[9, 0], [14, 30], [14, 30], null, null]);
  });
});

describe("fichiers livrés", () => {
  it("fait un brouillon lisible, sans en-tête injecté", () => {
    const eml = versEml({ destinataire: "a@b.fr", objet: "Relance été\r\nBcc: x@y.fr", texte: "Bonjour,\nçà va ?" });
    expect(eml).not.toMatch(/^Bcc:/m);
    expect(eml).toContain("X-Unsent: 1");
    expect(Buffer.from(eml.split("\r\n\r\n")[1]!, "base64").toString()).toBe("Bonjour,\r\nçà va ?");
    expect(() => versEml({ destinataire: "x", objet: "", texte: "" })).toThrow();
  });
  it("fait un agenda qui passe minuit et échappe le texte", () => {
    const ics = versIcs([{ personne: "Zoé, \nX", date: "31/12/2026", heure: "23h30", objet: "Point" }], new Date(0));
    expect(ics).toContain("DTSTART:20261231T233000");
    expect(ics).toContain("DTEND:20270101T003000");
    expect(ics).toContain("SUMMARY:Point (Zoé\\, \\nX)");
  });
  it("ne livre que les lignes faites", () => {
    const c = { destinataire: "a@b.fr", objet: "o", texte: "t" };
    expect(preparerLivrable("messagerie", [{ nom: "A", etat: "passee", detail: "" }])).toBeNull();
    expect(preparerLivrable("messagerie", [{ nom: "A", etat: "faite", detail: "", contenu: c }, { nom: "B", etat: "a_verifier", detail: "" }])!.bouton).toContain("(1)");
  });
});

/** Exécute le code du nœud n8n comme n8n le ferait. */
function dansN8n(r: Recette, csv: string, faites: string[] = []) {
  const code = versN8n(r).nodes.find((n) => n.name === "Trier et remplir")!.parameters as { jsCode: string };
  const lance = new Function("$input", "$getWorkflowStaticData", code.jsCode) as (i: unknown, m: unknown) => { json: { nom: string; champs: Record<string, string>; apercu: string; debut?: string; cle: string } }[];
  return lance({ first: () => ({ json: { data: csv } }) }, () => ({ faites })).map((x) => x.json);
}
const parIci = (r: Recette, csv: string) => {
  const src = sourceDe(r);
  return lireFichier(csv).lignes.map((l) => l).filter((l) => garder(l, r.filtres)).flatMap((l) => {
    const c = r.champs.map((x) => ({ id: x.champ, ...remplir(x.valeur, l) }));
    const formats: Record<string, "email" | "date" | "heure"> = { destinataire: "email", date: "date", heure: "heure" };
    return c.some((x) => x.manquants.length || defaut({ format: formats[x.id] }, x.texte.trim())) ? [] : [{ nom: l[src.nomLigne], champs: Object.fromEntries(c.map((x) => [x.id, x.texte])) }];
  });
};

describe("export n8n", () => {
  it("donne les mêmes lignes que Paraphe", () => {
    const csv = EXEMPLE_TABLEAU.replace(/\t/g, ";");
    for (const filtres of [[], [{ colonne: "montant", operateur: "au_moins" as const, valeur: "500" }], [{ colonne: "etat", operateur: "different" as const, valeur: "réglé" }], [{ colonne: "client", operateur: "contient" as const, valeur: "du vallon" }]]) {
      const r = { ...mail, filtres };
      expect(dansN8n(r, csv).map(({ nom, champs }) => ({ nom, champs }))).toEqual(parIci(r, csv));
    }
    const rdv = "Nom;Date;Heure\nA;31/12/2026;9h30\nB;31/02/2026;9h\nC;01/01/2027;\nD;2027-01-02;14:00";
    const tr = lireFichier(rdv);
    const r = recetteFichier(tr, "agenda", proposerChamps(tr, "agenda"));
    expect(verifierRecette(r)).toEqual([]);
    const sortie = dansN8n(r, rdv);
    expect(sortie.map(({ nom, champs }) => ({ nom, champs }))).toEqual(parIci(r, rdv));
    expect(sortie.map((x) => x.debut)).toEqual(["2026-12-31T09:30:00", "2027-01-02T14:00:00"]);
  });
  it("accepte aussi les trois dossiers d'exemple", () => {
    const r = repondreLocalement("Relance par mail les devis sans réponse depuis plus de 10 jours", vide).recette!;
    const csv = versCsv([SOURCES.devis.colonnes.map((c) => c.libelle), ["D-1", "Zoé", "z@z.example", "Toit", "1 200,00 €", "12", "Envoyé"], ["D-2", "Léo", "l@l.example", "Mur", "90,00 €", "3", "Envoyé"]]);
    expect(dansN8n(r, csv).map((x) => x.nom)).toEqual(["Zoé"]);
  });
  it("ne repropose pas une ligne déjà faite, ni un doublon du fichier", () => {
    const csv = "Client;E-mail\nA;a@x.fr\nB;b@x.fr\nA;A@x.fr";
    const x = lireFichier(csv);
    const r = recetteFichier(x, "messagerie", proposerChamps(x, "messagerie"));
    const un = dansN8n(r, csv);
    expect(un.map((l) => l.nom)).toEqual(["A", "B"]);
    expect(dansN8n(r, csv, [un[0]!.cle]).map((l) => l.nom)).toEqual(["B"]);
    expect(controler(x, r)).toEqual([expect.stringContaining("en double : A")]);
  });
  it("échappe le contenu affiché et ne contient aucun identifiant", () => {
    const csv = "Client;E-mail\n<img src=x onerror=alert(1)>;a@b.fr";
    const x = lireFichier(csv);
    const r = recetteFichier(x, "messagerie", proposerChamps(x, "messagerie"));
    expect(dansN8n(r, csv)[0]!.apercu).not.toContain("<img");
    for (const id of ["messagerie", "agenda", "compta"] as IdDestination[]) {
      const w = versN8n({ ...r, destination: id });
      expect(JSON.stringify(w)).not.toContain("credentials");
      expect(w.active).toBe(false);
      const noms = new Set(w.nodes.map((n) => n.name));
      for (const [de, c] of Object.entries(w.connections)) { expect(noms.has(de)).toBe(true); c.main.flat().forEach((l) => expect(noms.has(l.node)).toBe(true)); }
    }
    expect(CODE_LIGNES).not.toMatch(/fetch|require|process/);
  });
});
