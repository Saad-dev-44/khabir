import { describe, expect, it } from "vitest";
import { EXEMPLES } from "@/lib/assistant";
import { fusionner, lireConditions, repondreLocalement } from "@/lib/assistant-local";
import { DESTINATIONS, SOURCES } from "@/lib/catalogue";
import { versCsv } from "@/lib/csv";
import { calculerGains } from "@/lib/gains";
import { prendre } from "@/lib/quota";
import { type Recette, etapes, garder, remplir, verifierRecette } from "@/lib/recette";
import { lireNombre, plusRessemblant } from "@/lib/texte";

const vide = { recette: null, bilan: null };
const plan = (t: string, recette: Recette | null = null) => repondreLocalement(t, { recette, bilan: null }).recette;

describe("nombres", () => {
  it.each([["1 248,50 €", 1248.5], ["48\u202f200,00\u00a0€", 48200], ["1.248,50", 1248.5], ["1.500", 1500], ["12.5", 12.5], ["21", 21], ["12/01/2027", null], ["", null], ["F-2041", null]])(
    "%s", (t, n) => expect(lireNombre(t)).toBe(n));
});

describe("reconnaissance des éléments renommés", () => {
  it("retrouve le bon champ", () => {
    expect(plusRessemblant("Numéro de facture", ["Échéance (date)", "Montant total TTC", "Fournisseur (nom)", "Numéro facture"])).toBe(3);
  });
  it("ne confond pas valider et brouillon", () => {
    expect(plusRessemblant("Envoyer le message", ["Garder en brouillon", "Envoyer ce message"])).toBe(1);
    expect(plusRessemblant("Envoyer le message", ["Garder en brouillon", "Supprimer"])).toBe(-1);
  });
  it("retrouve un libellé allongé, mais refuse un sens contraire", () => {
    expect(plusRessemblant("E-mail", ["N° devis", "Adresse e-mail"])).toBe(1);
    expect(plusRessemblant("E-mail", ["E-mail du client", "E-mail du service comptable"])).toBe(-1);
    expect(plusRessemblant("Envoyer le message", ["Ne pas envoyer le message"])).toBe(-1);
    expect(plusRessemblant("Enregistrer l'écriture", ["Supprimer l'écriture"])).toBe(-1);
  });
  it("s'abstient si deux éléments se valent", () => {
    expect(plusRessemblant("Montant TTC", ["Montant TTC 1", "Montant TTC 2"])).toBe(-1);
  });
});

describe("recette", () => {
  const base = plan(EXEMPLES[0].demande)!;
  it("les trois exemples donnent un plan valide", () => {
    for (const e of EXEMPLES) { const r = plan(e.demande); expect(r).not.toBeNull(); expect(verifierRecette(r!)).toEqual([]); }
  });
  it("refuse ce qui sort du catalogue", () => {
    expect(verifierRecette({ ...base, filtres: [{ colonne: "iban", operateur: "egal", valeur: "x" }] })).toHaveLength(1);
    expect(verifierRecette({ ...base, champs: base.champs.slice(1) })).toHaveLength(1);
    expect(verifierRecette({ ...base, champs: base.champs.map((c) => ({ ...c, valeur: "{{secret}}" })) })).toHaveLength(4);
    expect(verifierRecette({ ...base, champs: base.champs.map((c) => ({ ...c, valeur: "{{Numero}}" })) })).toHaveLength(4);
    expect(verifierRecette({ ...base, filtres: [{ colonne: "statut", operateur: "egal", valeur: "Inconnu" }] })).toHaveLength(1);
    expect(verifierRecette({ ...base, filtres: [{ colonne: "montant", operateur: "au_moins", valeur: "beaucoup" }] })).toHaveLength(1);
  });
  it("la signature est toujours juste avant la validation", () => {
    for (const e of EXEMPLES) {
      const ids = etapes(plan(e.demande)!).map((x) => x.id);
      expect(ids.indexOf("signer")).toBe(ids.indexOf("valider") - 1);
    }
  });
  it("remplit sans interpréter le contenu des cellules", () => {
    expect(remplir("{{a}} {{b}}", { a: "{{b}}", b: "$&" })).toEqual({ texte: "{{b}} $&", manquants: [] });
    expect(remplir("{{a}}", { a: " " }).manquants).toEqual(["a"]);
  });
  it("filtre", () => {
    const l = { montant: "500,00 €", statut: "À saisir" };
    const t = (operateur: "au_moins" | "au_plus" | "egal" | "different", colonne: string, valeur: string) => garder(l, [{ colonne, operateur, valeur }]);
    expect(t("au_moins", "montant", "500")).toBe(true);
    expect(t("au_moins", "montant", "501")).toBe(false);
    expect(t("egal", "statut", "a saisir")).toBe(true);
    expect(t("different", "statut", "À saisir")).toBe(false);
    expect(garder({ montant: "" }, [{ colonne: "montant", operateur: "au_plus", valeur: "10" }])).toBe(false);
  });
});

describe("assistant local", () => {
  it("lit les conditions", () => {
    expect(lireConditions("factures de plus de 1 000 €", SOURCES.factures)).toEqual([{ colonne: "montant", operateur: "au_moins", valeur: "1000" }]);
    expect(lireConditions("factures de moins de 1 500,50 €", SOURCES.factures)).toEqual([{ colonne: "montant", operateur: "au_plus", valeur: "1500,5" }]);
    expect(lireConditions("depuis plus de 10 jours", SOURCES.devis)).toEqual([{ colonne: "jours", operateur: "au_moins", valeur: "10" }]);
    expect(lireConditions("depuis 15 jours", SOURCES.devis)).toEqual([{ colonne: "jours", operateur: "au_moins", valeur: "15" }]);
    expect(lireConditions("au moins 3 ans d'expérience", SOURCES.candidatures)).toEqual([{ colonne: "experience", operateur: "au_moins", valeur: "3" }]);
    expect(lireConditions("les factures payées", SOURCES.factures)).toEqual([{ colonne: "statut", operateur: "egal", valeur: "Payée" }]);
    expect(lireConditions("sauf Garage Mistral", SOURCES.devis)).toEqual([{ colonne: "client", operateur: "different", valeur: "Garage Mistral" }]);
    expect(lireConditions("les devis", SOURCES.devis)).toEqual([]);
  });
  it("modifie le plan en gardant les autres conditions", () => {
    const r = plan(EXEMPLES[1].demande)!;
    expect(r.filtres).toHaveLength(2);
    const r2 = plan("seulement au-dessus, plus de 15 jours", r)!;
    expect(r2.filtres.find((x) => x.colonne === "jours")?.valeur).toBe("15");
    expect(r2.filtres).toHaveLength(2);
    const r3 = plan("sauf Garage Mistral", r2)!;
    const r4 = plan("sauf SCI Bellerive", r3)!;
    expect(r4.filtres.filter((x) => x.operateur === "different")).toHaveLength(2);
  });
  it("dit non à ce qu'il ne sait pas faire", () => {
    for (const t of ["Paie toutes les factures", "supprime les devis", "bonjour", "Crée un rendez-vous pour les factures", ""]) expect(plan(t)).toBeNull();
  });
  it("explique une étape et une ligne", () => {
    const recette = plan(EXEMPLES[1].demande);
    expect(repondreLocalement("explique l'étape 6", { recette, bilan: null }).reponse).toContain("accord");
    const bilan = { etat: "termine" as const, message: "", resultats: [{ nom: "Hôtel du Phare", etat: "incomplete" as const, detail: "information manquante (E-mail)." }] };
    expect(repondreLocalement("Pourquoi Hôtel du Phare n'est pas parti ?", { recette, bilan }).reponse).toContain("E-mail");
  });
  it("comprend un autre chemin", () => {
    expect(plan("Envoie un mail aux candidats en présélection")?.destination).toBe("messagerie");
    expect(plan("Écris aux fournisseurs dont la facture est en litige")).toMatchObject({ destination: "messagerie", filtres: [{ valeur: "En litige" }] });
  });
  it("répond même sans contexte", () => expect(repondreLocalement("aide", vide).reponse).toContain("Je lis"));
  it("fusionne", () => expect(fusionner([{ colonne: "statut", operateur: "egal", valeur: "Payée" }], [{ colonne: "statut", operateur: "different", valeur: "Payée" }])).toHaveLength(1));
});

it("gains", () => {
  const g = calculerGains({ lignesParMois: 120, minutesAvant: 6, minutesApres: 1, coutHoraire: 30, coutMensuel: 100, miseEnPlace: 1000 });
  expect(g).toEqual({ heuresParMois: 10, netParMois: 200, premiereAnnee: 1400, rembourseEnMois: 5 });
  expect(calculerGains({ lignesParMois: 1, minutesAvant: 1, minutesApres: 1, coutHoraire: 30, coutMensuel: 100, miseEnPlace: 1000 }).rembourseEnMois).toBeNull();
});

it("le CSV neutralise les formules", () => {
  expect(versCsv([["=1+1", 'a"b', "x;y"]])).toBe("\uFEFF'=1+1;\"a\"\"b\";\"x;y\"\r\n");
});

it("quota par minute puis par jour", () => {
  const t = Date.UTC(2030, 0, 1, 12);
  for (let i = 0; i < 8; i++) expect(prendre("a", 9, t)).toBe(true);
  expect(prendre("a", 9, t)).toBe(false);
  expect(prendre("b", 9, t)).toBe(true);
  expect(prendre("c", 9, t)).toBe(false);
  expect(prendre("a", 9, t + 86_400_000)).toBe(true);
});

it("les clés anti-doublon existent", () => {
  for (const d of Object.values(DESTINATIONS)) for (const k of d.cle) expect(d.champs.some((c) => c.id === k)).toBe(true);
});
