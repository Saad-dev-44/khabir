import { mkdir } from "node:fs/promises";
import { type BrowserContext, type CDPSession, type Dialog, type Page, chromium } from "playwright";
import type { Fait, Geste, Repere } from "../gestes/page";
import type { Poste } from "../gestes/tache";
import { estWeb } from "./flow";
import type { Liste, Outils } from "./page";
import { PAGE } from "./page.texte";

/** Toujours la même taille : un site montre les mêmes boutons le jour où on l'enregistre et le jour où on le refait. */
export const TAILLE = { width: 1280, height: 800 } as const;
const MONDE = "paraphe", DIRE = "__parapheDire";
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type Entree =
  | { t: "bouge"; x: number; y: number } | { t: "bas" | "haut"; x: number; y: number; n: number; droit?: boolean }
  | { t: "roue"; x: number; y: number; dx: number; dy: number } | { t: "touche"; k: string } | { t: "texte"; v: string };
export interface Suiveur {
  image(jpeg: string): void; geste(g: Geste, lignes: string[]): void; change(): void;
  dialogue(d: Dialog): void; note(texte: string): void; ferme(): void;
}
/** La page a changé pendant qu'on lui parlait : on peut réessayer. */
class Partie extends Error { constructor() { super("La page a changé pendant que je travaillais."); } }

class Fenetre {
  private cdp!: CDPSession;
  private monde: number | null = null;
  private attente: number | null = null;
  private minuterie: ReturnType<typeof setTimeout> | undefined;
  constructor(readonly page: Page, private readonly p: Pilote) {}

  async brancher() {
    const c = (this.cdp = await this.page.context().newCDPSession(this.page));
    const { frameTree } = (await c.send("Page.getFrameTree")) as { frameTree: { frame: { id: string } } };
    c.on("Runtime.executionContextCreated", ({ context: x }) => {
      if (x.name !== MONDE || (x.auxData as { frameId?: string } | undefined)?.frameId !== frameTree.frame.id) return;
      this.monde = x.id;
      if (this.p.ecoute) void this.appeler("ecouter").catch(() => {});
    });
    c.on("Runtime.executionContextDestroyed", (e) => { if (e.executionContextId === this.monde) this.monde = null; });
    c.on("Runtime.executionContextsCleared", () => { this.monde = null; });
    c.on("Runtime.bindingCalled", (e) => {
      if (e.name !== DIRE || e.executionContextId !== this.monde || !this.p.ecoute) return;
      const m = JSON.parse(e.payload) as { geste: Geste; lignes: string[] };
      this.p.suiveur.geste(m.geste, m.lignes);
    });
    c.on("Page.screencastFrame", (f) => {
      if (this.p.active === this) this.p.suiveur.image(f.data);
      // Sans accusé de réception, Chrome cesse d'envoyer : personne ne regarde, rien ne tourne pour rien.
      this.attente = f.sessionId;
      if (!this.p.regarde || this.p.active !== this) return;
      // Une publicité qui bouge ne doit pas occuper l'ordinateur : deux images par seconde quand personne n'agit.
      if (this.p.vif) this.accuser(); else { clearTimeout(this.minuterie); this.minuterie = setTimeout(() => this.accuser(), 500); }
    });
    await c.send("Page.enable"); await c.send("Runtime.enable");
    await c.send("Runtime.addBinding", { name: DIRE, executionContextName: MONDE });
    await c.send("Page.addScriptToEvaluateOnNewDocument", { source: PAGE, worldName: MONDE, runImmediately: true });
    await c.send("Page.startScreencast", { format: "jpeg", quality: 80, maxWidth: TAILLE.width, maxHeight: TAILLE.height });
  }
  accuser() {
    clearTimeout(this.minuterie);
    if (this.attente === null) return;
    void this.cdp.send("Page.screencastFrameAck", { sessionId: this.attente }).catch(() => {});
    this.attente = null;
  }
  reprendre() {
    this.accuser();
    void this.cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 80 }).then((r) => { if (this.p.active === this) this.p.suiveur.image(r.data); }, () => {});
  }
  async appeler<N extends keyof Outils>(nom: N, ...args: Parameters<Outils[N]>): Promise<Awaited<ReturnType<Outils[N]>>> {
    for (const fin = Date.now() + 10_000; this.monde === null; await pause(30)) if (Date.now() > fin || this.page.isClosed()) throw new Partie();
    let r;
    try { r = await this.cdp.send("Runtime.evaluate", { expression: `__parapheOutils(${JSON.stringify(nom)}, ${JSON.stringify(args)})`, contextId: this.monde, awaitPromise: true, returnByValue: true }); }
    catch { throw new Partie(); }
    const v = r.result.value as { v: unknown } | { erreur: string } | undefined;
    if (!v) throw new Partie();
    if ("erreur" in v) throw new Error(v.erreur);
    return v.v as Awaited<ReturnType<Outils[N]>>;
  }
  /** Une lecture ne change rien : on peut la refaire si la page vient de changer. */
  async relire<N extends "lire" | "lignes" | "liste">(nom: N, ...args: Parameters<Outils[N]>): Promise<Awaited<ReturnType<Outils[N]>>> {
    for (let i = 0; ; i++) try { return await this.appeler(nom, ...args); } catch (e) { if (!(e instanceof Partie) || i > 3 || this.page.isClosed()) throw e; await pause(150); }
  }
}

/** Le Chrome de cet ordinateur, sans fenêtre, avec un profil à part. */
export class Pilote implements Poste {
  private ctx: BrowserContext | null = null;
  private fenetres: Fenetre[] = [];
  private arrivees: Promise<unknown> = Promise.resolve();
  ecoute = false;
  regarde = false;
  private dernier = 0;
  constructor(private readonly profil: string, readonly suiveur: Suiveur) {}

  get active(): Fenetre | undefined { return this.fenetres.at(-1); }
  /** On vient d'agir dans le site : l'image doit suivre. */
  get vif() { return Date.now() - this.dernier < 1500; }
  private agit() { this.dernier = Date.now(); this.active?.accuser(); }
  get ouvert() { return !!this.ctx; }
  get nombre() { return this.fenetres.length; }
  get url() { const u = this.active?.page.url() ?? ""; return estWeb(u) ? u : ""; }
  async titre() { return (await this.active?.page.title().catch(() => "")) ?? ""; }

  async demarrer() {
    if (this.ctx) return;
    await mkdir(this.profil, { recursive: true, mode: 0o700 });
    let ctx: BrowserContext;
    try {
      // Le bac à sable de Chrome reste en place : on ouvre de vrais sites.
      ctx = await chromium.launchPersistentContext(this.profil, { channel: "chrome", headless: true, chromiumSandbox: true, viewport: TAILLE, acceptDownloads: false });
    } catch (e) {
      const m = String(e);
      throw new Error(/is not found|Executable doesn't exist/i.test(m) ? "Je ne trouve pas Google Chrome sur cet ordinateur. Installez-le, puis réessayez." : /ProcessSingleton|already in use|SingletonLock/i.test(m) ? "Paraphe est déjà ouvert ailleurs sur cet ordinateur. Fermez l'autre, puis réessayez." : "Chrome n'a pas pu démarrer.");
    }
    this.ctx = ctx;
    ctx.on("close", () => { this.ctx = null; this.fenetres = []; this.suiveur.ferme(); });
    ctx.on("page", (p) => { this.arrivees = this.arrivees.then(() => this.accueillir(p)).catch(() => {}); });
    await this.accueillir(ctx.pages()[0] ?? (await ctx.newPage()));
  }
  async fermer() { await this.ctx?.close().catch(() => {}); }

  private async accueillir(page: Page) {
    if (page.isClosed() || this.fenetres.some((f) => f.page === page)) return;
    const f = new Fenetre(page, this);
    page.on("dialog", (d) => { if (d.type() === "beforeunload") void d.accept().catch(() => {}); else this.suiveur.dialogue(d); });
    page.on("filechooser", () => this.suiveur.note("L'envoi de fichiers n'est pas encore possible ici."));
    page.on("download", () => this.suiveur.note("Le téléchargement de fichiers n'est pas encore possible ici."));
    page.on("crash", () => this.suiveur.note("Cette page a planté. Rechargez-la."));
    for (const e of ["framenavigated", "load"] as const) page.on(e as "load", () => this.suiveur.change());
    page.on("close", () => { this.fenetres = this.fenetres.filter((x) => x !== f); this.active?.reprendre(); this.suiveur.change(); });
    await f.brancher();
    if (page.isClosed()) return;
    this.fenetres.push(f);
    f.reprendre();
    this.suiveur.change();
  }
  voir(oui: boolean) { this.regarde = oui; if (oui) this.active?.reprendre(); }
  async fermerFenetre() { if (this.fenetres.length > 1) await this.active!.page.close(); }

  async ecouter(oui: boolean) { this.ecoute = oui; await Promise.all(this.fenetres.map((f) => f.appeler(oui ? "ecouter" : "cesser").catch(() => {}))); }

  /** Ouvre une adresse dans la fenêtre affichée. */
  async aller(url: string) {
    if (!estWeb(url)) throw new Error("Donnez l'adresse d'un site qui commence par https://.");
    await this.demarrer();
    this.agit();
    const { page } = this.active!;
    try { await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 }); }
    catch (e) {
      const m = String(e);
      if (/ERR_ABORTED|interrupted by another navigation/.test(m)) return; // le site nous a déjà envoyés ailleurs
      throw new Error(/NAME_NOT_RESOLVED/.test(m) ? "Ce site n'existe pas. Vérifiez l'adresse." : /INTERNET_DISCONNECTED/.test(m) ? "Cet ordinateur n'est pas connecté à Internet." : /Timeout/.test(m) ? "Le site met trop de temps à répondre." : /ERR_CERT|ERR_SSL/.test(m) ? "La connexion à ce site n'est pas sûre : je ne l'ouvre pas." : "Je n'arrive pas à ouvrir ce site.");
    }
    await page.waitForLoadState("load", { timeout: 4000 }).catch(() => {});
  }
  /** Début d'un passage : une seule fenêtre, à l'adresse de départ. */
  async ouvrir(url: string) { await this.demarrer(); while (this.fenetres.length > 1) await this.fermerFenetre(); await this.aller(url); }
  async reculer() { await this.active?.page.goBack({ waitUntil: "domcontentloaded", timeout: 15_000 }).catch(() => null); }
  async recharger() { await this.active?.page.reload({ waitUntil: "domcontentloaded", timeout: 30_000 }).catch(() => null); }

  async entrer(e: Entree): Promise<Liste | null> {
    const f = this.active;
    if (!f) return null;
    this.agit();
    const { mouse, keyboard } = f.page;
    switch (e.t) {
      case "bouge": await mouse.move(e.x, e.y); break;
      case "bas": {
        const l = e.droit ? null : await f.relire("liste", e.x, e.y);
        await mouse.move(e.x, e.y);
        if (l) return l;
        await mouse.down({ clickCount: e.n, button: e.droit ? "right" : "left" });
        break;
      }
      case "haut": await mouse.move(e.x, e.y); await mouse.up({ clickCount: e.n, button: e.droit ? "right" : "left" }); break;
      case "roue": await mouse.move(e.x, e.y); await mouse.wheel(e.dx, e.dy); break;
      case "texte": await keyboard.insertText(e.v); break;
      case "touche":
        if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.k)) { const l = await f.relire("liste", null, null); if (l) return l; }
        if ([...e.k].length === 1) await keyboard.type(e.k); else await keyboard.press(e.k);
    }
    return null;
  }
  async choisir(rang: number) { await this.active?.appeler("choisir", rang); }

  /** Cherche dans la fenêtre affichée, puis dans celles de dessous, jusqu'à trouver. */
  private async viser(g: Pick<Geste, "type" | "repere" | "valeur">, rythme: number): Promise<{ f: Fenetre; v: Fait }> {
    let souci: unknown = null;
    for (const fin = Date.now() + 10_000; ;) {
      await this.arrivees;
      for (const f of [...this.fenetres].reverse()) {
        try { return { f, v: await f.appeler("faire", g, { rythme, attente: 200, seulementViser: true }) }; } catch (e) { if (!(e instanceof Partie) || !souci) souci = e; }
      }
      if (!this.fenetres.length || Date.now() > fin) throw souci ?? new Error("Le navigateur a été fermé.");
      await pause(80);
    }
  }
  async faire(g: Pick<Geste, "type" | "repere" | "valeur">, o: { rythme?: number; seulementViser?: boolean } = {}): Promise<Fait> {
    if (g.type === "aller") { if (!o.seulementViser) await this.aller(g.valeur); return { libelle: g.valeur, retrouve: null }; }
    this.agit();
    const { f, v } = await this.viser(g, o.rythme ?? 190);
    if (o.seulementViser) return v;
    const { page } = f;
    let parti = false;
    const voir = (r: { isNavigationRequest(): boolean; frame(): unknown }) => { try { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) parti = true; } catch { /* requête sans cadre */ } };
    page.on("request", voir);
    try {
      const simuler = async () => { try { await f.appeler("faire", g, { rythme: 0, attente: 1500 }); } catch (e) { if (!(e instanceof Partie) || !(parti || page.isClosed())) throw e; } };
      /** Un vrai clic de souris, là où l'élément s'est arrêté de bouger. */
      const cliquer = async (): Promise<boolean> => {
        let c = v.centre;
        for (let i = 0; i < 12; i++) {
          await pause(50);
          const n = (await f.appeler("faire", g, { rythme: 0, attente: 1500, seulementViser: true })).centre;
          const calme = c && n && Math.abs(c.x - n.x) < 1 && Math.abs(c.y - n.y) < 1;
          c = n;
          if (calme) break;
        }
        if (!c?.libre) return false;
        await page.mouse.click(c.x, c.y);
        return true;
      };
      if (g.type === "cliquer") { if (!(await cliquer())) await simuler(); }
      else if (g.type === "entree") { if (await cliquer()) await page.keyboard.press("Enter"); else await simuler(); }
      else if (g.type === "ecrire" && !(g as Geste).iso && (await cliquer())) {
        // Comme une vraie frappe : les éditeurs de texte et les champs à suggestions ne voient pas une valeur posée par un script.
        await page.keyboard.press("ControlOrMeta+a");
        if (g.valeur) await page.keyboard.insertText(g.valeur); else await page.keyboard.press("Backspace");
        if (g.valeur && !(await f.relire("lire", g.repere))?.trim()) await simuler();
      } else await simuler();
      if (g.type === "cliquer" || g.type === "entree") {
        await pause(250);
        if (parti && !page.isClosed()) await page.waitForLoadState("domcontentloaded", { timeout: 30_000 }).catch(() => {});
        await this.arrivees;
      }
      return { libelle: v.libelle, retrouve: v.retrouve };
    } finally { page.off("request", voir); }
  }
  async lire(r: Repere) { for (const f of [...this.fenetres].reverse()) { const v = await f.relire("lire", r).catch(() => null); if (v !== null) return v; } return null; }
  async lignes() { return (await Promise.all([...this.fenetres].reverse().map((f) => f.relire("lignes").catch(() => [] as string[])))).flat(); }
}
