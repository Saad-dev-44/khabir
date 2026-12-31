import type { IdDestination } from "../catalogue";
import type { Resultat } from "../moteur";
import { type Ligne, estEmail } from "../recette";
import { AGENDA, COMMANDES, DEVIS, FOURNISSEURS, HEURE_RELANCES, JOUR } from "./journee";
import { type Commande, type Controle, type Creneau, type Devis, type Facture, type Fournisseur, controler, enDate, enLettres, enNombre, euros, jourDe, lireReponse, lireTexte, lireXml, relancer, simple, texteRelance, trouverCreneau } from "./noyau";

/** Ce que l'on délègue. Rien ne tourne tant que cette feuille n'est pas signée. */
export interface Delegation {
  factures: boolean; plafond: number; prevenir: boolean; echeances: boolean; toujours: string;
  relances: boolean; etapes: [number, number, number]; plafondDevis: number;
  rendezvous: boolean; debut: number; fin: number;
}
export const DELEGATION: Delegation = {
  factures: true, plafond: 1000, prevenir: true, echeances: true, toujours: "",
  relances: true, etapes: [7, 14, 21], plafondDevis: 50000,
  rendezvous: true, debut: 9, fin: 18,
};
export function verifierDelegation(d: Delegation): string | null {
  if (!d.factures && !d.relances && !d.rendezvous) return "Laissez au moins une routine allumée.";
  if (!(d.etapes[0] >= 1 && d.etapes[1] > d.etapes[0] && d.etapes[2] > d.etapes[1])) return "Les relances doivent s'espacer : chaque délai est plus long que le précédent.";
  if (!(d.debut < d.fin && d.fin <= 24)) return "Vos rendez-vous doivent finir après avoir commencé.";
  return null;
}

export interface Message { id: string; minute: number; de: { nom: string; email: string }; objet: string; texte: string; piece?: { nom: string; xml: string } }
export interface Action { vers: IdDestination; valeurs: Ligne }
export type Routine = "factures" | "relances" | "rendezvous" | "aucune";
/** Une chose reçue et ce qu'elle est devenue. « actions » : ce qui a été fait, ou ce qui le sera si vous signez. */
export interface Passage {
  id: string; minute: number; routine: Routine; titre: string; raison: string;
  etat: "seul" | "attend" | "signe" | "refuse" | "ecarte";
  danger: boolean; manque: Manque[]; controles: Controle[]; lu: { libelle: string; valeur: string }[]; actions: Action[];
  message?: Message; facture?: Facture; devis?: string; quand?: string;
}
type Manque = "numero" | "tiers" | "ttc" | "echeance";
export interface Etat {
  fournisseurs: Fournisseur[]; commandes: Commande[]; devis: Devis[]; agenda: (Creneau & { personne: string; objet: string })[];
  compta: Ligne[]; messagerie: Ligne[]; passages: Passage[];
}
export const debutDeJournee = (): Etat => ({ fournisseurs: [...FOURNISSEURS], commandes: [...COMMANDES], devis: DEVIS.map((d) => ({ ...d })), agenda: [...AGENDA], compta: [], messagerie: [], passages: [] });

export const NOMS: Record<IdDestination, string> = { compta: "Comptabilité", messagerie: "Messagerie", agenda: "Agenda" };
export function dire(a: Action): string {
  const v = a.valeurs;
  if (a.vers === "compta") return `Saisir ${v.numero} : ${v.montant}`;
  if (a.vers === "messagerie") return `Écrire à ${v.destinataire}`;
  return `Noter à l'agenda : ${v.objet}, le ${v.date} à ${v.heure}`;
}

const ecrire = (destinataire: string, objet: string, texte: string): Action => ({ vers: "messagerie", valeurs: { destinataire, objet, texte } });
const rdv = (personne: string, date: string, heure: string, objet: string): Action => ({ vers: "agenda", valeurs: { personne, date, heure, objet } });

/** Fait réellement les actions, dans les trois logiciels de la démonstration. */
function agir(e: Etat, actions: readonly Action[]): Etat {
  const de = (v: IdDestination) => actions.filter((a) => a.vers === v).map((a) => a.valeurs);
  return { ...e, compta: [...e.compta, ...de("compta")], messagerie: [...e.messagerie, ...de("messagerie")],
    agenda: [...e.agenda, ...de("agenda").map((v) => ({ date: v.date!, heure: v.heure!, personne: v.personne!, objet: v.objet! }))] };
}
const poser = (e: Etat, p: Passage): Etat => ({ ...(p.etat === "seul" ? agir(e, p.actions) : e), passages: [...e.passages, p] });

/** Trois jours avant l'échéance, et jamais un week-end. */
function rappel(echeance: string): string {
  const d = enDate(echeance)!;
  d.setUTCDate(d.getUTCDate() - 3);
  while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() - 1);
  return jourDe(d < JOUR ? JOUR : d);
}
function actionsFacture(f: Facture, d: Delegation): Action[] {
  if (!f.numero || !f.tiers || f.ttc === null || !f.echeance) return [];
  return [
    { vers: "compta", valeurs: { numero: f.numero, tiers: f.tiers, montant: euros(f.ttc), echeance: f.echeance } },
    ...(d.prevenir && estEmail(f.email) ? [ecrire(f.email, `Votre facture ${f.numero}`, `Bonjour,\n\nNous avons bien reçu votre facture ${f.numero} de ${euros(f.ttc)}.\nElle est enregistrée, avec une échéance au ${f.echeance}.\n\nCordialement,\nLe service comptable`)] : []),
    ...(d.echeances ? [rdv(f.tiers, rappel(f.echeance), "09:00", `Payer ${f.numero}, ${euros(f.ttc)}`)] : []),
  ];
}
const luFacture = (f: Facture) => ([["Numéro", f.numero], ["Fournisseur", f.tiers], ["Total HT", f.ht === null ? "" : euros(f.ht)], ["TVA", f.tva === null ? "" : euros(f.tva)], ["Total TTC", f.ttc === null ? "" : euros(f.ttc)],
  ["Échéance", f.echeance], ["IBAN", f.iban.replace(/(.{4})(?=.)/g, "$1 ")], ["Commande", f.commande]] as const).map(([libelle, valeur]) => ({ libelle, valeur }));

const vide = { danger: false, manque: [], controles: [], lu: [], actions: [] };

function passerFacture(e: Etat, m: Message, f: Facture, d: Delegation): Etat {
  // L'expéditeur du mail compte aussi : une vraie facture peut être renvoyée depuis une fausse adresse.
  const vu = { ...f, email: m.de.email || f.email };
  const v = controler(vu, { fournisseurs: e.fournisseurs, commandes: e.commandes, saisies: e.compta.map((l) => ({ numero: l.numero!, tiers: l.tiers! })) }, d);
  const actions = v.suite === "ecarte" ? [] : v.suite === "corriger"
    ? [ecrire(vu.email, `Votre facture ${f.numero} : une erreur de calcul`, `Bonjour,\n\nDans votre facture ${f.numero}, le total ne correspond pas : ${v.controles.find((c) => c.nom === "Calcul")!.detail}\nPouvez-vous nous envoyer une facture corrigée ?\n\nCordialement,\nLe service comptable`)]
    : actionsFacture(vu, d);
  return poser(e, { ...vide, id: m.id, minute: m.minute, routine: "factures", titre: `${f.tiers || m.de.nom}${f.ttc === null ? "" : `, ${euros(f.ttc)}`}`, raison: v.raison,
    etat: v.suite === "demande" ? "attend" : v.suite === "ecarte" ? "ecarte" : "seul", danger: v.danger, manque: v.manque, controles: v.controles, lu: luFacture(vu), actions, message: m, facture: vu });
}

/** Un message arrive : quelle routine le prend, et qu'en fait-elle ? */
export function recevoir(e: Etat, m: Message, d: Delegation): Etat {
  const base = { ...vide, id: m.id, minute: m.minute, message: m };
  const laisser = (titre: string, raison: string): Etat => poser(e, { ...base, routine: "aucune", titre, raison, etat: "ecarte" });

  const f = m.piece ? lireXml(m.piece.xml) : lireTexte(`${m.objet}\n${m.texte}`, m.de);
  if (f) return d.factures ? passerFacture(e, m, f, d) : laisser(m.de.nom, "Routine Factures éteinte : je laisse ce mail dans votre boîte.");

  const devis = e.devis.find((x) => x.etat === "envoye" && x.email.toLowerCase() === m.de.email.toLowerCase());
  if (devis) {
    if (!d.relances) return laisser(devis.client, "Routine Relances éteinte : je laisse ce mail dans votre boîte.");
    const sens = lireReponse(m.texte);
    const lu = [{ libelle: "Devis", valeur: `${devis.numero}, ${devis.chantier}` }, { libelle: "Montant HT", valeur: euros(devis.montant) }, { libelle: "Réponse", valeur: { accord: "Accord", refus: "Refus", a_lire: "À lire" }[sens] }];
    if (sens === "a_lire") return poser({ ...e, devis: e.devis.map((x) => (x === devis ? { ...x, jours: 0 } : x)) }, { ...base, routine: "relances", titre: devis.client, raison: "Le client répond, mais ce n'est ni un oui ni un non clair. J'arrête les relances et je vous laisse lire.", etat: "ecarte", lu });
    const suite = { ...e, devis: e.devis.map((x) => (x === devis ? { ...x, etat: sens === "accord" ? "accepte" as const : "refuse" as const } : x)) };
    return poser(suite, { ...base, routine: "relances", titre: `${devis.client} ${sens === "accord" ? "accepte" : "refuse"} le devis`, etat: "seul", lu,
      raison: sens === "accord" ? `Je note l'accord, je remercie${m.minute < HEURE_RELANCES && relancer(devis, d.etapes).quoi !== "rien" ? ", et j'annule la relance prévue à 9 h" : ""}.` : "Je note le refus et j'arrête les relances.",
      actions: sens === "accord" ? [ecrire(devis.email, `Votre devis ${devis.numero}`, `Bonjour,\n\nMerci pour votre accord sur le devis ${devis.numero} (${devis.chantier}).\nNous revenons vers vous pour fixer la date du chantier.\n\nCordialement,\nL'équipe travaux`)] : [] });
  }

  if (/\b(rendez vous|rdv|se voir|se rencontrer|vous rencontrer|etes vous libre|seriez vous libre|disponible)\b/.test(simple(`${m.objet} ${m.texte}`)) && estEmail(m.de.email)) {
    if (!d.rendezvous) return laisser(m.de.nom, "Routine Rendez-vous éteinte : je laisse ce mail dans votre boîte.");
    const { libre, autres } = trouverCreneau(m.texte, e.agenda.filter((x) => !/^Payer /.test(x.objet)), JOUR, d);
    const dit = (c: Creneau) => `${enLettres(enDate(c.date)!)} à ${c.heure.replace(":00", " h").replace(":", " h ").replace(/^0/, "")}`;
    const lu = [{ libelle: "Demande de", valeur: m.de.nom }, { libelle: "Objet", valeur: m.objet }];
    if (libre) return poser(e, { ...base, routine: "rendezvous", titre: `Rendez-vous avec ${m.de.nom}`, etat: "seul", raison: `Vous êtes libre ${dit(libre)}. Je réserve et je confirme.`, lu: [...lu, { libelle: "Heure trouvée", valeur: dit(libre) }],
      actions: [rdv(m.de.nom, libre.date, libre.heure, m.objet), ecrire(m.de.email, "Votre rendez-vous", `Bonjour,\n\nC'est noté : ${dit(libre)}.\nSi cela ne vous convient plus, répondez à ce message.\n\nCordialement,\nL'équipe travaux`)] });
    if (autres.length) return poser(e, { ...base, routine: "rendezvous", titre: `${m.de.nom} veut un rendez-vous`, etat: "seul", raison: `L'heure demandée n'est pas libre. Je propose ${autres.map(dit).join(" ou ")}.`, lu,
      actions: [ecrire(m.de.email, "Votre rendez-vous", `Bonjour,\n\nNous ne sommes pas libres à ce moment-là. Est-ce que ${autres.map(dit).join(" ou ")} vous conviendrait ?\n\nCordialement,\nL'équipe travaux`)] });
  }
  return laisser(m.de.nom, "Rien à faire pour moi : je le laisse dans votre boîte.");
}

/** Chaque matin à l'heure dite, sans qu'aucun mail n'arrive. */
export function matin(e: Etat, d: Delegation, minute: number): Etat {
  if (!d.relances) return e;
  return e.devis.reduce((s, x) => {
    const { quoi, rang } = relancer(x, d.etapes);
    if (quoi === "rien") return s;
    const m = texteRelance(x, rang);
    const trop = x.montant > d.plafondDevis;
    const p: Passage = { ...vide, id: `r-${x.numero}`, minute, routine: "relances", devis: x.numero, titre: `${x.client}, ${euros(x.montant)} HT`, etat: trop ? "attend" : "seul",
      raison: trop ? `Ce devis dépasse ${euros(d.plafondDevis)} : c'est vous qui décidez de le relancer.`
        : quoi === "appel" ? `${x.jours} jours et deux relances sans réponse : un mail de plus ne sert à rien. Je note un appel à passer.` : `${x.jours} jours sans réponse : j'envoie la relance ${rang}.`,
      lu: [{ libelle: "Devis", valeur: `${x.numero}, ${x.chantier}` }, { libelle: "Sans réponse depuis", valeur: `${x.jours} jours` }, { libelle: "Déjà relancé", valeur: x.relances ? `${x.relances} fois` : "Jamais" }],
      actions: [quoi === "appel" ? rdv(x.client, jourDe(JOUR), "11:00", `Appeler pour le devis ${x.numero}`) : ecrire(x.email, m.objet, m.texte)] };
    return poser(trop ? s : compter(s, x.numero), p);
  }, e);
}
const compter = (e: Etat, numero: string): Etat => ({ ...e, devis: e.devis.map((x) => (x.numero === numero ? { ...x, relances: x.relances + 1 } : x)) });

/** Vous signez une exception. Ce que vous avez complété est relu avec les mêmes règles. */
export function signer(e: Etat, id: string, d: Delegation, ajout: Partial<Record<Manque, string>>, quand: string): { etat: Etat; erreur: string | null } {
  const p = e.passages.find((x) => x.id === id);
  const rate = (erreur: string) => ({ etat: e, erreur });
  if (!p || p.etat !== "attend") return rate("Cette demande n'attend plus.");
  let { actions, lu, facture } = p;
  if (facture) {
    const g = (k: Manque) => (p.manque.includes(k) ? (ajout[k] ?? "").trim() : "");
    const echeance = enDate(g("echeance"));
    const ttc = enNombre(g("ttc"));
    if (p.manque.includes("echeance") && !echeance) return rate("Écrivez l'échéance comme ceci : 12/02/2027.");
    if (p.manque.includes("ttc") && (ttc === null || ttc <= 0)) return rate("Écrivez le montant comme ceci : 174,72.");
    if (p.manque.includes("numero") && !g("numero")) return rate("Écrivez le numéro de la facture.");
    if (p.manque.includes("tiers") && !g("tiers")) return rate("Écrivez le nom du fournisseur.");
    facture = { ...facture, numero: g("numero") || facture.numero, tiers: g("tiers") || facture.tiers, ttc: ttc ?? facture.ttc, echeance: echeance ? jourDe(echeance) : facture.echeance };
    const { numero, tiers } = facture;
    if (e.compta.some((l) => simple(l.numero!) === simple(numero) && simple(l.tiers!) === simple(tiers))) return rate(`${numero} est déjà en comptabilité.`);
    actions = actionsFacture(facture, d);
    lu = luFacture(facture);
  }
  let suite = agir({ ...e, passages: e.passages.map((x) => (x === p ? { ...p, etat: "signe", actions, lu, facture, quand } : x)) }, actions);
  if (p.devis) suite = compter(suite, p.devis);
  // Un fournisseur accepté une fois est connu. Mais un IBAN douteux n'entre jamais tout seul dans le fichier.
  if (facture && !p.danger && !suite.fournisseurs.some((x) => simple(x.nom) === simple(facture.tiers))) suite = { ...suite, fournisseurs: [...suite.fournisseurs, { nom: facture.tiers, email: facture.email, iban: facture.iban }] };
  // Ce qui n'attendait que cela repart tout seul : les autres factures en attente repassent les mêmes contrôles.
  for (const x of suite.passages) {
    if (x.etat !== "attend" || !x.facture || !x.message) continue;
    const essai = passerFacture({ ...suite, passages: [] }, x.message, x.facture, d), neuf = essai.passages[0]!;
    if (neuf.etat === "attend") continue;
    suite = { ...essai, passages: suite.passages.map((y) => (y === x ? { ...neuf, raison: neuf.etat === "seul" ? `Vous venez d'accepter ${x.facture!.tiers} : je peux finir seul.` : neuf.raison } : y)) };
  }
  return { etat: suite, erreur: null };
}
export const refuser = (e: Etat, id: string, quand: string): Etat => ({ ...e, passages: e.passages.map((x) => (x.id === id && x.etat === "attend" ? { ...x, etat: "refuse", quand } : x)) });

export function compterPassages(e: Etat) {
  const n = (...etats: Passage["etat"][]) => e.passages.filter((p) => etats.includes(p.etat)).length;
  return { recus: e.passages.length, seuls: n("seul"), ecartes: n("ecarte"), attendent: n("attend"), signes: n("signe"), refuses: n("refuse"), actions: e.passages.filter((p) => p.etat === "seul" || p.etat === "signe").reduce((s, p) => s + p.actions.length, 0) };
}
/** Au format des livrables et du procès-verbal de l'atelier. */
export function enResultats(e: Etat, vers: IdDestination): Resultat[] {
  return e.passages.filter((p) => p.etat === "seul" || p.etat === "signe").flatMap((p) => p.actions.filter((a) => a.vers === vers).map((a) => ({ nom: p.titre, etat: "faite" as const, detail: p.raison, contenu: a.valeurs })));
}
export const enPhrases = (d: Delegation): string[] => [
  ...(d.factures ? [`factures saisies seules jusqu'à ${euros(d.plafond)}, ou à l'identique d'une commande signée`] : []), ...(d.toujours.trim() ? [`toujours demander pour ${d.toujours.trim()}`] : []),
  ...(d.relances ? [`devis relancés après ${d.etapes.join(", ")} jours, sauf au-dessus de ${euros(d.plafondDevis)}`] : []), ...(d.rendezvous ? [`rendez-vous pris entre ${d.debut} h et ${d.fin} h`] : []),
];
export const horloge = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.floor(m % 60)).padStart(2, "0")}`;
