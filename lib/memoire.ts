/** Ce que les pages se transmettent, dans cet onglet seulement : le paraphe et la dernière mesure. */
const lire = (cle: string): unknown => { try { return JSON.parse(sessionStorage.getItem(cle) ?? "null"); } catch { return null; } };
const ecrire = (cle: string, v: unknown) => { try { if (v === null) sessionStorage.removeItem(cle); else sessionStorage.setItem(cle, JSON.stringify(v)); } catch { /* stockage refusé : la page marche sans */ } };

export function lireParaphe(): string[] | null {
  const v = lire("paraphe.trace");
  return Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string") ? v : null;
}
export const garderParaphe = (c: readonly string[] | null) => ecrire("paraphe.trace", c);

export interface Mesure { minutes: number; lignes: number }
export function lireMesure(): Mesure | null {
  const v = lire("paraphe.mesure") as Partial<Mesure> | null;
  return v && Number.isFinite(v.minutes) && Number.isFinite(v.lignes) ? { minutes: v.minutes!, lignes: v.lignes! } : null;
}
export const garderMesure = (m: Mesure) => ecrire("paraphe.mesure", m);
