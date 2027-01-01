import type { EtatLigne } from "../moteur";
import type { Geste } from "./page";

export const ETATS: Record<EtatLigne, string> = { faite: "Faite", deja: "Déjà là", passee: "Passée", incomplete: "Incomplète", a_verifier: "À vérifier", echec: "Échec" };

/** Une étape, en mots. */
export function dire(g: Geste): string {
  const nom = `« ${g.repere.libelle || "sans nom"} »`;
  switch (g.type) {
    case "ecrire": return `Écrire dans ${nom}`;
    case "choisir": return `Choisir dans ${nom}`;
    case "cocher": return `${g.valeur === "oui" ? "Cocher" : "Décocher"} ${nom}`;
    case "entree": return `Appuyer sur Entrée dans ${nom}`;
    case "secret": return `Vous laisser taper ${nom}`;
    case "aller": return `Ouvrir ${g.valeur.replace(/^https?:\/\/(www\.)?/, "").slice(0, 60)}`;
    default: return `Cliquer sur ${nom}`;
  }
}
