import type { Champ, Cible, Source } from "./catalogue";
import type { Pilote, Retrouve } from "./moteur";
import type { Ligne } from "./recette";
import { plusRessemblant } from "./texte";

/** Pilote une vraie page affichée dans un cadre de même origine : vrais champs, vrais clics, vrai DOM. */
export class PilotePage implements Pilote {
  constructor(
    private readonly cadre: HTMLIFrameElement,
    private readonly o: { rythme: () => number; signal: AbortSignal; surAdresse: (app: string) => void },
  ) {}

  private get doc(): Document {
    const d = this.cadre.contentDocument;
    if (!d) throw new Error("La page n'est plus accessible.");
    return d;
  }

  private attendre(ms: number) {
    return new Promise<void>((ok) => {
      if (this.o.signal.aborted || ms <= 0) return ok();
      const fin = () => { clearTimeout(t); this.o.signal.removeEventListener("abort", fin); ok(); };
      const t = setTimeout(fin, ms);
      this.o.signal.addEventListener("abort", fin);
    });
  }

  async ouvrir(app: string) {
    this.o.surAdresse(app);
    const jeton = crypto.randomUUID();
    this.cadre.src = `/bac/index.html?app=${encodeURIComponent(app)}&n=${jeton}`;
    const fin = Date.now() + 10_000;
    for (;;) {
      const d = this.cadre.contentDocument;
      if (d?.location.search.includes(jeton) && d.body?.dataset.pret === app) break;
      if (this.o.signal.aborted) return;
      if (Date.now() > fin) throw new Error("La page ne s'est pas ouverte.");
      await new Promise((r) => setTimeout(r, 25));
    }
    await this.attendre(this.o.rythme() * 1.2);
  }

  private trouver<T extends HTMLElement>(c: Cible, genre: "champ" | "bouton"): { el: T; retrouve: Retrouve | null; libelle: string } {
    const libelleDe = (el: HTMLElement) =>
      ((genre === "champ" ? (el as HTMLInputElement).labels?.[0]?.textContent : el.textContent) ?? "").trim();
    const direct = this.doc.querySelector<T>(c.selecteur);
    if (direct) return { el: direct, retrouve: null, libelle: libelleDe(direct) };
    const tous = [...this.doc.querySelectorAll<T>(genre === "champ" ? "main input, main textarea" : "main button")];
    const i = plusRessemblant(c.libelle, tous.map(libelleDe));
    const el = tous[i];
    if (!el) throw new Error(`Je ne retrouve pas « ${c.libelle} » sur la page.`);
    return { el, retrouve: { attendu: c.libelle, trouve: libelleDe(el) }, libelle: libelleDe(el) };
  }

  /** Amène la main sur l'élément, pour que l'on voie toujours ce qui est visé. */
  private async montrer(el: HTMLElement) {
    const d = this.doc;
    el.scrollIntoView({ block: "center", inline: "nearest" });
    let main = d.getElementById("paraphe-main");
    if (!main) {
      main = d.createElement("div");
      main.id = "paraphe-main";
      main.setAttribute("aria-hidden", "true");
      d.body.append(main);
    }
    d.querySelectorAll(".paraphe-vise").forEach((x) => x.classList.remove("paraphe-vise"));
    const b = el.getBoundingClientRect();
    main.style.transform = `translate(${b.left + Math.min(b.width * 0.6, 160)}px, ${b.top + b.height * 0.55}px)`;
    el.classList.add("paraphe-vise");
    await this.attendre(this.o.rythme());
  }

  async lireTableau(s: Pick<Source, "tableau" | "colonnes">) {
    const table = this.doc.querySelector<HTMLTableElement>(s.tableau) ?? this.seulTableau();
    const entetes = [...table.querySelectorAll("thead th")].map((th) => (th.textContent ?? "").trim());
    const retrouves: Retrouve[] = [];
    const rangs = s.colonnes.map((c) => {
      const exact = entetes.indexOf(c.libelle);
      if (exact >= 0) return exact;
      const i = plusRessemblant(c.libelle, entetes);
      if (i < 0) throw new Error(`Je ne retrouve pas la colonne « ${c.libelle} ».`);
      retrouves.push({ attendu: c.libelle, trouve: entetes[i]! });
      return i;
    });
    if (new Set(rangs).size !== rangs.length) throw new Error("Deux colonnes se ressemblent trop, je préfère m'arrêter.");
    const lignes: Ligne[] = [];
    const trs = [...table.querySelectorAll<HTMLTableRowElement>("tbody tr")];
    for (const tr of trs) {
      if (this.o.signal.aborted) break;
      tr.scrollIntoView({ block: "nearest" });
      tr.classList.add("paraphe-lue");
      const cellules = [...tr.cells].map((td) => (td.textContent ?? "").trim());
      lignes.push(Object.fromEntries(s.colonnes.map((c, k) => [c.id, cellules[rangs[k]!] ?? ""])));
      await this.attendre(this.o.rythme() / 5);
    }
    return { lignes, retrouves };
  }

  private seulTableau(): HTMLTableElement {
    const t = this.doc.querySelectorAll<HTMLTableElement>("main table");
    if (t.length !== 1) throw new Error("Je ne retrouve pas le tableau sur la page.");
    return t[0]!;
  }

  async lireListe(selecteur: string): Promise<Ligne[]> {
    const table = this.doc.querySelector<HTMLTableElement>(selecteur) ?? this.seulTableau();
    return [...table.querySelectorAll<HTMLTableRowElement>("tbody tr")].map((tr) =>
      Object.fromEntries([...tr.cells].map((td) => [td.dataset.champ ?? "", (td.textContent ?? "").trim()])));
  }

  async saisir(c: Champ, valeur: string) {
    const { el, retrouve } = this.trouver<HTMLInputElement | HTMLTextAreaElement>(c, "champ");
    await this.montrer(el);
    if (this.o.signal.aborted) return retrouve;
    el.focus({ preventScroll: true });
    el.value = valeur;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    await this.attendre(this.o.rythme() / 3);
    return retrouve;
  }

  async lireChamp(c: Champ) {
    return this.trouver<HTMLInputElement>(c, "champ").el.value;
  }

  async viserBouton(c: Cible) {
    const { el, retrouve, libelle } = this.trouver<HTMLButtonElement>(c, "bouton");
    await this.montrer(el);
    return { libelle, retrouve };
  }

  async cliquer(c: Cible, libelleAttendu: string) {
    const { el, libelle } = this.trouver<HTMLButtonElement>(c, "bouton");
    if (libelle !== libelleAttendu) throw new Error("Le bouton a changé depuis votre accord.");
    el.click();
    await this.attendre(this.o.rythme());
  }
}
