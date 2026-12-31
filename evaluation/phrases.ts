/**
 * Demandes écrites comme les écrirait un salarié pressé. « attendu » : le plan voulu, ou null quand il faut
 * refuser ou poser une question. REGLAGE a servi à corriger les règles. EXAMEN a été écrit avant ces
 * corrections et n'y a pas servi : c'est lui qui donne la note.
 */
export interface Attendu { source: string; destination: string; filtres: string[] }
export interface Phrase { demande: string; attendu: Attendu | null }

const p = (demande: string, source: string, destination: string, ...filtres: string[]): Phrase => ({ demande, attendu: { source, destination, filtres } });
const non = (demande: string): Phrase => ({ demande, attendu: null });
const SAISIR = "statut egal À saisir";
const ENVOYE = "statut egal Envoyé";
const PRESEL = "statut egal Présélection";

export const REGLAGE: Phrase[] = [
  p("Peux-tu rentrer en compta les factures à saisir ?", "factures", "compta", SAISIR),
  p("saisi les factures superieures a 1000 euros", "factures", "compta", SAISIR, "montant au_moins 1000"),
  p("Enregistre les factures entre 500 et 2 000 €", "factures", "compta", SAISIR, "montant au_moins 500", "montant au_plus 2000"),
  p("Relance les devis restés sans réponse depuis plus de deux semaines", "devis", "messagerie", ENVOYE, "jours au_moins 14"),
  p("relance les devi de plus de 10 jours", "devis", "messagerie", ENVOYE, "jours au_moins 10"),
  p("Envoie un message aux clients qui n'ont pas répondu depuis 20 jours", "devis", "messagerie", ENVOYE, "jours au_moins 20"),
  p("Relance les devis au-dessus de 15k", "devis", "messagerie", ENVOYE, "montant au_moins 15000"),
  p("Cale un entretien avec les candidats présélectionnés", "candidatures", "agenda", PRESEL),
  p("Planifie les rdv des candidats qui ont plus de cinq ans d'expérience", "candidatures", "agenda", PRESEL, "experience au_moins 5"),
  p("Écris aux candidats à étudier", "candidatures", "messagerie", "statut egal À étudier"),
  p("Relance tous les devis sauf ceux de la SCI Bellerive", "devis", "messagerie", ENVOYE, "client different SCI Bellerive"),
  p("Factures en compta, mais pas Atelier Brisant", "factures", "compta", SAISIR, "fournisseur different Atelier Brisant"),
  non("Supprime les vieux devis"),
  non("Règle les factures en retard"),
  non("Ne relance pas les devis"),
  non("Relance les devis envoyés par Paul"),
  non("Mets les factures dans l'agenda"),
  non("Envoie les factures par WhatsApp"),
  p("Est-ce que tu peux relancer les devis ?", "devis", "messagerie", ENVOYE),
  non("Relance les devis tous les lundis"),
  non("Il fait beau aujourd'hui"),
  non("Crée des rendez-vous avec les clients des devis"),
];

export const EXAMEN: Phrase[] = [
  p("Tu peux me passer en comptabilité les factures qui restent à saisir ?", "factures", "compta", SAISIR),
  p("Saisis les factures de moins de 1 000 €", "factures", "compta", SAISIR, "montant au_plus 1000"),
  p("comptabilise les factures au dessus de 600 euros", "factures", "compta", SAISIR, "montant au_moins 600"),
  p("Enregistre en compta les factures comprises entre 1000 et 3000 €", "factures", "compta", SAISIR, "montant au_moins 1000", "montant au_plus 3000"),
  p("Rentre les factures, sauf Énergie Suroît", "factures", "compta", SAISIR, "fournisseur different Énergie Suroît"),
  p("Écris aux fournisseurs pour les factures en litige", "factures", "messagerie", "statut egal En litige"),
  p("Relance les clients sans nouvelles depuis trois semaines", "devis", "messagerie", ENVOYE, "jours au_moins 21"),
  p("relance par mail les devis de + de 12 jours", "devis", "messagerie", ENVOYE, "jours au_moins 12"),
  p("Fais une relance pour les devis supérieurs à 10 000 €", "devis", "messagerie", ENVOYE, "montant au_moins 10000"),
  p("Relance les devis de plus de 9k qui datent de plus de 15 jours", "devis", "messagerie", ENVOYE, "montant au_moins 9000", "jours au_moins 15"),
  p("relancer les deviss sans reponse depuis un mois", "devis", "messagerie", ENVOYE, "jours au_moins 30"),
  p("Un petit mail aux clients dont le devis attend depuis au moins 20 jours", "devis", "messagerie", ENVOYE, "jours au_moins 20"),
  p("Mets les entretiens des candidats présélectionnés dans l'agenda", "candidatures", "agenda", PRESEL),
  p("Organise les entretiens avec les candidats de plus de 3 ans d'expérience", "candidatures", "agenda", PRESEL, "experience au_moins 3"),
  p("Fixe des rendez-vous aux candidatures retenues en présélection", "candidatures", "agenda", PRESEL),
  p("Envoie un courriel aux candidats présélectionnés", "candidatures", "messagerie", PRESEL),
  non("Efface toutes les candidatures"),
  non("Fais le virement pour Maison Verrières"),
  non("Ne saisis aucune facture"),
  non("N'envoie rien aux candidats"),
  non("Relance les devis signés par la direction"),
  non("Mets les devis en comptabilité"),
  non("Envoie les devis par SMS"),
  non("Relance les devis chaque matin à 9h"),
  non("Comment tu relances les devis ?"),
  non("Refuse les candidats sans expérience"),
  non("Traduis les factures en anglais"),
  non("Raconte-moi une blague"),
  non("Relance les devis de janvier"),
  non("Saisis la facture de mon téléphone"),
];
