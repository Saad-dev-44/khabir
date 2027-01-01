import { type Ecoute, enregistrer, faire, lignes, lire } from "../gestes/page";

/** Injecté dans chaque page ouverte, dans un monde JavaScript à part : le site ne peut ni le voir ni lui parler. */
declare global { var __parapheDire: undefined | ((m: string) => void); var __parapheOutils: undefined | ((nom: string, args: unknown[]) => Promise<unknown>) }

const d = document;
let ecoute: Ecoute | null = null, ouverte: HTMLSelectElement | null = null;
export interface Liste { libelle: string; rang: number; options: { texte: string; bloque: boolean }[]; x: number; y: number; largeur: number }
const outils = {
  ecouter() { ecoute?.arreter(); ecoute = enregistrer(d, (geste, l) => globalThis.__parapheDire?.(JSON.stringify({ geste, lignes: l }))); },
  cesser() { ecoute?.arreter(); ecoute = null; },
  faire: (g: Parameters<typeof faire>[1], o: Parameters<typeof faire>[2]) => faire(d, g, o),
  lire: (r: Parameters<typeof lire>[1]) => lire(d, r),
  lignes: () => lignes(d),
  /** Le menu d'une liste est dessiné par le système, hors de la page : on donne ses choix, la personne les voit chez nous. */
  liste(x: number | null, y: number | null): Liste | null {
    let el = x === null ? d.activeElement : d.elementFromPoint(x, y!);
    while (el?.shadowRoot) { const e: Element | null = x === null ? el.shadowRoot.activeElement : el.shadowRoot.elementFromPoint(x, y!); if (!e || e === el) break; el = e; }
    if (!(el instanceof HTMLSelectElement) || el.disabled || el.multiple || el.size > 1) return null;
    ouverte = el;
    const b = el.getBoundingClientRect();
    return { libelle: el.labels?.[0]?.textContent?.trim() || el.getAttribute("aria-label") || "Choisir", rang: el.selectedIndex, options: [...el.options].slice(0, 500).map((o) => ({ texte: o.text, bloque: o.disabled })), x: b.left, y: b.bottom, largeur: b.width };
  },
  choisir(rang: number) { if (ouverte?.isConnected) (ecoute ?? enregistrer(d, () => {})).choisir(ouverte, rang); ouverte = null; },
};
export type Outils = typeof outils;
globalThis.__parapheOutils ??= async (nom, args) => {
  try { return { v: (await (outils[nom as keyof Outils] as (...a: unknown[]) => unknown)(...args)) ?? null }; } catch (e) { return { erreur: e instanceof Error ? e.message : String(e) }; }
};
