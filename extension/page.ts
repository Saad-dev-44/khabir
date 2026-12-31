/// <reference path="./chrome.d.ts" />
import { type Ecoute, enregistrer, faire, lignes, lire, tableaux } from "../lib/gestes/page";

/** Posé dans l'onglet choisi, et seulement dans celui-là. Il ne garde rien et ne parle qu'au panneau. */
const d = document;
let ecoute: Ecoute | null = null;
/** Un lien qui ouvre un autre onglet nous ferait perdre le fil : pendant la démonstration, il s'ouvre ici. */
const ici = (e: Event) => { const a = (e.target as Element | null)?.closest?.("a[target]"); a?.removeAttribute("target"); };
const outils = {
  ecouter() { outils.cesser(); ecoute = enregistrer(d, (geste, l) => { void chrome.runtime.sendMessage({ paraphe: "geste", geste, lignes: l }).catch(() => {}); }); d.addEventListener("click", ici, true); },
  cesser() { ecoute?.arreter(); ecoute = null; d.removeEventListener("click", ici, true); },
  poser: (v: string) => ecoute?.poser(v) ?? false,
  faire: (...a: Parameters<typeof faire> extends [Document, ...infer R] ? R : never) => faire(d, ...a),
  lire: (r: Parameters<typeof lire>[1]) => lire(d, r),
  lignes: () => lignes(d), tableaux: () => tableaux(d), titre: () => d.title,
};
export type Outils = typeof outils;
export type Rendu = { v: unknown } | { erreur: string };
declare global { var __paraphe: undefined | ((nom: keyof Outils, args: unknown[]) => Promise<Rendu>) }
globalThis.__paraphe ??= async (nom, args) => {
  try { return { v: await (outils[nom] as (...a: unknown[]) => unknown)(...args) }; } catch (e) { return { erreur: e instanceof Error ? e.message : String(e) }; }
};
