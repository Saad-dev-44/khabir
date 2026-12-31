import type { Attendu, Phrase } from "./phrases";

interface Plan { source: string; destination: string; filtres: { colonne: string; operateur: string; valeur: string }[] }
/** « faux » est le seul cas dangereux : un plan est proposé, mais ce n'est pas celui demandé. */
export type Verdict = "juste" | "refus" | "faux";
export interface Note { demande: string; verdict: Verdict; obtenu: string }

const lisible = (r: Plan | Attendu | null) => (r ? `${r.source} vers ${r.destination} [${r.filtres.map((f) => (typeof f === "string" ? f : `${f.colonne} ${f.operateur} ${f.valeur}`)).sort().join(" ; ")}]` : "aucun plan");

export function noter({ demande, attendu }: Phrase, recette: Plan | null): Note {
  const obtenu = lisible(recette);
  return { demande, obtenu, verdict: obtenu === lisible(attendu) ? "juste" : recette ? "faux" : "refus" };
}
export const compter = (n: readonly Note[]) => ({
  total: n.length, justes: n.filter((x) => x.verdict === "juste").length,
  refus: n.filter((x) => x.verdict === "refus").length, faux: n.filter((x) => x.verdict === "faux").length,
});
