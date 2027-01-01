import type { Resultat } from "../moteur";
import { lireDate } from "../recette";
import { lireNombre, normaliser, ressemblance } from "../texte";
import { type Fait, type Geste, LONGUEUR, type Repere, type TableauLu } from "./page";

/** Une tâche montrée une fois : les gestes, et d'où vient chaque valeur. */
/** « nombre » écrit 1200,5 et « point » 1200.5 ; le 2 garde deux décimales, « iso » écrit 2027-01-31. */
export const TOUTES = ["tel", "nombre", "point", "nombre2", "point2", "iso"] as const;
export type Forme = (typeof TOUTES)[number];
export type Morceau = string | { colonne: string; forme: Forme };
export interface Etape { geste: Geste; valeur: Morceau[]; ligne: Morceau[]; /** Le nom du bouton, quand il contient une valeur qui change : un client trouvé par une recherche. */ libelle?: Morceau[]; /** Rien ne part sans accord avant ce geste. */ accord: boolean }
export interface Tache { version: 1; titre: string; depart: string; etapes: Etape[]; preuve: Morceau[]; /** Page et titre du tableau, pour le relire plus tard. */ source: { page: string; titre: string } | null; colonnes: string[] }
export type Rangee = Record<string, string>;

export const enRangees = (t: Pick<TableauLu, "colonnes" | "lignes">): Rangee[] => t.lignes.map((l) => Object.fromEntries(t.colonnes.map((c, i) => [c, l[i] ?? ""])));

const FORMES: Record<Forme, (v: string) => string> = {
  tel: (v) => v,
  nombre: (v) => { const n = lireNombre(v); return n === null ? v : String(n).replace(".", ","); },
  point: (v) => { const n = lireNombre(v); return n === null ? v : String(n); },
  nombre2: (v) => { const n = lireNombre(v); return n === null ? v : n.toFixed(2).replace(".", ","); },
  point2: (v) => { const n = lireNombre(v); return n === null ? v : n.toFixed(2); },
  iso: (v) => { const d = lireDate(v); return d ? `${d[0]}-${String(d[1]).padStart(2, "0")}-${String(d[2]).padStart(2, "0")}` : v; },
};
export function remplir(m: readonly Morceau[], r: Rangee): { texte: string; vides: string[] } {
  const vides: string[] = [];
  const texte = m.map((x) => { if (typeof x === "string") return x; const v = (r[x.colonne] ?? "").trim(); if (!v) vides.push(x.colonne); return FORMES[x.forme](v); }).join("");
  return { texte, vides };
}

/** Sans accents ni majuscules, mais avec la même longueur : les places dans le texte restent justes. */
const plier = (t: string) => Array.from({ length: t.length }, (_, i) => { const c = t[i]!, f = c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(); return f.length === 1 ? f : c; }).join("");
/** Reconnaît, dans ce qui a été écrit, les valeurs de la ligne d'exemple. Le reste sera répété tel quel. */
export function deviner(ecrit: string, r: Rangee, libelle = ""): Morceau[] {
  ecrit = ecrit.replace(/[\u00a0\u202f]/g, " ");
  const t = ecrit.trim();
  if (!t) return [];
  const cases = Object.entries(r).filter(([, v]) => v.trim());
  const entiers = cases.flatMap(([colonne, v]) => TOUTES.filter((f) => FORMES[f](v.trim()) === t || (f === "tel" && normaliser(v) === normaliser(t) && normaliser(t).length > 2)).slice(0, 1).map((forme) => ({ colonne, forme })));
  if (entiers.length) return [entiers.sort((a, b) => ressemblance(libelle, b.colonne) - ressemblance(libelle, a.colonne))[0]!];
  let morceaux: Morceau[] = [ecrit];
  const cherches = cases.flatMap(([colonne, brut]) => [...new Map(TOUTES.map((forme) => [FORMES[forme](brut.trim()), { colonne, forme }] as const).reverse())]);
  for (const [v, { colonne, forme }] of cherches.filter(([v]) => v.length >= 3).sort((a, b) => b[0].length - a[0].length)) {
    morceaux = morceaux.flatMap((m) => {
      if (typeof m !== "string") return [m];
      const sortie: Morceau[] = [];
      let reste = m;
      for (;;) {
        const i = plier(reste).indexOf(plier(v)), mot = /[\p{L}\p{N}]/u;
        if (i < 0) break;
        // « Paris » ne doit pas être trouvé dans « Parisien ».
        if (mot.test(reste[i - 1] ?? "") || mot.test(reste[i + v.length] ?? "")) { sortie.push(reste.slice(0, i + v.length)); reste = reste.slice(i + v.length); continue; }
        sortie.push(reste.slice(0, i), { colonne, forme }); reste = reste.slice(i + v.length);
      }
      return [...sortie, reste];
    });
  }
  return morceaux.filter((m) => m !== "").reduce<Morceau[]>((s, m) => { const d = s.at(-1); if (typeof m === "string" && typeof d === "string") s[s.length - 1] = d + m; else s.push(m); return s; }, []);
}
export const colonnesDe = (m: readonly Morceau[]) => m.flatMap((x) => (typeof x === "string" ? [] : [x.colonne]));
export const enClair = (m: readonly Morceau[]) => m.map((x) => (typeof x === "string" ? x : `[${x.colonne}]`)).join("");

const pareil = (a: Repere, b: Repere) => a.genre === b.genre && a.libelle === b.libelle && a.id === b.id && a.chemin === b.chemin && a.rang === b.rang;
/** Un champ corrigé trois fois ne compte qu'une fois, avec sa dernière valeur. */
export function ranger(gestes: readonly Geste[]): Geste[] {
  return gestes.reduce<Geste[]>((s, g) => {
    if (g.type === "ecrire" || g.type === "choisir" || g.type === "cocher" || g.type === "secret") {
      for (let i = s.length - 1; i >= 0 && s[i]!.type !== "cliquer" && s[i]!.type !== "entree"; i--) if (s[i]!.type === g.type && pareil(s[i]!.repere, g.repere)) { s.splice(i, 1); break; }
    }
    return [...s, g];
  }, []);
}
export const ENGAGE = /\b(pay\w*|virement\w*|supprim\w*|effac\w*|delete|remove|envoy\w*|send|publi\w*|command\w*|achet\w*|buy|order|confirm\w*|valid\w*|submit|sign\w*)\b/;
export const estGrave = (libelle: string) => /\b(pay\w*|virement\w*|transfer\w*|supprim\w*|effac\w*|delete|remove|achet\w*|buy|resili\w*|commander|commandez|checkout|place (your )?order)\b/.test(normaliser(libelle)) || /حذف|دفع|شراء|اشتر|تحويل/.test(libelle);

export function apprendre(o: { gestes: readonly Geste[]; exemple: Rangee; depart: string; avant: readonly string[]; apres: readonly string[]; /** Toutes les lignes : la preuve doit les distinguer. */ rangees: readonly Rangee[]; source: Tache["source"]; titre: string }): Tache {
  const gestes = ranger(o.gestes);
  const dernier = gestes.findLastIndex((g) => g.type === "cliquer" || g.type === "entree");
  const etapes = gestes.map((g, i): Etape => {
    const colonnes = deviner(g.repere.ligne, o.exemple).filter((x) => typeof x !== "string");
    return { geste: g, valeur: g.type === "ecrire" || g.type === "choisir" ? deviner(g.valeur, o.exemple, g.repere.libelle) : g.valeur ? [g.valeur] : [], ligne: colonnes.slice(0, 1),
      accord: (g.type === "cliquer" || g.type === "entree") && (i === dernier || !!g.valide || ENGAGE.test(normaliser(g.repere.libelle))) };
  });
  return { version: 1, titre: o.titre, depart: o.depart, etapes, preuve: trouverPreuve(o.avant, o.apres, o.exemple, o.rangees), source: o.source, colonnes: Object.keys(o.exemple) };
}
/** « Dossier 48213 créé pour [Client] » : 48213 changera la prochaine fois. On ne garde que le morceau qui se répétera. */
export function sansHasard(m: Morceau[]): Morceau[] {
  const bouts: Morceau[][] = [[]];
  for (const x of m.flatMap((y): (Morceau | null)[] => (typeof y === "string" ? y.split(/(\S*\d\S*)/).map((z) => (/\d/.test(z) ? null : z)) : [y]))) { if (x === null) bouts.push([]); else if (x) bouts.at(-1)!.push(x); }
  const poids = (b: Morceau[]) => colonnesDe(b).length * 1000 + enClair(b).trim().length;
  const m2 = bouts.sort((a, b) => poids(b) - poids(a))[0]!;
  // Les virgules et les espaces des bords ne prouvent rien.
  return m2.map((x, i) => (typeof x !== "string" ? x : i === 0 && i === m2.length - 1 ? x.trim() : i === 0 ? x.replace(/^[^\p{L}\p{N}]+/u, "") : i === m2.length - 1 ? x.replace(/[^\p{L}\p{N}]+$/u, "") : x)).filter((x) => x !== "");
}
/** Ce qui est apparu à l'écran après le dernier clic : c'est ce que le robot cherchera à chaque ligne. */
export function trouverPreuve(avant: readonly string[], apres: readonly string[], r: Rangee, toutes: readonly Rangee[] = [r]): Morceau[] {
  const deja = new Set(avant);
  const neuves = [...new Set(apres)].filter((l) => !deja.has(l) && l.length < LONGUEUR).map((l, i) => {
    const m = sansHasard(deviner(l, r));
    return { m, l, i, n: new Set(colonnesDe(m)).size, d: new Set(toutes.map((x) => normaliser(remplir(m, x).texte))).size };
  });
  const [a] = neuves.filter((x) => normaliser(enClair(x.m)).length > 2).sort((x, y) => y.d - x.d || y.n - x.n || x.i - y.i);
  return a?.m ?? [];
}

/** Le navigateur qui montre et refait : un cadre dans la démonstration, un onglet dans l'extension. */
export interface Poste {
  ouvrir(url: string): Promise<void>;
  faire(g: Pick<Geste, "type" | "repere" | "valeur">, o?: { rythme?: number; seulementViser?: boolean }): Promise<Fait>;
  lire(r: Repere): Promise<string | null>;
  lignes(): Promise<string[]>;
}
export interface Demande { nom: string; rang: number; total: number; bouton: string; contenu: { libelle: string; valeur: string }[]; motif: string | null; grave: boolean }
export type Reponse = "signer" | "tout_signer" | "passer" | "arreter";
export interface Suivi {
  poste: Poste; signal: AbortSignal; rythme: () => number; /** Temps laissé au site pour confirmer. */ patience?: number;
  /** Accord déjà donné pour toutes les lignes, par une délégation signée. */ seul: boolean;
  demander(d: Demande): Promise<Reponse>;
  secret(libelle: string): Promise<void>;
  surLigne(rang: number, nom: string, etape: string): void;
  surResultat(r: Resultat, cle: string): void;
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const utiles = (t: Tache) => [...new Set(t.etapes.flatMap((e) => [...colonnesDe(e.valeur), ...colonnesDe(e.ligne)]))];
export const cleDe = (t: Tache, r: Rangee) => JSON.stringify(utiles(t).map((c) => normaliser(r[c] ?? "")));
export const nomDe = (t: Tache, r: Rangee) => { const c = utiles(t)[0] ?? t.colonnes[0]; return (c && r[c]) || "Ligne"; };

export function verifierTache(t: Tache): string | null {
  if (!t.etapes.length) return "Je n'ai vu aucun geste. Recommencez la démonstration.";
  if (!utiles(t).length) return "Rien de ce que vous avez écrit ne vient du tableau : je referais la même chose à chaque ligne. Reliez au moins une valeur à une colonne.";
  if (!t.etapes.some((e) => e.accord)) return "Il manque le bouton qui enregistre ou qui envoie.";
  return null;
}

export async function refaire(t: Tache, rangees: readonly Rangee[], o: Suivi): Promise<{ resultats: Resultat[]; arrete: boolean; message: string | null }> {
  const resultats: Resultat[] = [];
  let lot = o.seul, rates = 0, doute = false;
  const faites = new Set<string>(), acceptes = new Set<string>(); // ce qui est déjà fait ; les noms qui ont changé et que vous avez acceptés
  const traces = rangees.map((r) => normaliser(remplir(t.preuve, r).texte));
  const stop = () => { if (o.signal.aborted) throw new DOMException("Arrêt", "AbortError"); };
  for (const [i, r] of rangees.entries()) {
    const nom = nomDe(t, r), cle = cleDe(t, r);
    const finir = (etat: Resultat["etat"], detail: string, plus: Partial<Resultat> = {}) => { const x = { nom, etat, detail, ...plus }; resultats.push(x); o.surResultat(x, cle); };
    let clique = false, change: string | null = null;
    const contenu: { libelle: string; valeur: string; repere: Repere; trouve: string }[] = [];
    let accord: Resultat["accord"];
    try {
      stop();
      const vides = [...new Set(t.etapes.flatMap((e) => [...remplir(e.valeur, r).vides, ...remplir(e.ligne, r).vides]))];
      if (vides.length) { finir("incomplete", `information manquante (${vides.join(", ")}). Rien n'a été envoyé.`); continue; }
      if (faites.has(cle)) { finir("deja", "la même ligne est déjà plus haut dans le tableau."); continue; }
      // La trace attendue à l'écran. Si elle ne vaut que pour cette ligne, la voir avant de cliquer veut dire « déjà fait ».
      const attendu = traces[i]!, propre = colonnesDe(t.preuve).length > 0 && remplir(t.preuve, r).vides.length === 0 && traces.filter((x) => x === attendu).length === 1;
      const compter = async () => (attendu ? (await o.poste.lignes()).filter((l) => normaliser(l).includes(attendu)).length : 0);
      let avant = 0;
      o.surLigne(i, nom, "J'ouvre le site");
      await o.poste.ouvrir(t.depart);
      let fini: "passee" | "deja" | null = null;
      for (const [k, e] of t.etapes.entries()) {
        stop();
        const g = { ...e.geste, valeur: remplir(e.valeur, r).texte, repere: { ...e.geste.repere, ligne: e.ligne.length ? remplir(e.ligne, r).texte : "", ...(e.libelle && { libelle: remplir(e.libelle, r).texte }) } };
        if (g.type === "secret") { o.surLigne(i, nom, "J'attends votre mot de passe"); await o.secret(g.repere.libelle); continue; }
        if (e.accord) {
          avant = await compter();
          if (!clique && propre && avant) { fini = "deja"; break; }
          const vise = await o.poste.faire(g, { rythme: o.rythme(), seulementViser: true });
          const relire = () => Promise.all(contenu.map((c) => o.poste.lire(c.repere)));
          const grave = estGrave(vise.libelle);
          const renomme = vise.retrouve && !acceptes.has(vise.libelle) ? `Le bouton s'appelait « ${g.repere.libelle} ». Il s'appelle maintenant « ${vise.libelle} ».` : null;
          let motif: string | null = renomme ?? change ?? (doute ? "Le site n'a pas confirmé la ligne précédente. Regardez-le avant de signer." : null);
          for (;;) {
            stop();
            const vu = await relire(), fidele = vu.every((v, n) => v === null || normaliser(v) === normaliser(contenu[n]!.valeur));
            if (lot && fidele && !motif && !grave) break;
            o.surLigne(i, nom, "J'attends votre accord");
            const d = await o.demander({ nom, rang: i + 1, total: rangees.length, bouton: vise.libelle, contenu: contenu.map((c, n) => ({ libelle: c.libelle, valeur: vu[n] ?? c.valeur })), grave,
              motif: motif ?? (fidele ? (grave ? "Ce bouton est sensible : je demande à chaque fois." : null) : "La page ne contient pas exactement ce que j'avais écrit.") });
            stop();
            if (d === "arreter") throw new DOMException("Arrêt", "AbortError");
            if (d === "passer") { fini = "passee"; break; }
            const apres = await relire();
            if (apres.some((v, n) => v !== vu[n])) { motif = "La page a changé pendant que vous lisiez. Relisez avant de signer."; continue; }
            if (d === "tout_signer") lot = true;
            for (const x of [vise.libelle, ...contenu.map((c) => c.trouve)]) acceptes.add(x);
            break;
          }
          if (fini) break;
          accord = { heure: new Date().toISOString(), lot };
          clique = true;
        }
        if (e.libelle) { const v = await o.poste.faire(g, { rythme: 0, seulementViser: true }); if (v.retrouve) throw new Error(`Je ne retrouve pas « ${g.repere.libelle} », seulement « ${v.libelle} ».`); }
        o.surLigne(i, nom, { ecrire: `J'écris « ${g.repere.libelle} »`, choisir: `Je choisis « ${g.repere.libelle} »`, cocher: `Je coche « ${g.repere.libelle} »`, cliquer: `Je clique sur « ${g.repere.libelle} »`, entree: "Je valide", aller: "J'ouvre la page" }[g.type]);
        const { libelle, retrouve } = await o.poste.faire(g, { rythme: o.rythme() });
        if (retrouve && !e.accord && !acceptes.has(libelle)) change ??= `Le site a changé : « ${g.repere.libelle} » s'appelle maintenant « ${libelle} ». Vérifiez que tout est à sa place.`;
        if (g.type === "ecrire" || g.type === "choisir") contenu.push({ libelle: g.repere.libelle, valeur: g.valeur, repere: g.repere, trouve: libelle });
        else if (k < t.etapes.length - 1) await pause(60);
      }
      if (fini === "passee") { finir("passee", "vous avez choisi de passer cette ligne."); continue; }
      if (fini === "deja") { finir("deja", "déjà présente sur le site, pas de doublon."); continue; }
      const signe = Object.fromEntries(contenu.map((c) => [c.libelle, c.valeur]));
      if (!clique && !attendu) { finir("faite", "toutes les étapes sont faites.", { contenu: signe }); faites.add(cle); rates = 0; continue; }
      let vu = false;
      for (const fin = Date.now() + (o.patience ?? 6000); attendu && !vu && Date.now() < fin && !o.signal.aborted;) { vu = await compter().then((n) => n > avant, () => false); if (!vu) await pause(150); }
      if (vu) { finir("faite", "fait, et retrouvé sur le site.", { accord, contenu: signe }); faites.add(cle); rates = 0; doute = false; continue; }
      finir("a_verifier", !clique ? "les étapes sont faites, mais je ne vois pas la confirmation attendue." : attendu ? "j'ai cliqué, mais je ne vois pas la confirmation. À vérifier avant de recommencer." : "j'ai cliqué, mais je n'ai pas appris à reconnaître la confirmation. À vérifier.", { accord, contenu: signe });
      lot = false; doute = true;
      if (++rates >= 2) return { resultats, arrete: true, message: "Deux lignes de suite sans confirmation : je m'arrête. Regardez le site, puis montrez-moi de nouveau." };
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") { if (clique) finir("a_verifier", "arrêté juste après un clic. À vérifier.", { accord }); return { resultats, arrete: true, message: "Arrêté à votre demande." }; }
      const quoi = e instanceof Error ? e.message : String(e);
      finir(clique ? "a_verifier" : "echec", `${quoi} ${clique ? "J'avais déjà cliqué : à vérifier." : "Rien n'a été envoyé."}`, clique ? { accord } : {});
      if (++rates >= 2) return { resultats, arrete: true, message: "Deux échecs de suite : je m'arrête plutôt que d'insister. Le site a peut-être changé : montrez-moi de nouveau." };
    }
  }
  return { resultats, arrete: false, message: null };
}
