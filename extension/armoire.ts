/// <reference path="./chrome.d.ts" />
import { type Armoire, type Gardee, lireGardee } from "../lib/gestes/gardee";

export const armoire: Armoire = {
  async lire() { const t = (await chrome.storage.local.get("taches")).taches; return Array.isArray(t) ? t.flatMap((x) => lireGardee(x) ?? []) : []; },
  async ranger(g: Gardee) { await chrome.storage.local.set({ taches: [g, ...(await armoire.lire()).filter((x) => x.id !== g.id)] }); },
  async enlever(id) { await chrome.storage.local.set({ taches: (await armoire.lire()).filter((x) => x.id !== id) }); },
};
export { prochain } from "../lib/gestes/gardee";
