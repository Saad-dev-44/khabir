/// <reference path="./chrome.d.ts" />
import type { Geste, Fait, Repere, TableauLu } from "../lib/gestes/page";
import type { Terrain } from "../lib/gestes/terrain";
import type { Outils, Rendu } from "./page";

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const origine = (url: string) => { const u = new URL(url); if (!/^https?:$/.test(u.protocol)) throw new Error("Donnez l'adresse d'un site qui commence par https://."); return `${u.protocol}//${u.hostname}/*`; };
/** Chrome montre lui-même la question, une fois par site. */
export async function autoriser(url: string): Promise<void> { if (!(await chrome.permissions.request({ origins: [origine(url)] }))) throw new Error("Sans votre accord, je ne peux pas voir ce site."); }

/** Un onglet du navigateur. */
export class Onglet implements Terrain {
  /** -1 : pas encore d'onglet, le premier site ouvert en créera un. */
  id = -1;
  constructor(private readonly devant: boolean) {}
  private async appeler(nom: keyof Outils, ...args: unknown[]): Promise<unknown> {
    const { url } = await chrome.tabs.get(this.id).catch(() => { throw new Error("L'onglet du site a été fermé."); });
    if (!url || !(await chrome.permissions.contains({ origins: [origine(url)] }))) throw new Error(url ? `Je n'ai pas votre accord pour ${new URL(url).hostname}.` : "Je n'ai pas accès à cette page.");
    const target = { tabId: this.id };
    await chrome.scripting.executeScript({ target, files: ["page.js"] });
    const [r] = await chrome.scripting.executeScript({ target, func: (n: keyof Outils, a: unknown[]) => globalThis.__paraphe!(n, a), args: [nom, args.map((x) => x ?? null)] as [keyof Outils, unknown[]] });
    const v = r?.result as Rendu | undefined | null;
    if (!v) throw new Error("La page a changé pendant que je travaillais.");
    if ("erreur" in v) throw new Error(v.erreur);
    return v.v;
  }
  /** Attend que la page ait fini de charger, si elle a commencé. */
  private async charge(partie: () => boolean) {
    for (const debut = Date.now(); ; await pause(60)) {
      const passe = Date.now() - debut;
      const { status } = await chrome.tabs.get(this.id);
      if (status === "complete" && (partie() || passe > 1200)) return;
      if (passe > 30_000) throw new Error("Le site met trop de temps à répondre.");
    }
  }
  async ouvrir(url: string) {
    origine(url);
    if (this.id < 0 || !(await chrome.tabs.get(this.id).then(() => true, () => false))) { this.id = (await chrome.tabs.create({ url, active: this.devant })).id!; await this.charge(() => false); return; }
    let parti = false;
    const voir = (id: number, c: { status?: string }) => { if (id === this.id && c.status === "loading") parti = true; };
    chrome.tabs.onUpdated.addListener(voir);
    try {
      const { url: la } = await chrome.tabs.get(this.id);
      if (la === url) await chrome.tabs.reload(this.id); else await chrome.tabs.update(this.id, { url });
      await this.charge(() => parti);
    } finally { chrome.tabs.onUpdated.removeListener(voir); }
  }
  async ecouter(recevoir: (g: Geste, l: string[]) => void) {
    const message = (m: unknown, de: { id?: string; tab?: chrome.tabs.Tab }) => {
      const x = m as { paraphe?: string; geste: Geste; lignes: string[] };
      if (x?.paraphe === "geste" && de.id === chrome.runtime.id && de.tab?.id === this.id) recevoir(x.geste, x.lignes);
    };
    const maj = (id: number, c: { status?: string }) => { if (id === this.id && c.status === "complete") void this.appeler("ecouter").catch(() => {}); };
    chrome.runtime.onMessage.addListener(message); chrome.tabs.onUpdated.addListener(maj);
    await this.appeler("ecouter");
    return () => { chrome.runtime.onMessage.removeListener(message); chrome.tabs.onUpdated.removeListener(maj); void this.appeler("cesser").catch(() => {}); };
  }
  async poser(v: string) { return (await this.appeler("poser", v)) as boolean; }
  async faire(g: Pick<Geste, "type" | "repere" | "valeur">, o?: { rythme?: number; seulementViser?: boolean }) {
    let parti = false;
    const voir = (id: number, c: { status?: string }) => { if (id === this.id && c.status === "loading") parti = true; };
    chrome.tabs.onUpdated.addListener(voir);
    try {
      const agit = !o?.seulementViser && (g.type === "cliquer" || g.type === "entree");
      let r: Fait;
      try { r = (await this.appeler("faire", g, o ?? {})) as Fait; }
      catch (e) { if (!agit || !parti) throw e; r = { libelle: g.repere.libelle, retrouve: null }; } // le clic a changé de page avant de répondre
      if (agit) { await pause(250); if (parti) await this.charge(() => true); }
      return r;
    } finally { chrome.tabs.onUpdated.removeListener(voir); }
  }
  async lire(r: Repere) { return (await this.appeler("lire", r)) as string | null; }
  async lignes() { return (await this.appeler("lignes")) as string[]; }
  async tableaux() { return (await this.appeler("tableaux")) as TableauLu[]; }
  async adresse() { return (await chrome.tabs.get(this.id)).url ?? ""; }
}
