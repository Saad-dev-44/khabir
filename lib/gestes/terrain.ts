import { normaliser, plusRessemblant } from "../texte";
import type { Gardee } from "./gardee";
import type { Geste, TableauLu } from "./page";
import { type Poste, type Rangee, type Tache, cleDe, enRangees, utiles } from "./tache";

/** Un site où l'on peut montrer une tâche : le cadre de la démonstration, ou un onglet du navigateur avec l'extension. */
export interface Terrain extends Poste {
  /** Prévient à chaque geste, même après un changement de page. */
  ecouter(recevoir: (g: Geste, lignes: string[]) => void): Promise<() => void>;
  /** Écrit une valeur dans le dernier champ touché. Faux si aucun champ n'a été touché. */
  poser(valeur: string): Promise<boolean>;
  tableaux(): Promise<TableauLu[]>;
  adresse(): Promise<string>;
}
/** Remet un tableau relu dans les colonnes connues, même si un titre a changé. null : une colonne utile manque. */
export function associer(t: Tache, lu: TableauLu): Rangee[] | null {
  const besoin = new Set(utiles(t)), rangs = new Map<string, number>();
  for (const c of t.colonnes) {
    const exact = lu.colonnes.findIndex((x) => normaliser(x) === normaliser(c));
    const i = exact >= 0 ? exact : plusRessemblant(c, lu.colonnes);
    if (i >= 0) rangs.set(c, i); else if (besoin.has(c)) return null;
  }
  const pris = [...besoin].map((c) => rangs.get(c));
  if (new Set(pris).size !== pris.length) return null;
  return lu.lignes.map((l) => Object.fromEntries([...rangs].map(([c, i]) => [c, l[i] ?? ""])));
}
/** Retourne au tableau et n'en garde que ce qui n'a pas encore été fait. */
export async function nouvelles(g: Gardee, terrain: Terrain): Promise<Rangee[]> {
  if (!g.tache.source) throw new Error("Ce tableau venait d'un fichier. Donnez-moi le nouveau pour continuer.");
  await terrain.ouvrir(g.tache.source.page);
  let trouve: Rangee[] | null = null;
  for (const fin = Date.now() + 8000; !trouve && Date.now() < fin;) {
    const tous = (await terrain.tableaux()).sort((a, b) => Number(b.titre === g.tache.source!.titre) - Number(a.titre === g.tache.source!.titre));
    trouve = tous.map((x) => associer(g.tache, x)).find(Boolean) ?? null;
    if (!trouve) await new Promise((r) => setTimeout(r, 250));
  }
  if (!trouve) throw new Error(`Je ne retrouve pas le tableau « ${g.tache.source.titre} ».`);
  const faites = new Set(g.faites);
  return trouve.filter((r) => !faites.has(cleDe(g.tache, r)));
}
