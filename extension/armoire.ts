/// <reference path="./chrome.d.ts" />
import { type Armoire, type Gardee, lireGardee } from "../lib/gestes/gardee";

export const armoire: Armoire = {
  async lire() { const t = (await chrome.storage.local.get("taches")).taches; return Array.isArray(t) ? t.flatMap((x) => lireGardee(x) ?? []) : []; },
  async ranger(g: Gardee) { await chrome.storage.local.set({ taches: [g, ...(await armoire.lire()).filter((x) => x.id !== g.id)] }); },
  async enlever(id) { await chrome.storage.local.set({ taches: (await armoire.lire()).filter((x) => x.id !== id) }); },
};
/** Le prochain « 08:30 », aujourd'hui ou demain. */
export function prochain(heure: string, maintenant = new Date()): number {
  const [h, m] = heure.split(":").map(Number) as [number, number], d = new Date(maintenant);
  d.setHours(h, m, 0, 0);
  if (d <= maintenant) d.setDate(d.getDate() + 1);
  return d.getTime();
}
