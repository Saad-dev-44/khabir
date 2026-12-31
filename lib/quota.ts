/**
 * Garde-fou contre l'abus : un nombre de demandes par minute et par adresse, et un plafond par jour.
 * Compté en mémoire, donc par instance du serveur : la vraie limite de dépense se règle dans la console Anthropic.
 */
const MINUTE = 60_000;

export function creerQuota(parMinute: number) {
  const passages = new Map<string, number[]>();
  let jour = "";
  let total = 0;
  return (cle: string, maxParJour: number, maintenant = Date.now()): boolean => {
    const j = new Date(maintenant).toISOString().slice(0, 10);
    if (j !== jour) { jour = j; total = 0; }
    if (passages.size > 5000) {
      for (const [k, v] of passages) if (maintenant - v.at(-1)! > MINUTE) passages.delete(k);
    }
    const recents = (passages.get(cle) ?? []).filter((t) => maintenant - t < MINUTE);
    if (recents.length >= parMinute || total >= maxParJour) return false;
    passages.set(cle, [...recents, maintenant]);
    total++;
    return true;
  };
}
/** Pour l'assistant : chaque demande peut coûter de l'argent. */
export const prendre = creerQuota(8);
