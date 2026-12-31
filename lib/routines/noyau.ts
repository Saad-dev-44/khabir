/**
 * Les décisions des routines : lire une facture, la contrôler, savoir quand relancer, trouver un créneau.
 * Ce fichier n'importe rien : le même texte tourne ici et dans le workflow n8n (voir noyau.texte.ts).
 */
export interface Facture {
  numero: string; tiers: string; email: string; ht: number | null; tva: number | null; ttc: number | null;
  echeance: string; iban: string; commande: string; avoir: boolean; devise: string;
}
export interface Fournisseur { nom: string; email: string; iban: string }
export interface Commande { numero: string; fournisseur: string; montant: number }
export interface Controle { nom: string; etat: "ok" | "demande" | "danger"; detail: string }
export interface Limites { plafond: number; toujours: string }
export interface Verdict { suite: "seul" | "demande" | "ecarte" | "corriger"; raison: string; danger: boolean; manque: ("numero" | "tiers" | "ttc" | "echeance")[]; controles: Controle[] }

export const simple = (t: string): string => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9@.]+/g, " ").trim();
export const euros = (n: number): string => `${n.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+,)/g, " ")} €`;
export const enNombre = (t: string): number | null => {
  let s = t.replace(/[\s\u00a0\u202f€]|EUR/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
};
const deux = (n: number) => String(n).padStart(2, "0");
export const jourDe = (d: Date): string => `${deux(d.getUTCDate())}/${deux(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
/** « 12/01/2027 » ou « 2027-01-12 » ou « 20270112 » -> date UTC ; null si elle n'existe pas. */
export const enDate = (t: string): Date | null => {
  const m = /^(?:(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})|(\d{4})-?(\d{2})-?(\d{2}))$/.exec(t.trim());
  if (!m) return null;
  const [a, mo, j] = m[4] ? [+m[4], +m[5]!, +m[6]!] : [+m[3]!, +m[2]!, +m[1]!];
  const d = new Date(Date.UTC(a, mo - 1, j));
  return d.getUTCMonth() === mo - 1 && d.getUTCDate() === j ? d : null;
};

const TAILLES: Record<string, number> = { FR: 27, MC: 27, IT: 27, BE: 16, DE: 22, ES: 24, LU: 20, NL: 18, PT: 25, CH: 21, GB: 22, IE: 22 };
export const nettoyerIban = (t: string): string => t.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
/** La clé d'un IBAN se vérifie par le calcul : une faute de frappe se voit tout de suite. */
export const ibanValide = (t: string): boolean => {
  const s = nettoyerIban(t);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s) || (TAILLES[s.slice(0, 2)] ?? s.length) !== s.length) return false;
  let reste = 0;
  for (const c of s.slice(4) + s.slice(0, 4)) for (const x of /\d/.test(c) ? c : String(c.charCodeAt(0) - 55)) reste = (reste * 10 + Number(x)) % 97;
  return reste === 1;
};

/** Une facture écrite dans un mail. Ce qui n'est pas trouvé reste vide : rien n'est deviné. */
export function lireTexte(texte: string, de: { nom: string; email: string }): Facture | null {
  const t = texte.replace(/[\u00a0\u202f]/g, " ");
  const numero = /factures?\s*(?:n(?:\s*[°º]|o(?![\p{L}\p{N}])|\.|\s)\s*\.?\s*)?:?\s*(?!\d{1,2}\/\d{1,2}\/)((?=[A-Z0-9/-]*\d)[A-Z0-9][A-Z0-9/-]{2,29})/iu.exec(t)?.[1]?.replace(/[-/]+$/, "") ?? "";
  const somme = (mots: string) => { const m = new RegExp(`(?:${mots})[^\\d\\n]{0,24}?(?:\\d{1,2}(?:[.,]\\d)?\\s*%[^\\d\\n]{0,12})?(-?\\d[\\d .]*(?:,\\d{1,2}|\\.\\d{2})?)\\s*(?:€|EUR)`, "i").exec(t); return m ? enNombre(m[1]!) : null; };
  const ttc = somme("total\\s+ttc|montant\\s+ttc|net\\s+à\\s+payer|ttc");
  if (!/factur/i.test(t) || (!numero && ttc === null)) return null;
  const brut = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]){11,30}/.exec(t)?.[0].replace(/ /g, "") ?? "";
  const e = enDate(/(?:échéance|à\s+régler\s+(?:avant|pour)\s+le|payable\s+(?:avant\s+)?le)\s*:?\s*(?:le\s+)?(\d{1,2}[/.-]\d{1,2}[/.-]\d{4})/i.exec(t)?.[1] ?? "");
  return {
    numero, tiers: de.nom, email: de.email, ttc, ht: somme("total\\s+ht|montant\\s+ht|sous-total|\\bht"), tva: somme("tva"),
    echeance: e ? jourDe(e) : "", iban: brut.slice(0, TAILLES[brut.slice(0, 2)] ?? brut.length),
    commande: /commande\s*(?:n(?:\s*[°º]|o(?![\p{L}\p{N}])|\.|\s)\s*\.?\s*)?:?\s*((?=[A-Z0-9/-]*\d)[A-Z0-9][A-Z0-9/-]{1,29})/iu.exec(t)?.[1] ?? "", avoir: /\bavoir\s+n/i.test(t), devise: "EUR",
  };
}

/** Une facture électronique : les deux formats XML de la réforme, CII (celui de Factur-X) et UBL. */
export function lireXml(xml: string): Facture | null {
  const x = xml.replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, c: string) => c.replace(/&/g, "&amp;").replace(/</g, "&lt;"));
  const dans = (source: string, ...noms: string[]): string => noms.reduce((s, n) => new RegExp(`<(?:[\\w.-]+:)?${n}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w.-]+:)?${n}\\s*>`).exec(s)?.[1] ?? "", source);
  const mot = (...noms: string[]) => dans(x, ...noms).replace(/<[^>]*>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const chiffre = (...noms: string[]) => { const v = mot(...noms); return /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : null; };
  const date = (v: string) => { const d = enDate(v.replace(/[T+Z].*$/, "")); return d ? jourDe(d) : ""; };
  if (/<(?:[\w.-]+:)?CrossIndustryInvoice[\s>]/.test(x)) {
    const s = "SpecifiedTradeSettlementHeaderMonetarySummation";
    return {
      numero: mot("ExchangedDocument", "ID"), tiers: mot("SellerTradeParty", "Name"), email: mot("SellerTradeParty", "EmailURIUniversalCommunication", "URIID"),
      ht: chiffre(s, "TaxBasisTotalAmount"), tva: chiffre(s, "TaxTotalAmount"), ttc: chiffre(s, "GrandTotalAmount"),
      echeance: date(mot("SpecifiedTradePaymentTerms", "DueDateDateTime", "DateTimeString")), iban: nettoyerIban(mot("PayeePartyCreditorFinancialAccount", "IBANID")),
      commande: mot("BuyerOrderReferencedDocument", "IssuerAssignedID"), avoir: mot("ExchangedDocument", "TypeCode") === "381", devise: mot("InvoiceCurrencyCode") || "EUR",
    };
  }
  const racine = /<(?:[\w.-]+:)?(Invoice|CreditNote)[\s>]/.exec(x)?.[1];
  if (!racine || !/urn:oasis:names:specification:ubl/.test(x)) return null;
  const v = "AccountingSupplierParty", corps = x.replace(/<(?:[\w.-]+:)?UBLExtensions[\s\S]*?<\/(?:[\w.-]+:)?UBLExtensions>/, "");
  return {
    numero: dans(corps, "ID").trim(), tiers: mot(v, "PartyLegalEntity", "RegistrationName") || mot(v, "PartyName", "Name"), email: mot(v, "ElectronicMail"),
    ht: chiffre("LegalMonetaryTotal", "TaxExclusiveAmount"), tva: chiffre("TaxTotal", "TaxAmount"), ttc: chiffre("LegalMonetaryTotal", "TaxInclusiveAmount"),
    echeance: date(mot("DueDate") || mot("PaymentDueDate")), iban: nettoyerIban(mot("PayeeFinancialAccount", "ID")),
    commande: mot("OrderReference", "ID"), avoir: racine === "CreditNote" || mot("InvoiceTypeCode") === "381", devise: mot("DocumentCurrencyCode") || "EUR",
  };
}

const domaine = (e: string) => e.split("@")[1]?.toLowerCase() ?? "";
/** Les contrôles, dans l'ordre où une personne prudente les ferait. Un seul doute suffit pour demander. */
export function controler(f: Facture, connu: { fournisseurs: readonly Fournisseur[]; commandes: readonly Commande[]; saisies: readonly { numero: string; tiers: string }[] }, l: Limites): Verdict {
  const c: Controle[] = [];
  const noter = (nom: string, etat: Controle["etat"], detail: string) => { c.push({ nom, etat, detail }); };
  const manque = (["numero", "tiers", "ttc", "echeance"] as const).filter((k) => f[k] === null || f[k] === "");
  const fini = (suite: Verdict["suite"], raison: string): Verdict => ({ suite, raison, danger: c.some((x) => x.etat === "danger"), manque: [...manque], controles: c });
  const noms = { numero: "le numéro", tiers: "le fournisseur", ttc: "le montant", echeance: "l'échéance" };

  if (f.numero && connu.saisies.some((s) => simple(s.numero) === simple(f.numero) && simple(s.tiers) === simple(f.tiers))) {
    noter("Doublon", "demande", `${f.numero} est déjà en comptabilité.`);
    return fini("ecarte", `${f.numero} est déjà saisie. Je ne la compte pas deux fois.`);
  }
  noter("Doublon", "ok", "Jamais saisie.");
  if (manque.length) noter("Informations", "demande", `Il manque ${manque.map((k) => noms[k]).join(" et ")}.`); else noter("Informations", "ok", "Numéro, fournisseur, montant et échéance sont là.");

  const f0 = connu.fournisseurs.find((x) => simple(x.nom) === simple(f.tiers));
  if (!f0) noter("Fournisseur", "demande", f.tiers ? `${f.tiers} : première facture.` : "Fournisseur inconnu.");
  else if (f.email && domaine(f.email) !== domaine(f0.email)) noter("Fournisseur", "danger", `L'adresse ${f.email} n'est pas celle que vous connaissez.`);
  else noter("Fournisseur", "ok", `${f0.nom} est connu.`);

  if (f.iban && !ibanValide(f.iban)) noter("IBAN", "danger", "La clé de l'IBAN est fausse.");
  else if (f0?.iban && f.iban && nettoyerIban(f0.iban) !== nettoyerIban(f.iban)) noter("IBAN", "danger", `L'IBAN a changé : il finit par ${f.iban.slice(-4)}, et non ${nettoyerIban(f0.iban).slice(-4)}. Appelez ${f0.nom} au numéro que vous avez déjà, pas à celui du mail.`);
  else noter("IBAN", "ok", f.iban ? (f0 ? "Le même que d'habitude." : "La clé est juste.") : "Absent de la facture : celui de votre fichier ne change pas.");

  const complet = f.ht !== null && f.tva !== null && f.ttc !== null;
  const faux = complet && Math.abs(f.ht! + f.tva! - f.ttc!) > 0.02;
  if (faux) noter("Calcul", "demande", `${euros(f.ht!)} + ${euros(f.tva!)} ne font pas ${euros(f.ttc!)}.`);
  else noter("Calcul", "ok", complet ? "HT + TVA = TTC." : "HT ou TVA absents : rien à recalculer.");
  if (f.avoir) noter("Nature", "demande", "C'est un avoir, pas une facture.");
  if (f.devise !== "EUR") noter("Devise", "demande", `La facture est en ${f.devise}.`);

  let commandee = false;
  if (f.commande) {
    const b = connu.commandes.find((x) => simple(x.numero) === simple(f.commande));
    if (!b) noter("Commande", "demande", `Je ne trouve pas la commande ${f.commande}.`);
    else if (simple(b.fournisseur) !== simple(f.tiers)) noter("Commande", "demande", `La commande ${b.numero} est chez ${b.fournisseur}.`);
    else if (f.ttc === null || Math.abs(b.montant - f.ttc) > 0.02) noter("Commande", "demande", `La commande ${b.numero} est de ${euros(b.montant)}.`);
    else { commandee = true; noter("Commande", "ok", `Même montant que la commande ${b.numero}, que vous avez signée.`); }
  }
  if (f.ttc !== null) {
    if (f.ttc <= l.plafond) noter("Plafond", "ok", `Sous ${euros(l.plafond)}.`);
    else if (commandee) noter("Plafond", "ok", `Au-dessus de ${euros(l.plafond)}, mais déjà signé à la commande.`);
    else noter("Plafond", "demande", `${euros(f.ttc)} dépasse ${euros(l.plafond)}.`);
  }
  const voulu = l.toujours.split(",").map(simple).find((n) => n && simple(f.tiers).includes(n));
  if (voulu) noter("Votre consigne", "demande", `Vous voulez toujours voir ${f.tiers}.`);

  const doutes = c.filter((x) => x.etat !== "ok");
  if (doutes.length === 1 && faux && f.email) return fini("corriger", `${doutes[0]!.detail} Je demande une facture corrigée.`);
  const grave = doutes.find((x) => x.etat === "danger") ?? doutes[0];
  return grave ? fini("demande", grave.detail) : fini("seul", f.commande ? "Tout concorde avec votre commande." : "Tous les contrôles sont bons.");
}

export interface Devis { numero: string; client: string; email: string; chantier: string; montant: number; jours: number; relances: number; etat: "envoye" | "accepte" | "refuse" }
/** Quoi faire d'un devis ce matin. La dernière étape n'est plus un mail : c'est un appel à passer. */
export function relancer(d: Devis, etapes: readonly number[]): { quoi: "rien" | "mail" | "appel"; rang: number } {
  const seuil = etapes[d.relances];
  if (d.etat !== "envoye" || seuil === undefined || d.jours < seuil) return { quoi: "rien", rang: d.relances };
  return { quoi: d.relances === etapes.length - 1 ? "appel" : "mail", rang: d.relances + 1 };
}
export function texteRelance(d: Devis, rang: number): { objet: string; texte: string } {
  const debut = rang <= 1
    ? `Vous avez reçu notre devis ${d.numero} (${d.chantier}, ${euros(d.montant)} HT) il y a ${d.jours} jours.\nAvez-vous pu le regarder ?`
    : `Je reviens vers vous pour le devis ${d.numero} (${d.chantier}).\nY a-t-il un point qui vous retient ? Nous pouvons l'ajuster ensemble.`;
  return { objet: rang <= 1 ? `Votre devis ${d.numero}` : `Votre devis ${d.numero} : une question ?`, texte: `Bonjour,\n\n${debut}\n\nCordialement,\nL'équipe travaux` };
}

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const ajouter = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
export const enLettres = (d: Date): string => `${JOURS[d.getUTCDay()]} ${jourDe(d).slice(0, 5)}`;
export interface Creneau { date: string; heure: string }
/** Trouve une heure libre dans ce que la personne propose. Sinon, deux autres heures, sans rien réserver. */
export function trouverCreneau(texte: string, pris: readonly Creneau[], jour: Date, h: { debut: number; fin: number }): { libre: Creneau | null; autres: Creneau[] } {
  const occupe = new Set(pris.flatMap((c) => { const x = Number(c.heure.slice(0, 2)); return c.heure.endsWith("00") ? [`${c.date} ${x}`] : [`${c.date} ${x}`, `${c.date} ${x + 1}`]; }));
  const libres = (d: Date, a: number, b: number): Creneau[] => {
    if (d <= jour || [0, 6].includes(d.getUTCDay())) return [];
    return Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i).filter((x) => x !== 12 && x !== 13 && x >= h.debut && x < h.fin && !occupe.has(`${jourDe(d)} ${x}`)).map((x) => ({ date: jourDe(d), heure: `${deux(x)}:00` }));
  };
  const re = /\b(apres demain|demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)(?: (\d{1,2})(?! ?h)\b(?: (?:janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre))?)?(?: (?:en |dans l |le |au )?(matin|matinee|apres midi))?(?:(?: (?:a|vers|des))? (\d{1,2}) ?h ?(\d{2})?)?/g;
  for (const m of simple(texte).matchAll(re)) {
    const n = JOURS.indexOf(m[1]!);
    const d = n < 0 ? ajouter(jour, m[1] === "demain" ? 1 : 2) : ajouter(jour, ((n - jour.getUTCDay() + 7) % 7) || 7);
    if (m[2] && Number(m[2]) !== d.getUTCDate()) continue; // « jeudi 28 » n'est pas ce jeudi : mieux vaut proposer
    const voulue = m[4] ? Number(m[4]) : null;
    if (voulue !== null && Number(m[5] ?? 0)) { // « 10h30 » déborde sur l'heure suivante : il faut les deux
      if (libres(d, voulue, voulue + 1).length && libres(d, voulue + 1, voulue + 2).length) return { libre: { date: jourDe(d), heure: `${deux(voulue)}:${m[5]}` }, autres: [] };
      continue;
    }
    const [a, b] = voulue !== null ? [voulue, voulue + 1] : m[3]?.startsWith("matin") ? [0, 12] : m[3] ? [14, 24] : [0, 24];
    const [libre] = libres(d, a, b);
    if (libre) return { libre, autres: [] };
  }
  const autres: Creneau[] = [];
  for (let i = 1; i < 30 && autres.length < 2; i++) { const [c] = libres(ajouter(jour, i), autres.length ? 14 : 0, 24); if (c) autres.push(c); }
  return { libre: null, autres };
}
/** Ce que répond un client à un devis. Au moindre « mais », c'est à vous de lire. */
export function lireReponse(texte: string): "accord" | "refus" | "a_lire" {
  const t = simple(texte);
  if (/\b(ne (?:donner|donn)\w* pas suite|ne retiens pas|ne retenons pas|autre entreprise|nous refusons|je refuse)\b/.test(t)) return "refus";
  if (/\b(pas|mais|sauf|si|avant|remise|reduction|moins|cher|annul\w*|question\w*|condition\w*)\b/.test(t)) return "a_lire";
  return /\b(bon pour accord|d accord pour|nous validons|je valide|nous acceptons|j accepte)\b/.test(t) ? "accord" : "a_lire";
}
