/**
 * Garde-fou contre l'abus de la clé : 8 demandes par minute et par adresse, et un plafond par jour.
 * Compté en mémoire, donc par instance du serveur : la vraie limite de dépense se règle dans la console Anthropic.
 */
const MINUTE = 60_000;
const PAR_MINUTE = 8;
const passages = new Map<string, number[]>();
let jour = "";
let total = 0;

export function prendre(cle: string, maxParJour: number, maintenant = Date.now()): boolean {
  const j = new Date(maintenant).toISOString().slice(0, 10);
  if (j !== jour) { jour = j; total = 0; }
  if (passages.size > 5000) {
    for (const [k, v] of passages) if (maintenant - v.at(-1)! > MINUTE) passages.delete(k);
  }
  const recents = (passages.get(cle) ?? []).filter((t) => maintenant - t < MINUTE);
  if (recents.length >= PAR_MINUTE || total >= maxParJour) return false;
  passages.set(cle, [...recents, maintenant]);
  total++;
  return true;
}
