import { note } from "../texte";

/**
 * Ce qui tourne dans la page du site : regarder des gestes, les refaire, lire ce qui est affiché.
 * Le même code sert dans le cadre de la démonstration et, par l'extension, sur n'importe quel site.
 */
export type Genre = "champ" | "liste" | "case" | "bouton" | "lien" | "autre";
/** Plusieurs façons de reconnaître un élément : si le site en change une, les autres suffisent souvent. */
export interface Repere { genre: Genre; libelle: string; id: string; nom: string; chemin: string; rang: number; /** Texte de la ligne de tableau qui le contient. */ ligne: string; /** Combien d'éléments de la page portaient ce nom. */ parmi?: number }
export interface Geste { type: "ecrire" | "choisir" | "cocher" | "cliquer" | "entree" | "secret" | /** Se rendre à l'adresse donnée dans « valeur ». */ "aller"; repere: Repere; valeur: string; /** Date machine : le champ veut 2027-01-31. */ iso?: boolean; /** Le champ n'accepte que 1200.5. */ nombre?: boolean; valide?: boolean; page: string }
export interface TableauLu { titre: string; colonnes: string[]; lignes: string[][] }
export interface Fait { libelle: string; retrouve: string | null; /** Où cliquer, quand on a seulement visé. « libre » : rien ne le recouvre. */ centre?: { x: number; y: number; libre: boolean } }

const net = (t: string | null | undefined) => (t ?? "").replace(/\s+/g, " ").trim();
const FIXE = (t: string) => (t && t.length < 80 && !/\d{4,}|[0-9a-f]{8,}|^:|:r|«|_r_/i.test(t) ? t : "");
const CLIQUABLE = "button,a,summary,input[type=submit],input[type=button],input[type=image],[role=button],[role=link],[role=tab],[role=menuitem],[role=option]";
/** Jamais lus, jamais gardés : mots de passe, codes reçus, cartes bancaires. */
const SECRET = "input[type=password],input[autocomplete$=password],input[autocomplete=one-time-code],input[autocomplete^=cc-]";
const MARQUE = "data-paraphe";
/** Au-delà, une ligne affichée est coupée : elle ne peut pas servir de preuve. */
export const LONGUEUR = 240;

function tous(doc: Document | ShadowRoot, sel: string): HTMLElement[] {
  const ici = [...doc.querySelectorAll<HTMLElement>(sel)];
  for (const el of doc.querySelectorAll<HTMLElement>("*")) if (el.shadowRoot) ici.push(...tous(el.shadowRoot, sel));
  return ici;
}
const visible = (el: HTMLElement) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden" && !el.closest(`[${MARQUE}]`);
const estTexte = (el: Element) => el.matches("textarea,input:not([type]),input[type=text],input[type=email],input[type=tel],input[type=url],input[type=number],input[type=search],input[type=date],input[type=time],input[type=month],input[type=datetime-local],input[type=password]") || (el as HTMLElement).isContentEditable;

function genreDe(el: HTMLElement): Genre {
  if (el.matches("input[type=checkbox],input[type=radio],[role=checkbox],[role=radio],[role=switch]")) return "case";
  if (el.matches("select")) return "liste";
  if (estTexte(el)) return "champ";
  if (el.matches("a,[role=link]")) return "lien";
  return el.matches(CLIQUABLE) ? "bouton" : "autre";
}
export function libelleDe(el: HTMLElement): string {
  const racine = el.getRootNode() as Document | ShadowRoot;
  const par = net((el.getAttribute("aria-labelledby") ?? "").split(/\s+/).map((i) => (i && racine.getElementById(i)?.textContent) || "").join(" "));
  const g = genreDe(el);
  if (g === "champ" || g === "liste" || g === "case") {
    const e = el as HTMLInputElement, copie = e.labels?.[0]?.cloneNode(true) as HTMLElement | undefined;
    copie?.querySelectorAll("input,select,textarea,option").forEach((x) => x.remove());
    return (net(copie?.textContent) || par || net(e.getAttribute("aria-label")) || net(e.placeholder) || net(e.title) || (g === "case" ? net(e.parentElement?.textContent) : "") || net(e.name)).slice(0, 120);
  }
  return (net(el.getAttribute("aria-label")) || par || net(el.innerText ?? el.textContent) || net((el as HTMLInputElement).value) || net(el.title) || net(el.querySelector("img")?.alt)).slice(0, 120);
}
function cheminDe(el: HTMLElement): string {
  const bouts: string[] = [];
  for (let e: Element | null = el; e && bouts.length < 4 && e.tagName !== "BODY"; e = e.parentElement) {
    const id = FIXE(e.id);
    if (id) { bouts.unshift(`#${CSS.escape(id)}`); break; }
    const freres = [...(e.parentElement?.children ?? [])].filter((x) => x.tagName === e!.tagName);
    bouts.unshift(e.tagName.toLowerCase() + (freres.length > 1 ? `:nth-of-type(${freres.indexOf(e) + 1})` : ""));
  }
  return bouts.join(">");
}
const RANGEE = "tr,[role=row],li";
const ligneDe = (el: HTMLElement) => net((el.closest(RANGEE) as HTMLElement | null)?.innerText).slice(0, 300);
/** La rangée contient ce texte, en entier : « F-203 » n'est pas dans « F-2031 ». */
const rangeeA = (el: HTMLElement, t: string) => { const l = ligneDe(el); for (let i = l.indexOf(t); i >= 0; i = l.indexOf(t, i + 1)) if (!/[\p{L}\p{N}]/u.test(l[i - 1] ?? "") && !/[\p{L}\p{N}]/u.test(l[i + t.length] ?? "")) return true; return false; };
const candidats = (doc: Document, g: Genre) => tous(doc, g === "champ" ? "input,textarea,[contenteditable]" : g === "liste" ? "select" : g === "case" ? "input[type=checkbox],input[type=radio],[role=checkbox],[role=radio],[role=switch]" : g === "autre" ? "body *" : CLIQUABLE)
  .filter((x) => visible(x) && (g === "bouton" || g === "lien" ? ["bouton", "lien"].includes(genreDe(x)) : genreDe(x) === g));

function decrire(el: HTMLElement): Repere {
  const genre = genreDe(el), libelle = libelleDe(el);
  const pareils = candidats(el.ownerDocument, genre).filter((x) => libelleDe(x) === libelle);
  return { genre, libelle, id: FIXE(el.id), nom: FIXE(el.getAttribute("name") ?? ""), chemin: cheminDe(el), rang: Math.max(0, pareils.indexOf(el)), ligne: ligneDe(el), parmi: pareils.length };
}

/** Retrouve l'élément. Si deux se valent, on s'arrête : un clic au mauvais endroit coûte plus cher qu'une question. */
function trouver(doc: Document, r: Repere): { el: HTMLElement; retrouve: string | null } | null {
  let liste = candidats(doc, r.genre);
  if (r.ligne) {
    const la = liste.filter((x) => rangeeA(x, r.ligne));
    if (new Set(la.map((x) => x.closest(RANGEE))).size !== 1) return null; // aucune ligne, ou plusieurs qui se valent
    liste = la;
  }
  const notes = liste.map((el) => {
    const l = libelleDe(el), mots = l === r.libelle ? 1 : note(r.libelle, l);
    let n = mots === 1 ? 5 : mots >= 0.55 ? mots * 4 : 0;
    if (r.libelle && l && mots === 0) return { el, l, n: 0 }; // « Envoyer » n'est pas « Ne pas envoyer », même avec le même identifiant
    if (r.id && el.id === r.id) n += 5;
    if (r.nom && el.getAttribute("name") === r.nom) n += 3;
    if (r.chemin && cheminDe(el) === r.chemin) n += 1;
    return { el, l, n };
  }).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n);
  const [a, b] = notes;
  if (!a) return null;
  let choisi = a;
  if (b && a.n - b.n < 0.5) {
    const egaux = notes.filter((x) => a.n - x.n < 0.5);
    if (egaux.some((x) => x.l !== a.l)) return null;
    const rang = liste.filter((x) => egaux.some((y) => y.el === x))[r.rang];
    if (!rang) return null;
    choisi = egaux.find((x) => x.el === rang)!;
  }
  return { el: choisi.el, retrouve: choisi.l !== r.libelle && r.libelle ? choisi.l : null };
}

export interface Ecoute { arreter(): void; /** Écrit une valeur dans le dernier champ touché, comme si on l'avait tapée. */ poser(v: string): boolean; /** Choisit dans une liste à la place de la personne, quand elle ne peut pas l'ouvrir elle-même. */ choisir(el: HTMLSelectElement, rang: number): void }
/** Écoute les gestes. « simule » : accepte aussi les gestes du robot, pour la démonstration. */
export function enregistrer(doc: Document, recevoir: (g: Geste, lignes: string[]) => void, simule = false): Ecoute {
  const vrai = (e: Event) => (e.isTrusted || simule) && !(e.composedPath()[0] as Element)?.closest?.(`[${MARQUE}]`);
  const page = () => doc.location.pathname + doc.location.search.replace(/&n=[^&]*/, "");
  const donner = (type: Geste["type"], el: HTMLElement, valeur = "", plus: Partial<Geste> = {}) => recevoir({ type, repere: decrire(el), valeur, page: page(), ...plus }, lignes(doc));
  let entree: { el: HTMLElement; valeur: string } | null = null; // après Entrée, le navigateur annonce encore le même changement
  const change = (e: Event) => {
    if (!vrai(e)) return;
    const el = e.composedPath()[0] as HTMLInputElement, deja = entree?.el === el && entree.valeur === el.value;
    entree = null;
    if (deja) return;
    if (el.matches?.(SECRET)) return donner("secret", el);
    if (el.matches?.("input[type=file]")) return;
    if (el.matches?.("select")) { const s = el as unknown as HTMLSelectElement; return donner("choisir", el, net(s.selectedOptions[0]?.textContent)); }
    if (genreDe(el) === "case") return donner("cocher", el, el.checked ? "oui" : "non");
    if (estTexte(el)) donner("ecrire", el, el.value, el.type === "date" ? { iso: true } : el.type === "number" ? { nombre: true } : {});
  };
  const sortie = (e: Event) => { const el = e.composedPath()[0] as HTMLElement; if (vrai(e) && el.isContentEditable) donner("ecrire", el, el.innerText.trim()); };
  const clic = (e: Event) => {
    if (!vrai(e)) return;
    const depart = e.composedPath()[0] as HTMLElement;
    const el = depart.closest?.<HTMLElement>(CLIQUABLE) ?? depart;
    if (!el?.tagName || ["champ", "liste", "case"].includes(genreDe(el)) || depart.closest("label") || el.matches("html,body,main,form,table,tr,td,th,p,h1,h2,h3,section,header,footer") ) return;
    if (genreDe(el) === "autre" && getComputedStyle(el).cursor !== "pointer") return;
    const b = el as HTMLButtonElement;
    donner("cliquer", el, "", { valide: el.matches("button,input") && b.type === "submit" && !!b.form });
  };
  const touche = (e: KeyboardEvent) => {
    const el = e.composedPath()[0] as HTMLInputElement;
    if (!vrai(e) || e.key !== "Enter" || e.isComposing || !el.matches?.("input") || !estTexte(el)) return;
    if (el.form?.querySelector("button:not([type=button]):not([type=reset]),input[type=submit]")) return; // le navigateur clique alors sur ce bouton
    entree = { el, valeur: el.value };
    if (el.matches(SECRET)) donner("secret", el); else donner("ecrire", el, el.value);
    donner("entree", el, "", { valide: true });
  };
  let dernier: HTMLElement | null = null;
  const vise = (e: Event) => { const el = e.composedPath()[0] as HTMLElement; if (el.tagName && genreDe(el) === "champ" && !el.matches(SECRET)) dernier = el; };
  const o = { capture: true } as const;
  doc.addEventListener("focusin", vise, o); doc.addEventListener("change", change, o); doc.addEventListener("focusout", sortie, o); doc.addEventListener("click", clic, o); doc.addEventListener("keydown", touche, o);
  const arreter = () => { doc.removeEventListener("focusin", vise, o); doc.removeEventListener("change", change, o); doc.removeEventListener("focusout", sortie, o); doc.removeEventListener("click", clic, o); doc.removeEventListener("keydown", touche, o); };
  return { arreter, poser(v) {
    if (!dernier?.isConnected) return false;
    const iso = dernier.matches("input[type=date]");
    ecrireDans(dernier, v);
    if (!simule) donner("ecrire", dernier, lireChamp(dernier), iso ? { iso } : {}); // en démonstration, l'événement suffit
    dernier.focus({ preventScroll: true });
    return lireChamp(dernier) !== "";
  }, choisir(el, rang) {
    if (!el.options[rang] || el.options[rang].disabled) return;
    el.focus({ preventScroll: true });
    el.selectedIndex = rang;
    annoncer(el);
    if (!simule) donner("choisir", el, net(el.selectedOptions[0]?.textContent));
  } };
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Attend que l'élément soit là et utilisable : beaucoup de sites affichent leurs formulaires en deux temps. */
async function attendre(doc: Document, r: Repere, ms: number) {
  const fin = Date.now() + ms;
  for (;;) {
    const t = trouver(doc, r);
    if (t && !(t.el as HTMLButtonElement).disabled && t.el.getAttribute("aria-disabled") !== "true") return t;
    if (Date.now() > fin) throw new Error(t ? `« ${r.libelle} » n'est pas utilisable.` : `Je ne retrouve pas « ${r.libelle || r.genre} »${r.ligne ? ` sur la ligne « ${r.ligne} »` : ""}.`);
    await pause(80);
  }
}

function montrer(el: HTMLElement) {
  const doc = el.ownerDocument;
  el.scrollIntoView({ block: "center", inline: "nearest" });
  let main = doc.querySelector<HTMLElement>(`[${MARQUE}]`);
  if (!main) {
    main = doc.createElement("div");
    main.setAttribute(MARQUE, ""); main.setAttribute("aria-hidden", "true");
    main.style.cssText = "position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;border:3px solid #1624d8;border-radius:6px;box-shadow:0 0 0 4px rgb(22 36 216/.22);transition:all .22s cubic-bezier(.2,.8,.2,1)";
    doc.documentElement.append(main);
  }
  const b = el.getBoundingClientRect();
  Object.assign(main.style, { transform: `translate(${b.left - 5}px,${b.top - 5}px)`, width: `${b.width + 10}px`, height: `${b.height + 10}px` });
}

function centreDe(el: HTMLElement) {
  const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
  return { x, y, libre: el.contains(el.ownerDocument.elementFromPoint(x, y)) };
}

type Fenetre = Window & typeof globalThis;
const annoncer = (el: HTMLElement) => { const f = el.ownerDocument.defaultView as Fenetre; for (const type of ["input", "change"]) el.dispatchEvent(new f.Event(type, { bubbles: true, composed: true })); };
/** Le réglage d'origine du navigateur : les sites faits avec React ou Vue voient alors le changement. */
function ecrireDans(el: HTMLElement, v: string) {
  const f = el.ownerDocument.defaultView as Fenetre;
  if (el.isContentEditable) el.textContent = v;
  else Object.getOwnPropertyDescriptor((el.matches("textarea") ? f.HTMLTextAreaElement : f.HTMLInputElement).prototype, "value")!.set!.call(el, v);
  annoncer(el);
  if (el.isContentEditable) el.blur();
}
const lireChamp = (el: HTMLElement) => (el.matches("select") ? net((el as HTMLSelectElement).selectedOptions[0]?.textContent) : genreDe(el) === "case" ? ((el as HTMLInputElement).checked ? "oui" : "non") : "value" in el ? String((el as HTMLInputElement).value) : el.innerText.trim());

export async function faire(doc: Document, g: Pick<Geste, "type" | "repere" | "valeur">, o: { rythme?: number; attente?: number; seulementViser?: boolean } = {}): Promise<Fait> {
  const { el, retrouve } = await attendre(doc, g.repere, o.attente ?? 8000);
  const libelle = libelleDe(el), vue = doc.defaultView!;
  montrer(el);
  await pause(o.rythme ?? 250);
  if (o.seulementViser) return { libelle, retrouve, centre: centreDe(el) };
  if (g.type === "cliquer") { if (el.matches("a[target]")) el.removeAttribute("target"); el.click(); return { libelle, retrouve }; }
  if (g.type === "entree") {
    const k = { key: "Enter", code: "Enter", keyCode: 13, bubbles: true, cancelable: true, composed: true };
    const suite = el.dispatchEvent(new (vue as Fenetre).KeyboardEvent("keydown", k));
    if (suite) (el as HTMLInputElement).form?.requestSubmit();
    return { libelle, retrouve };
  }
  el.focus({ preventScroll: true });
  if (g.type === "cocher") { if (lireChamp(el) !== g.valeur) el.click(); return { libelle, retrouve }; }
  if (g.type === "choisir") {
    const s = el as HTMLSelectElement, i = [...s.options].findIndex((x) => net(x.textContent).toLowerCase() === g.valeur.toLowerCase());
    if (i < 0) throw new Error(`« ${g.valeur} » n'est pas dans la liste « ${libelle} ».`);
    s.selectedIndex = i;
    annoncer(el);
  } else ecrireDans(el, g.valeur);
  return { libelle, retrouve };
}
export function lire(doc: Document, r: Repere): string | null { const t = trouver(doc, r); return t ? lireChamp(t.el) : null; }

/** Les textes affichés : c'est là qu'on voit si une action a marché. Les répétitions comptent. */
export function lignes(doc: Document): string[] {
  const t = (doc.body?.innerText ?? "").split("\n").map(net).filter((x) => x.length > 1);
  const statuts = [...doc.querySelectorAll<HTMLElement>("[role=status],[role=alert],[aria-live]")].map((x) => net(x.innerText)).filter(Boolean);
  // Une cellule par ligne : selon les sites, le navigateur coupe les rangées. On garde aussi la rangée entière.
  const rangees = [...doc.querySelectorAll<HTMLElement>("tbody tr")].slice(0, 400).map((x) => net([...x.children].map((c) => (c as HTMLElement).innerText).join(" ")));
  return [...statuts, ...rangees, ...t].slice(0, 1600).map((x) => x.slice(0, LONGUEUR));
}
export function tableaux(doc: Document): TableauLu[] {
  return [...doc.querySelectorAll<HTMLTableElement>("table")].filter(visible).flatMap((t) => {
    const tete = t.tHead?.rows[t.tHead.rows.length - 1] ?? t.rows[0];
    const colonnes = [...(tete?.cells ?? [])].map((c, i) => net(c.innerText) || `Colonne ${i + 1}`);
    const corps = [...t.rows].filter((r) => r !== tete && r.parentElement?.tagName !== "THEAD" && r.parentElement?.tagName !== "TFOOT" && r.cells.length === colonnes.length);
    if (colonnes.length < 2 || !corps.length) return [];
    const avant = t.caption?.innerText ?? [...doc.querySelectorAll<HTMLElement>("h1,h2,h3")].filter((h) => h.compareDocumentPosition(t) & 4).at(-1)?.innerText;
    return [{ titre: net(avant) || net(doc.title), colonnes: colonnes.map((c, i) => (colonnes.indexOf(c) === i ? c : `${c} (${i + 1})`)), lignes: corps.slice(0, 500).map((r) => [...r.cells].map((c) => net(c.innerText).slice(0, 500))) }];
  });
}
export const effacerMarque = (doc: Document) => doc.querySelectorAll(`[${MARQUE}]`).forEach((x) => x.remove());
