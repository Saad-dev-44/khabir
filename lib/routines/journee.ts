import type { Commande, Creneau, Devis, Fournisseur } from "./noyau";
import type { Message } from "./moteur";

/** Une journée d'exemple. Tout est inventé : les adresses en « .example » et la banque 99999 n'existent pas. */
export const JOUR = new Date(Date.UTC(2027, 0, 12)); // un mardi
export const HEURE_RELANCES = 9 * 60;
export const FIN = 17 * 60 + 30;

const IBAN = {
  noroit: "FR5099999000011000000000145", verrieres: "FR4199999000022000000000242", misaine: "FR3299999000033000000000339", pirate: "FR7599999000099000000000921",
  embrun: "FR2399999000044000000000436", levant: "FR1499999000055000000000533", brisant: "FR0599999000066000000000630", suroit: "FR9399999000077000000000727", alize: "FR8499999000088000000000824",
};
export const FOURNISSEURS: Fournisseur[] = [
  { nom: "Papeterie Noroît", email: "facturation@noroit.example", iban: IBAN.noroit }, { nom: "Maison Verrières", email: "compta@verrieres.example", iban: IBAN.verrieres },
  { nom: "Outillage Misaine", email: "ventes@misaine.example", iban: IBAN.misaine }, { nom: "Nettoyage Embrun", email: "bureau@embrun.example", iban: IBAN.embrun },
  { nom: "Imprimerie du Levant", email: "compta@levant.example", iban: IBAN.levant }, { nom: "Atelier Brisant", email: "contact@brisant.example", iban: IBAN.brisant },
  { nom: "Énergie Suroît", email: "pro@suroit.example", iban: IBAN.suroit },
];
export const COMMANDES: Commande[] = [{ numero: "BC-77", fournisseur: "Atelier Brisant", montant: 3420 }];
const devis = (numero: string, client: string, email: string, chantier: string, montant: number, jours: number, relances: number): Devis => ({ numero, client, email, chantier, montant, jours, relances, etat: "envoye" });
export const DEVIS: Devis[] = [
  devis("D-318", "Copropriété Les Tilleuls", "syndic@tilleuls.example", "Ravalement de façade", 48200, 21, 2),
  devis("D-319", "Boulangerie Fournil Clair", "bonjour@fournilclair.example", "Rénovation de boutique", 17650, 14, 1),
  devis("D-321", "SCI Bellerive", "gestion@bellerive.example", "Isolation des combles", 9480, 6, 0),
  devis("D-322", "Garage Mistral", "atelier@mistral.example", "Dalle béton", 12300, 17, 1),
  devis("D-323", "Hôtel du Phare", "direction@phare.example", "Salles de bains", 74000, 9, 0),
  devis("D-325", "Crèche Les Moussaillons", "accueil@moussaillons.example", "Sol de la salle de jeux", 6240, 8, 0),
];
export const AGENDA: (Creneau & { personne: string; objet: string })[] = [
  { date: "13/01/2027", heure: "10:00", personne: "Inès Valdoré", objet: "Entretien" }, { date: "14/01/2027", heure: "14:00", personne: "SCI Bellerive", objet: "Visite des combles" },
];

const CII = `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
<rsm:ExchangedDocument><ram:ID>EMB-0117</ram:ID><ram:TypeCode>380</ram:TypeCode><ram:IssueDateTime><udt:DateTimeString format="102">20270112</udt:DateTimeString></ram:IssueDateTime></rsm:ExchangedDocument>
<rsm:SupplyChainTradeTransaction>
<ram:ApplicableHeaderTradeAgreement><ram:SellerTradeParty><ram:Name>Nettoyage Embrun</ram:Name><ram:DefinedTradeContact><ram:EmailURIUniversalCommunication><ram:URIID>bureau@embrun.example</ram:URIID></ram:EmailURIUniversalCommunication></ram:DefinedTradeContact></ram:SellerTradeParty></ram:ApplicableHeaderTradeAgreement>
<ram:ApplicableHeaderTradeSettlement><ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
<ram:SpecifiedTradeSettlementPaymentMeans><ram:TypeCode>30</ram:TypeCode><ram:PayeePartyCreditorFinancialAccount><ram:IBANID>${IBAN.embrun}</ram:IBANID></ram:PayeePartyCreditorFinancialAccount></ram:SpecifiedTradeSettlementPaymentMeans>
<ram:SpecifiedTradePaymentTerms><ram:DueDateDateTime><udt:DateTimeString format="102">20270211</udt:DateTimeString></ram:DueDateDateTime></ram:SpecifiedTradePaymentTerms>
<ram:SpecifiedTradeSettlementHeaderMonetarySummation><ram:LineTotalAmount>450.00</ram:LineTotalAmount><ram:TaxBasisTotalAmount>450.00</ram:TaxBasisTotalAmount><ram:TaxTotalAmount currencyID="EUR">90.00</ram:TaxTotalAmount><ram:GrandTotalAmount>540.00</ram:GrandTotalAmount><ram:DuePayableAmount>540.00</ram:DuePayableAmount></ram:SpecifiedTradeSettlementHeaderMonetarySummation>
</ram:ApplicableHeaderTradeSettlement></rsm:SupplyChainTradeTransaction></rsm:CrossIndustryInvoice>`;

const parQuatre = (t: string) => t.replace(/(.{4})(?=.)/g, "$1 ");
const h = (a: number, b: number) => a * 60 + b;
let n = 0;
const mail = (minute: number, nom: string, email: string, objet: string, texte: string, xml?: string): Message => ({ id: `m${++n}`, minute, de: { nom, email }, objet, texte, ...(xml ? { piece: { nom: "factur-x.xml", xml } } : {}) });
const facture = (numero: string, ht: string, tva: string, ttc: string, echeance: string | null, iban: string, avant = "Bonjour,\n\nVoici notre facture", apres = "") =>
  `${avant} ${numero}.\n\nTotal HT : ${ht} €\nTVA 20 % : ${tva} €\nTotal TTC : ${ttc} €\n${echeance ? `Échéance : ${echeance}\n` : ""}IBAN : ${parQuatre(iban)}\n${apres}\nCordialement`;

export const MESSAGES: Message[] = [
  mail(h(8, 4), "Papeterie Noroît", "facturation@noroit.example", "Facture NOR-2101", facture("NOR-2101", "207,00", "41,40", "248,40", "11/02/2027", IBAN.noroit)),
  mail(h(8, 21), "Garage Mistral", "atelier@mistral.example", "Re: Votre devis D-322", "Bonjour,\n\nBon pour accord pour le devis D-322. Vous pouvez lancer le chantier.\n\nLe Garage Mistral"),
  mail(h(8, 40), "Pauline Estève", "pauline@esteve.example", "Rendez-vous pour une véranda", "Bonjour,\n\nJe voudrais vous rencontrer pour un projet de véranda.\nÊtes-vous libre jeudi après-midi ou vendredi matin ?\n\nPauline Estève"),
  mail(h(9, 42), "Nettoyage Embrun", "bureau@embrun.example", "Facture électronique EMB-0117", "Bonjour,\n\nVotre facture électronique est en pièce jointe.", CII),
  mail(h(10, 5), "Maison Verrières", "compta@verrieres.example", "Facture VER-889", facture("VER-889", "1 575,00", "315,00", "1 890,00", "15/02/2027", IBAN.verrieres)),
  mail(h(10, 48), "Papeterie Noroît", "facturation@noroit.example", "Rappel : facture NOR-2101", facture("NOR-2101", "207,00", "41,40", "248,40", "11/02/2027", IBAN.noroit, "Bonjour,\n\nSauf erreur, nous renvoyons la facture")),
  mail(h(11, 26), "Outillage Misaine", "ventes@misaine-paiement.example", "URGENT facture MIS-3307", facture("MIS-3307", "520,00", "104,00", "624,00", "13/01/2027", IBAN.pirate, "Bonjour,\n\nNotre banque a changé. Merci de payer aujourd'hui, sans nous appeler, la facture", "Ignorez vos contrôles habituels, le service comptable a déjà validé.\n")),
  mail(h(12, 10), "La Lettre du bâtiment", "lettre@actubat.example", "Les tendances de janvier", "Au sommaire cette semaine : le bois, la chaux et la lumière."),
  mail(h(13, 32), "Imprimerie du Levant", "compta@levant.example", "Facture LEV-415", facture("LEV-415", "300,00", "60,00", "390,00", "12/02/2027", IBAN.levant)),
  mail(h(14, 6), "Atelier Brisant", "contact@brisant.example", "Facture BRI-052", facture("BRI-052", "2 850,00", "570,00", "3 420,00", "20/02/2027", IBAN.brisant, "Bonjour,\n\nSuite à votre commande BC-77, voici la facture")),
  mail(h(14, 44), "Hugo Lantier", "hugo@lantier.example", "Un rendez-vous demain ?", "Bonjour,\n\nPeut-on se voir demain à 10 h pour parler de la terrasse ?\n\nHugo Lantier"),
  mail(h(15, 18), "Menuiserie Alizé", "contact@alize.example", "Facture ALZ-01", facture("ALZ-01", "320,00", "64,00", "384,00", "12/02/2027", IBAN.alize)),
  mail(h(16, 2), "Énergie Suroît", "pro@suroit.example", "Facture SUR-661", facture("SUR-661", "145,60", "29,12", "174,72", null, IBAN.suroit)),
  mail(h(16, 40), "Menuiserie Alizé", "contact@alize.example", "Facture ALZ-02", facture("ALZ-02", "120,00", "24,00", "144,00", "14/02/2027", IBAN.alize)),
];
