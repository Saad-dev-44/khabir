/**
 * Ce que Paraphe sait lire et faire. C'est la seule source de vérité : l'assistant ne peut utiliser
 * que ces tableaux, ces colonnes et ces formulaires. Pour brancher un nouveau site, on l'ajoute ici.
 */

export type TypeColonne = "texte" | "nombre";

export interface Colonne { id: string; libelle: string; type: TypeColonne; valeurs?: readonly string[] }
export interface Cible { selecteur: string; libelle: string }
/** « format » : la valeur est vérifiée avant de demander une signature. */
export interface Champ extends Cible { id: string; long?: boolean; format?: "email" | "date" | "heure" }

export interface Source {
  id: string; app: string; nom: string; site: string; adresse: string;
  tableau: string; colonnes: readonly Colonne[];
  /** Colonne qui nomme la ligne dans l'écran et le journal. */
  nomLigne: string;
}

export interface Destination {
  id: string; app: string; nom: string; site: string; adresse: string;
  champs: readonly Champ[]; bouton: Cible; action: string;
  /** Tableau où l'on vérifie que l'action a bien eu lieu, et champs qui identifient une ligne sans doublon. */
  tableau: string; cle: readonly string[];
}

export const SOURCES = {
  factures: {
    id: "factures", app: "fournisseurs", nom: "les factures reçues", site: "Portail fournisseurs", adresse: "portail-fournisseurs.example",
    tableau: "#tableau-factures", nomLigne: "numero",
    colonnes: [
      { id: "numero", libelle: "Numéro", type: "texte" },
      { id: "fournisseur", libelle: "Fournisseur", type: "texte" },
      { id: "email", libelle: "E-mail", type: "texte" },
      { id: "montant", libelle: "Montant TTC", type: "nombre" },
      { id: "echeance", libelle: "Échéance", type: "texte" },
      { id: "statut", libelle: "Statut", type: "texte", valeurs: ["À saisir", "Payée", "En litige"] },
    ],
  },
  devis: {
    id: "devis", app: "devis", nom: "les devis envoyés", site: "Suivi des devis", adresse: "suivi-devis.example",
    tableau: "#tableau-devis", nomLigne: "client",
    colonnes: [
      { id: "numero", libelle: "Devis", type: "texte" },
      { id: "client", libelle: "Client", type: "texte" },
      { id: "email", libelle: "E-mail", type: "texte" },
      { id: "chantier", libelle: "Chantier", type: "texte" },
      { id: "montant", libelle: "Montant HT", type: "nombre" },
      { id: "jours", libelle: "Jours sans réponse", type: "nombre" },
      { id: "statut", libelle: "Statut", type: "texte", valeurs: ["Envoyé", "Accepté", "Refusé"] },
    ],
  },
  candidatures: {
    id: "candidatures", app: "candidatures", nom: "les candidatures", site: "Recrutement", adresse: "recrutement.example",
    tableau: "#tableau-candidatures", nomLigne: "candidat",
    colonnes: [
      { id: "candidat", libelle: "Candidat", type: "texte" },
      { id: "poste", libelle: "Poste", type: "texte" },
      { id: "email", libelle: "E-mail", type: "texte" },
      { id: "experience", libelle: "Années d'expérience", type: "nombre" },
      { id: "date", libelle: "Date proposée", type: "texte" },
      { id: "heure", libelle: "Heure proposée", type: "texte" },
      { id: "statut", libelle: "Statut", type: "texte", valeurs: ["Présélection", "À étudier", "Écartée"] },
    ],
  },
} as const satisfies Record<string, Source>;

export const DESTINATIONS = {
  compta: {
    id: "compta", app: "compta", nom: "la comptabilité", site: "Comptabilité", adresse: "comptabilite.example",
    champs: [
      { id: "numero", selecteur: "#ecriture-numero", libelle: "Numéro de facture" },
      { id: "tiers", selecteur: "#ecriture-tiers", libelle: "Nom du fournisseur" },
      { id: "montant", selecteur: "#ecriture-montant", libelle: "Montant TTC" },
      { id: "echeance", selecteur: "#ecriture-echeance", libelle: "Date d'échéance" },
    ],
    bouton: { selecteur: "#ecriture-enregistrer", libelle: "Enregistrer l'écriture" },
    action: "enregistrer cette écriture", tableau: "#tableau-ecritures", cle: ["numero"],
  },
  messagerie: {
    id: "messagerie", app: "messagerie", nom: "la messagerie", site: "Messagerie", adresse: "messagerie.example",
    champs: [
      { id: "destinataire", selecteur: "#message-destinataire", libelle: "Destinataire", format: "email" },
      { id: "objet", selecteur: "#message-objet", libelle: "Objet du message" },
      { id: "texte", selecteur: "#message-texte", libelle: "Texte du message", long: true },
    ],
    bouton: { selecteur: "#message-envoyer", libelle: "Envoyer le message" },
    action: "envoyer ce message", tableau: "#tableau-messages", cle: ["destinataire", "objet"],
  },
  agenda: {
    id: "agenda", app: "agenda", nom: "l'agenda", site: "Agenda", adresse: "agenda.example",
    champs: [
      { id: "personne", selecteur: "#rdv-personne", libelle: "Personne reçue" },
      { id: "date", selecteur: "#rdv-date", libelle: "Date du rendez-vous", format: "date" },
      { id: "heure", selecteur: "#rdv-heure", libelle: "Heure de début", format: "heure" },
      { id: "objet", selecteur: "#rdv-objet", libelle: "Objet du rendez-vous" },
    ],
    bouton: { selecteur: "#rdv-creer", libelle: "Créer le rendez-vous" },
    action: "créer ce rendez-vous", tableau: "#tableau-rdv", cle: ["personne", "date", "heure"],
  },
} as const satisfies Record<string, Destination>;

export type IdSource = keyof typeof SOURCES;
export type IdDestination = keyof typeof DESTINATIONS;

export const destination = (id: IdDestination): Destination => DESTINATIONS[id];
