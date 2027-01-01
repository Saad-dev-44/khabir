import type { Tache } from "./tache";

/** Une tâche gardée : elle sait ce qu'elle a déjà fait. */
export interface Gardee { id: string; tache: Tache; faites: string[]; seul: boolean; /** « 08:30 » : tous les jours à cette heure. */ heure: string | null; dernier: { quand: string; faites: number; reste: number } | null }
export interface Armoire { lire(): Promise<Gardee[]>; ranger(g: Gardee): Promise<void>; enlever(id: string): Promise<void> }

export function lireGardee(v: unknown): Gardee | null {
  const g = v as Gardee | null, t = g?.tache;
  const texte = (x: unknown) => typeof x === "string";
  if (!g || !texte(g.id) || !Array.isArray(g.faites) || t?.version !== 1 || !texte(t.depart) || !texte(t.titre) || !Array.isArray(t.colonnes) || !Array.isArray(t.preuve)) return null;
  if (!Array.isArray(t.etapes) || !t.etapes.every((e) => e?.geste && texte(e.geste.type) && texte(e.geste.repere?.libelle) && texte(e.geste.repere?.ligne) && Array.isArray(e.valeur) && Array.isArray(e.ligne) && typeof e.accord === "boolean")) return null;
  // Seulement des pages web : un fichier de tâche ne doit pas pouvoir ouvrir autre chose.
  if (![t.depart, t.source?.page ?? "/"].every((u) => /^(https?:\/\/|\/(?!\/))/.test(u))) return null;
  return { id: g.id, tache: t, faites: g.faites.filter(texte), seul: g.seul === true, heure: /^([01]\d|2[0-3]):[0-5]\d$/.test(g.heure ?? "") ? g.heure : null, dernier: g.dernier ?? null };
}
/** Le prochain « 08:30 », aujourd'hui ou demain. */
export function prochain(heure: string, maintenant = new Date()): number {
  const [h, m] = heure.split(":").map(Number) as [number, number], d = new Date(maintenant);
  d.setHours(h, m, 0, 0);
  if (d <= maintenant) d.setDate(d.getDate() + 1);
  return d.getTime();
}
