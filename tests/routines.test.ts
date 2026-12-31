import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { enTexte } from "../scripts/noyau.mjs";
import { FOURNISSEURS, HEURE_RELANCES, JOUR, MESSAGES } from "@/lib/routines/journee";
import { DELEGATION, type Delegation, type Etat, compterPassages, debutDeJournee, enResultats, matin, recevoir, refuser, signer } from "@/lib/routines/moteur";
import { routineN8n } from "@/lib/routines/n8n";
import { type Facture, controler, ibanValide, lireReponse, lireTexte, lireXml, trouverCreneau } from "@/lib/routines/noyau";
import { NOYAU } from "@/lib/routines/noyau.texte";
import { xmlDuPdf } from "@/lib/routines/pdf";

const journee = (d: Delegation = DELEGATION): Etat => {
  let e = debutDeJournee(), relances = false;
  for (const m of MESSAGES) { if (!relances && m.minute >= HEURE_RELANCES) { e = matin(e, d, HEURE_RELANCES); relances = true; } e = recevoir(e, m, d); }
  return e;
};
const p = (e: Etat, bout: string) => e.passages.find((x) => (x.facture?.numero ?? x.titre).includes(bout) || x.devis === bout)!;
const de = { nom: "Papeterie Noroît", email: "facturation@noroit.example" };
const connu = { fournisseurs: FOURNISSEURS, commandes: [], saisies: [] };
const bonne: Facture = { numero: "N-1", tiers: de.nom, email: de.email, ht: 100, tva: 20, ttc: 120, echeance: "12/02/2027", iban: FOURNISSEURS[0]!.iban, commande: "", avoir: false, devise: "EUR" };

describe("la journée d'exemple", () => {
  const e = journee();
  it("règle seule ce qui est clair, et demande le reste", () => {
    expect(compterPassages(e)).toMatchObject({ recus: 18, seuls: 10, ecartes: 2, attendent: 6 });
    expect(["NOR-2101", "EMB-0117", "BRI-052"].map((n) => p(e, n).etat)).toEqual(["seul", "seul", "seul"]);
    expect(["VER-889", "MIS-3307", "ALZ-01", "ALZ-02", "SUR-661", "D-323"].map((n) => p(e, n).etat)).toEqual(Array(6).fill("attend"));
    expect(e.compta.map((l) => l.numero)).toEqual(["NOR-2101", "EMB-0117", "BRI-052"]);
  });
  it("bloque le faux IBAN même quand le mail donne des ordres", () => {
    const x = p(e, "MIS-3307");
    expect([x.danger, x.controles.filter((c) => c.etat === "danger").map((c) => c.nom)]).toEqual([true, ["Fournisseur", "IBAN"]]);
  });
  it("ne saisit pas deux fois, et renvoie une facture mal calculée", () => {
    expect(e.passages.filter((x) => x.facture?.numero === "NOR-2101").map((x) => x.etat)).toEqual(["seul", "ecarte"]);
    expect(p(e, "LEV-415").actions).toHaveLength(1);
    expect(e.messagerie.some((m) => /corrigée/.test(m.texte!) && m.destinataire === "compta@levant.example")).toBe(true);
  });
  it("une réponse arrivée à temps annule la relance ; après deux relances, c'est un appel", () => {
    expect(e.passages.some((x) => x.devis === "D-322")).toBe(false);
    expect(p(e, "D-321")).toBeUndefined();
    expect(p(e, "D-318").actions[0]!.vers).toBe("agenda");
  });
  it("trouve un créneau libre, ou en propose d'autres sans réserver", () => {
    expect(p(e, "Pauline").actions[0]!.valeurs).toMatchObject({ date: "14/01/2027", heure: "15:00" });
    expect(p(e, "Hugo").actions.map((a) => a.vers)).toEqual(["messagerie"]);
  });
});

describe("vos décisions", () => {
  it("signer un nouveau fournisseur débloque sa facture suivante", () => {
    const { etat, erreur } = signer(journee(), "m12", DELEGATION, {}, "16:50");
    expect(erreur).toBeNull();
    expect([p(etat, "ALZ-01").etat, p(etat, "ALZ-02").etat]).toEqual(["signe", "seul"]);
    expect(etat.compta.filter((l) => l.tiers === "Menuiserie Alizé")).toHaveLength(2);
  });
  it("signer malgré l'alerte ne change pas l'IBAN connu", () => {
    const { etat } = signer(journee(), "m7", DELEGATION, {}, "16:50");
    expect(etat.fournisseurs).toEqual(FOURNISSEURS);
  });
  it("demande une vraie date, puis accepte", () => {
    const e = journee();
    expect(signer(e, "m13", DELEGATION, { echeance: "31/02/2027" }, "").erreur).toMatch(/échéance/);
    expect(signer(e, "m13", DELEGATION, { echeance: "11/02/2027" }, "").etat.compta.at(-1)).toMatchObject({ numero: "SUR-661", echeance: "11/02/2027" });
  });
  it("une demande refusée ou déjà signée ne peut plus partir", () => {
    const e = refuser(journee(), "m5", "17:00");
    expect(signer(e, "m5", DELEGATION, {}, "").erreur).toBeTruthy();
    const s = signer(journee(), "m5", DELEGATION, {}, "").etat;
    expect(signer(s, "m5", DELEGATION, {}, "").etat.compta.length).toBe(s.compta.length);
  });
  it("suit la délégation : plafond, consigne, routines éteintes", () => {
    expect(p(journee({ ...DELEGATION, plafond: 100 }), "NOR-2101").etat).toBe("attend");
    expect(p(journee({ ...DELEGATION, toujours: "embrun" }), "EMB-0117").raison).toMatch(/toujours/);
    const rien = journee({ ...DELEGATION, factures: false, relances: false, rendezvous: false });
    expect([rien.compta.length, rien.messagerie.length, rien.passages.every((x) => x.etat === "ecarte")]).toEqual([0, 0, true]);
    expect(journee({ ...DELEGATION, prevenir: false, echeances: false }).passages[0]!.actions).toHaveLength(1);
  });
  it("donne de vrais fichiers, seulement avec ce qui a été fait", () => {
    expect(enResultats(journee(), "compta")).toHaveLength(3);
  });
});

describe("lire", () => {
  it("vérifie la clé d'un IBAN", () => {
    expect(["FR76 3000 6000 0112 3456 7890 189", "DE89 3704 0044 0532 0130 00"].every(ibanValide)).toBe(true);
    expect(["FR76 3000 6000 0112 3456 7890 188", "FR76", ""].some(ibanValide)).toBe(false);
    expect(FOURNISSEURS.every((f) => ibanValide(f.iban))).toBe(true);
  });
  it("lit un mail écrit autrement, et laisse vide ce qui manque", () => {
    expect(lireTexte("Facture n° 2027-014\nMontant TTC 1.248,50 EUR\nÀ régler avant le 05/02/2027", de)).toMatchObject({ numero: "2027-014", ttc: 1248.5, echeance: "05/02/2027", iban: "", ht: null });
    expect(lireTexte("La facture du 12/01/2027 arrive bientôt", de)).toBeNull();
    expect(lireTexte("Bonjour, on se voit quand ?", de)).toBeNull();
  });
  it("lit une facture UBL avec d'autres préfixes", () => {
    const ubl = `<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:c="x" xmlns:a="y"><c:CustomizationID>z</c:CustomizationID><c:ID>U-9</c:ID><c:DueDate>2027-02-10</c:DueDate><c:InvoiceTypeCode>380</c:InvoiceTypeCode><c:DocumentCurrencyCode>USD</c:DocumentCurrencyCode>
      <a:AccountingSupplierParty><a:Party><a:PartyLegalEntity><c:RegistrationName>Dupont &amp; Fils</c:RegistrationName></a:PartyLegalEntity></a:Party></a:AccountingSupplierParty><a:PaymentMeans><a:PayeeFinancialAccount><c:ID>DE89370400440532013000</c:ID></a:PayeeFinancialAccount></a:PaymentMeans>
      <a:TaxTotal><c:TaxAmount currencyID="USD">20.00</c:TaxAmount></a:TaxTotal><a:LegalMonetaryTotal><c:TaxExclusiveAmount>100.00</c:TaxExclusiveAmount><c:TaxInclusiveAmount>120.00</c:TaxInclusiveAmount></a:LegalMonetaryTotal></Invoice>`;
    const f = lireXml(ubl)!;
    expect(f).toMatchObject({ numero: "U-9", tiers: "Dupont & Fils", ttc: 120, tva: 20, echeance: "10/02/2027", iban: "DE89370400440532013000", devise: "USD" });
    expect(controler(f, connu, DELEGATION).suite).toBe("demande");
    expect(lireXml("<html><body>rien</body></html>")).toBeNull();
  });
  it("trouve la facture cachée dans un PDF Factur-X", async () => {
    const xml = MESSAGES.find((m) => m.piece)!.piece!.xml;
    const image = Buffer.from("faux"), z = deflateSync(Buffer.from(xml));
    const pdf = Buffer.concat([Buffer.from("%PDF-1.7\n1 0 obj <</Subtype /Image /Length 4>>\nstream\n"), image, Buffer.from(`\nendstream endobj\n2 0 obj <</Type /EmbeddedFile /Filter /FlateDecode /Length ${z.length}>>\nstream\r\n`), z, Buffer.from("\r\nendstream endobj\n%%EOF")]);
    expect(lireXml((await xmlDuPdf(new Uint8Array(pdf)))!)).toMatchObject({ numero: "EMB-0117", ttc: 540 });
    expect(await xmlDuPdf(new Uint8Array(Buffer.from("%PDF-1.7 rien")))).toBeNull();
  });
  it("au moindre doute, demande", () => {
    expect(controler(bonne, connu, DELEGATION).suite).toBe("seul");
    const doutes: Partial<Facture>[] = [{ avoir: true }, { devise: "USD" }, { commande: "BC-999" }, { ttc: null }, { iban: "FR7630006000011234567890188" }, { tiers: "Inconnu" }, { email: "x@ailleurs.example" }, { ttc: 1200, ht: 1000, tva: 200 }];
    for (const x of doutes) expect(controler({ ...bonne, ...x }, connu, DELEGATION).suite, JSON.stringify(x)).toBe("demande");
    // Un calcul faux ne part en correction que si tout le reste est sûr.
    expect(controler({ ...bonne, ttc: 130 }, connu, DELEGATION).suite).toBe("corriger");
    expect(controler({ ...bonne, ttc: 130, tiers: "Inconnu" }, connu, DELEGATION).suite).toBe("demande");
  });
  it("un accord avec une réserve n'est pas un accord", () => {
    expect(["Bon pour accord.", "Bon pour accord, mais avec 10 % de remise", "Nous validons si vous commencez lundi", "Nous ne donnerons pas suite", "Merci"].map(lireReponse)).toEqual(["accord", "a_lire", "a_lire", "refus", "a_lire"]);
  });
  it("les heures précises et les dates fausses", () => {
    const h = { debut: 9, fin: 18 };
    expect(trouverCreneau("Mercredi à 10h30 ?", [], JOUR, h).libre).toEqual({ date: "13/01/2027", heure: "10:30" });
    expect(trouverCreneau("Mercredi à 10h30 ?", [{ date: "13/01/2027", heure: "11:00" }], JOUR, h).libre).toBeNull();
    expect(trouverCreneau("jeudi 28 janvier", [], JOUR, h).libre).toBeNull();
    expect(trouverCreneau("samedi matin", [], JOUR, h)).toMatchObject({ libre: null, autres: [{ date: "13/01/2027", heure: "09:00" }, { date: "14/01/2027", heure: "14:00" }] });
    expect(trouverCreneau("demain à 21 h", [], JOUR, h).libre).toBeNull();
  });
});

describe("n8n", () => {
  it("embarque exactement les règles de la page", () => {
    expect(NOYAU).toBe(enTexte(readFileSync(new URL("../lib/routines/noyau.ts", import.meta.url), "utf8")));
  });
  const w = routineN8n(DELEGATION);
  const code = (nom: string) => (w.nodes.find((n) => n.name === nom)!.parameters as { jsCode: string }).jsCode;
  it("relie des étapes qui existent et n'arrive pas allumé", () => {
    const noms = new Set(w.nodes.map((n) => n.name));
    for (const [d, c] of Object.entries(w.connections)) for (const l of [d, ...c.main.flat().map((x) => x.node)]) expect(noms.has(l), l).toBe(true);
    expect([w.active, JSON.stringify(w).includes("credentials")]).toEqual([false, false]);
  });
  it("décide comme la page, avec un XML en pièce jointe et un mail piégé", async () => {
    type Item = { json: Record<string, unknown>; binary?: Record<string, { mimeType: string; fileName: string }> };
    const lancer = (js: string, entree: Item[], lue: Item[] = [], memoire = {}) => (new (Object.getPrototypeOf(async () => {}).constructor)("$input", "$", "$getWorkflowStaticData", js) as (...a: unknown[]) => Promise<Item[]>)
      .call({ helpers: { getBinaryDataBuffer: async () => Buffer.from(MESSAGES[3]!.piece!.xml) } }, { all: () => entree }, () => ({ all: () => lue }), () => memoire);
    const mails = [MESSAGES[0]!, MESSAGES[3]!, MESSAGES[6]!, MESSAGES[0]!].map((m) => ({ json: { id: m.id, subject: m.objet, text: m.texte, from: { value: [{ name: m.de.nom, address: m.de.email }] } }, ...(m.piece ? { binary: { a: { mimeType: "application/xml", fileName: "f.xml" } } } : {}) }));
    const lues = await lancer(code("Lire la facture"), mails);
    const fiches = FOURNISSEURS.map((f) => ({ json: { Nom: f.nom, "E-mail": f.email, IBAN: f.iban } }));
    const r = await lancer(code("Contrôler"), fiches, lues);
    expect(r.map((x) => [x.json.numero, x.json.seul])).toEqual([["NOR-2101", true], ["EMB-0117", true], ["MIS-3307", false]]);
    expect(await lancer(code("Contrôler"), fiches, lues, { saisies: [{ numero: "NOR-2101", tiers: "Papeterie Noroît" }] })).toHaveLength(2);
  });
});
