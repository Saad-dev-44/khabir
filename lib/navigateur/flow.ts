import { type Gardee, lireGardee } from "../gestes/gardee";
import { type Geste, LONGUEUR, type TableauLu } from "../gestes/page";
import { ENGAGE, type Etape, type Morceau, type Rangee, deviner, estGrave, ranger, sansHasard, utiles } from "../gestes/tache";
import { associer } from "../gestes/terrain";
import { normaliser, plusRessemblant } from "../texte";

/** Ce qu'on a fait une fois dans un vrai site. Chaque valeur demandée est une colonne : la main en remplit une ligne, Excel plusieurs. */
export interface Flow extends Gardee { /** Les dernières valeurs demandées : proposées au prochain lancement, et reprises par l'heure quotidienne. */ valeurs: Rangee }

const TYPES: readonly Geste["type"][] = ["ecrire", "choisir", "cocher", "cliquer", "entree", "secret", "aller"];
export const estWeb = (u: unknown): u is string => typeof u === "string" && /^https?:\/\//i.test(u) && URL.canParse(u);

/** Chercher, se connecter, avancer : ces boutons valident un formulaire sans rien engager. */
const LECTURE = /\b(recherch\w*|cherch\w*|search\w*|find|filtr\w*|filter\w*|connexion|connecter|connect|login|log in|sign in|suivant|next|continuer|continue)\b/g;
const ENREGISTRE = /\b(enregistr\w*|sauv\w*|save|cre(er|ate)|ajout\w*|add|post(er)?|update|mettre a jour|reserv\w*|book)\b/;
/** Faut-il un accord avant ce bouton ? Dans le doute, oui pour ce qui valide un formulaire. */
export function engage(libelle: string, valide: boolean): boolean {
  if (estGrave(libelle) || /إرسال|ارسال|تأكيد|حفظ|نشر|إنشاء/.test(libelle)) return true;
  const n = normaliser(libelle), reste = n.replace(LECTURE, " ");
  return ENGAGE.test(reste) || ENREGISTRE.test(reste) || (valide && reste === n);
}

export function composer(o: { nom: string; depart: string; gestes: readonly Geste[]; /** Rang du geste, puis nom de la valeur à demander. */ demandees: Record<number, string>; preuve: string; seul: boolean }): Flow {
  const nom = o.nom.trim().slice(0, 80);
  if (!nom) throw new Error("Donnez un nom à ce flow.");
  if (!o.gestes.length) throw new Error("Il n'y a encore aucune étape à enregistrer.");
  if (!estWeb(o.depart)) throw new Error("Je n'ai pas l'adresse de départ.");
  const valeurs: Rangee = {};
  const demandee = (g: Geste, i: number) => (g.type === "ecrire" || g.type === "choisir" ? o.demandees[i]?.trim().slice(0, 60) : undefined);
  for (const [i, g] of o.gestes.entries()) {
    const c = demandee(g, i);
    if (!c) continue;
    if (c in valeurs) throw new Error(`Deux valeurs s'appellent « ${c} ». Donnez-leur des noms différents.`);
    valeurs[c] = g.valeur;
  }
  const mobile = (t: string) => { const m = deviner(t, valeurs); return m.some((x) => typeof x !== "string") ? m : null; };
  const etapes = o.gestes.map((g, i): Etape => {
    const c = demandee(g, i), r = g.repere, clique = g.type === "cliquer" || g.type === "entree";
    const valeur: Morceau[] = c ? [{ colonne: c, forme: g.iso ? "iso" : g.nombre ? "point" : "tel" }] : g.type !== "secret" && g.valeur ? [g.valeur] : [];
    const ligne = r.ligne ? mobile(r.ligne)?.filter((x) => typeof x !== "string").slice(0, 1) : null;
    const libelle = g.type === "cliquer" ? mobile(r.libelle) : null;
    return {
      // Un nom qui change avec la valeur : l'identifiant et la place de l'exemple mèneraient au mauvais élément.
      geste: { ...g, valeur: g.type === "secret" ? "" : g.valeur, repere: libelle ? { ...r, id: "", nom: "", chemin: "", rang: 0 } : r },
      valeur, ligne: ligne ?? ((r.parmi ?? 1) > 1 && r.ligne && r.ligne !== r.libelle ? [r.ligne] : []),
      ...(libelle && { libelle }), accord: clique && engage(r.libelle, !!g.valide),
    };
  });
  return { id: crypto.randomUUID(), faites: [], seul: o.seul, heure: null, dernier: null, valeurs,
    tache: { version: 1, titre: nom, depart: o.depart, etapes, preuve: o.preuve.trim() ? sansHasard(deviner(o.preuve.trim(), valeurs)) : [], source: null, colonnes: Object.keys(valeurs) } };
}
export const rangerGestes = ranger;
/** Chercher ou lire ne laisse pas de confirmation : aller au bout suffit. */
export const laisseTrace = (gestes: readonly Geste[]) => gestes.some((g) => (g.type === "cliquer" || g.type === "entree") && engage(g.repere.libelle, !!g.valide));

const CONFIRME = /\b(enregistre\w*|cree\w*|envoye\w*|ajoute\w*|succes|reussi\w*|merci|confirm\w*|valide\w*|supprime\w*|saved|created|sent|added|success\w*|thank\w*|done|updated|deleted)\b/;
const confirme = (l: string) => CONFIRME.test(normaliser(l)) || /تم|شكرا|بنجاح/.test(l);
/** Ce qui est apparu à l'écran après le dernier geste : la personne y choisit ce qui prouve que c'est fait. */
export function preuvesPossibles(avant: readonly string[], apres: readonly string[]): string[] {
  const deja = new Set(avant);
  return [...new Set(apres)].filter((l) => !deja.has(l) && l.length < LONGUEUR && normaliser(l.replace(/\S*\d\S*/g, "")).length > 3)
    .sort((a, b) => Number(confirme(b)) - Number(confirme(a))).slice(0, 8);
}

export function lireFlow(v: unknown): Flow | null {
  const g = lireGardee(v);
  if (!g || !estWeb(g.tache.depart)) return null;
  for (const e of g.tache.etapes) {
    if (!TYPES.includes(e.geste.type) || (e.libelle !== undefined && !Array.isArray(e.libelle))) return null;
    if (e.geste.type === "aller" && !(e.valeur.length === 1 && estWeb(e.valeur[0]))) return null;
  }
  const brut = (v as { valeurs?: unknown }).valeurs;
  const valeurs = Object.fromEntries(Object.entries(brut && typeof brut === "object" ? brut : {}).filter((x): x is [string, string] => typeof x[1] === "string"));
  return { ...g, valeurs };
}

/** Les lignes d'un fichier, dans les noms du flow. */
export function lignesPour(f: Flow, t: TableauLu): Rangee[] {
  const absentes = utiles(f.tache).filter((c) => !t.colonnes.some((x) => normaliser(x) === normaliser(c)) && plusRessemblant(c, t.colonnes) < 0);
  if (absentes.length) throw new Error(`Il manque dans ce tableau : ${absentes.join(", ")}.`);
  const r = associer(f.tache, t);
  if (!r) throw new Error("Deux valeurs du flow tombent sur la même colonne. Renommez les titres du tableau.");
  if (!r.length) throw new Error("Ce tableau n'a aucune ligne.");
  return r;
}
