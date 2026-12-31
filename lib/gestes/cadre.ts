import { type Ecoute, type Geste, type Repere, enregistrer, faire, lignes, lire, tableaux } from "./page";
import type { Terrain } from "./terrain";

/** Un site de même origine, affiché dans un cadre de la page. */
export class Cadre implements Terrain {
  private ecoute: Ecoute | null = null;
  constructor(private readonly cadre: HTMLIFrameElement) {}
  private get doc(): Document {
    const d = this.cadre.contentDocument;
    if (!d?.body) throw new Error("La page du site n'est plus accessible.");
    return d;
  }
  async ouvrir(url: string) {
    const jeton = crypto.randomUUID();
    this.cadre.src = `${url}${url.includes("?") ? "&" : "?"}n=${jeton}`;
    for (const fin = Date.now() + 10_000; ; await new Promise((r) => setTimeout(r, 25))) {
      const d = this.cadre.contentDocument;
      if (d?.location.search.includes(jeton) && d.body?.dataset.pret) return;
      if (Date.now() > fin) throw new Error("La page ne s'est pas ouverte.");
    }
  }
  async ecouter(recevoir: (g: Geste, l: string[]) => void) {
    const brancher = () => { this.ecoute?.arreter(); this.ecoute = enregistrer(this.doc, recevoir, true); };
    brancher();
    this.cadre.addEventListener("load", brancher);
    return () => { this.cadre.removeEventListener("load", brancher); this.ecoute?.arreter(); this.ecoute = null; };
  }
  async poser(v: string) { return this.ecoute?.poser(v) ?? false; }
  faire(g: Pick<Geste, "type" | "repere" | "valeur">, o?: { rythme?: number; seulementViser?: boolean }) { return faire(this.doc, g, { attente: 3000, ...o }); }
  async lire(r: Repere) { return lire(this.doc, r); }
  async lignes() { return lignes(this.doc); }
  async tableaux() { return tableaux(this.doc); }
  async adresse() { const l = this.doc.location; return l.pathname + l.search.replace(/&?n=[^&]*/, ""); }
}
