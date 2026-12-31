import { z } from "zod";
import type { Bilan } from "./moteur";
import { type Recette, schemaRecette } from "./recette";

/** Ce que l'assistant renvoie, qu'il soit local ou fourni par Claude. recette = null : le plan ne change pas. */
export const schemaReponse = z.object({ reponse: z.string(), recette: schemaRecette.nullable() });
export interface Reponse { reponse: string; recette: Recette | null }

export interface Contexte { recette: Recette | null; bilan: Pick<Bilan, "etat" | "message" | "resultats"> | null }

/** Exemples proposés à l'ouverture. */
export const EXEMPLES = [
  { metier: "Comptabilité", demande: "Saisis en comptabilité les factures à saisir de plus de 500 €" },
  { metier: "Bâtiment", demande: "Relance par mail les devis sans réponse depuis plus de 10 jours" },
  { metier: "Recrutement", demande: "Crée un rendez-vous dans l'agenda pour les candidats en présélection" },
] as const;
