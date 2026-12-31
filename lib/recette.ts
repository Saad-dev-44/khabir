import { z } from "zod";
import { type Champ, type Colonne, type IdDestination, type IdSource, type Source, DESTINATIONS, SOURCES, destination } from "./catalogue";
import { lireNombre, normaliser } from "./texte";

/**
 * Une recette : « prends ces lignes, garde celles-ci, remplis ce formulaire pour chacune ».
 * L'assistant ne produit que cela. Les étapes, dont la demande de signature, sont ajoutées par le code.
 */
export const OPERATEURS = ["egal", "different", "contient", "au_moins", "au_plus"] as const;
export type Operateur = (typeof OPERATEURS)[number];

export const schemaRecette = z.object({
  titre: z.string(),
  source: z.enum(Object.keys(SOURCES) as [IdSource, ...IdSource[]]),
  filtres: z.array(z.object({ colonne: z.string(), operateur: z.enum(OPERATEURS), valeur: z.string() })),
  destination: z.enum(Object.keys(DESTINATIONS) as [IdDestination, ...IdDestination[]]),
  champs: z.array(z.object({ champ: z.string(), valeur: z.string() })),
});
/** « fichier » : le tableau apporté par l'utilisateur. Il est décrit dans « perso » et n'existe pas pour Claude. */
export type Recette = Omit<z.infer<typeof schemaRecette>, "source"> & { source: IdSource | "fichier"; perso?: Source };

export function sourceDe(r: Pick<Recette, "source" | "perso">): Source {
  if (r.source !== "fichier") return SOURCES[r.source];
  if (!r.perso) throw new Error("Le tableau n'est plus là : ajoutez-le de nouveau.");
  return r.perso;
}
export type Filtre = Recette["filtres"][number];
export type Ligne = Record<string, string>;

const VARIABLE = /\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g;

/** Vérifie une recette par rapport au catalogue. Liste vide : elle peut être exécutée. */
export function verifierRecette(r: Recette): string[] {
  const erreurs: string[] = [];
  const src = sourceDe(r);
  const dst = destination(r.destination);
  const colonnes = new Map(src.colonnes.map((c) => [c.id, c]));
  if (!r.titre.trim() || r.titre.length > 90) erreurs.push("Le titre doit faire entre 1 et 90 caractères.");
  if (r.filtres.length > 8) erreurs.push("Trop de conditions (8 au maximum).");
  for (const f of r.filtres) {
    const col = colonnes.get(f.colonne);
    if (!col) { erreurs.push(`La colonne « ${f.colonne} » n'existe pas dans ${src.nom}.`); continue; }
    const numerique = f.operateur === "au_moins" || f.operateur === "au_plus";
    if (numerique && col.type !== "nombre") erreurs.push(`« ${col.libelle} » n'est pas un nombre.`);
    if (col.type === "nombre" && f.operateur === "contient") erreurs.push(`« ${col.libelle} » est un nombre : « contient » n'a pas de sens.`);
    if (col.type === "nombre" && lireNombre(f.valeur) === null) erreurs.push(`« ${f.valeur} » n'est pas un nombre.`);
    if (!f.valeur.trim()) erreurs.push(`La condition sur « ${col.libelle} » est vide.`);
    if (col.valeurs && (f.operateur === "egal" || f.operateur === "different")
      && !col.valeurs.some((v) => normaliser(v) === normaliser(f.valeur))) {
      erreurs.push(`« ${f.valeur} » n'est pas un statut connu (${col.valeurs.join(", ")}).`);
    }
  }
  for (const c of dst.champs) {
    const n = r.champs.filter((x) => x.champ === c.id).length;
    if (n !== 1) erreurs.push(`Le champ « ${c.libelle} » doit être rempli une fois.`);
  }
  for (const c of r.champs) {
    if (!dst.champs.some((x) => x.id === c.champ)) erreurs.push(`Le champ « ${c.champ} » n'existe pas dans ${dst.nom}.`);
    if (!c.valeur.trim()) erreurs.push(`Le champ « ${c.champ} » est vide.`);
    if (c.valeur.length > 2000) erreurs.push(`Le champ « ${c.champ} » est trop long.`);
    for (const [, nom] of c.valeur.matchAll(VARIABLE)) {
      if (!colonnes.has(nom!)) erreurs.push(`« {{${nom}}} » ne correspond à aucune colonne de ${src.nom}.`);
    }
    if (/\{\{|\}\}/.test(c.valeur.replace(VARIABLE, ""))) erreurs.push(`Le champ « ${c.champ} » contient une variable mal écrite.`);
  }
  return erreurs;
}

/** Remplace les {{colonnes}} en une seule passe. « manquants » : colonnes vides, la ligne ne doit pas partir. */
export function remplir(modele: string, ligne: Ligne): { texte: string; manquants: string[] } {
  const manquants: string[] = [];
  const texte = modele.replace(VARIABLE, (_, nom: string) => {
    const v = (ligne[nom] ?? "").trim();
    if (!v) manquants.push(nom);
    return v;
  });
  return { texte, manquants };
}

const DATE = /^(?:(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})|(\d{4})-(\d{2})-(\d{2}))$/;

/** « 12/01/2027 » ou « 2027-01-12 » -> [2027, 1, 12] ; null si la date n'existe pas. */
export function lireDate(t: string): [number, number, number] | null {
  const m = DATE.exec(t.trim());
  if (!m) return null;
  const [a, mo, j] = m[4] ? [+m[4], +m[5]!, +m[6]!] : [+m[3]!, +m[2]!, +m[1]!];
  const d = new Date(Date.UTC(a, mo - 1, j));
  return d.getUTCMonth() === mo - 1 && d.getUTCDate() === j ? [a, mo, j] : null;
}

/** « 9h30 », « 09:30 », « 14 h » -> [9, 30]. */
export function lireHeure(t: string): [number, number] | null {
  const m = /^(\d{1,2})\s*(?:[:hH]\s*(\d{2})?)$/.exec(t.trim().replace(/^(\d{1,2}:\d{2}):\d{2}$/, "$1"));
  if (!m) return null;
  const [h, mi] = [+m[1]!, +(m[2] ?? 0)];
  return h < 24 && mi < 60 ? [h, mi] : null;
}

/** Un seul destinataire, sans espace ni retour à la ligne. */
export const estEmail = (t: string) => t.length <= 254 && /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\.]{2,}$/.test(t);

/** Dit ce qui ne va pas dans une valeur, ou null. */
export function defaut(c: Pick<Champ, "format">, v: string): string | null {
  if (c.format === "email" && !estEmail(v)) return "adresse e-mail non valable";
  if (c.format === "date" && !lireDate(v)) return "date non valable";
  if (c.format === "heure" && !lireHeure(v)) return "heure non valable";
  return null;
}

export function garder(ligne: Ligne, filtres: readonly Filtre[]): boolean {
  return filtres.every((f) => {
    const v = ligne[f.colonne] ?? "";
    const nv = lireNombre(v);
    const nf = lireNombre(f.valeur);
    switch (f.operateur) {
      case "au_moins": return nv !== null && nf !== null && nv >= nf;
      case "au_plus": return nv !== null && nf !== null && nv <= nf;
      case "egal": return nv !== null && nf !== null ? nv === nf : normaliser(v) === normaliser(f.valeur);
      case "different": return nv !== null && nf !== null ? nv !== nf : normaliser(v) !== normaliser(f.valeur);
      case "contient": return normaliser(v).includes(normaliser(f.valeur));
    }
  });
}

export function decrireFiltre(f: Filtre, colonnes: readonly Colonne[]): string {
  const nom = colonnes.find((c) => c.id === f.colonne)?.libelle ?? f.colonne;
  const mots: Record<Operateur, string> = {
    egal: "est", different: "n'est pas", contient: "contient", au_moins: "vaut au moins", au_plus: "vaut au plus",
  };
  return `${nom} ${mots[f.operateur]} « ${f.valeur} »`;
}

export type IdEtape = "ouvrir" | "lire" | "trier" | "aller" | "remplir" | "signer" | "valider" | "verifier";
export interface Etape { id: IdEtape; titre: string; explication: string; parLigne: boolean }

/** Garde les guillemets français collés à leur contenu en fin de ligne. */
export const insecable = (t: string) => t.replace(/« /g, "«\u00a0").replace(/(\d) (?=\d{3}(\D|$))/g, "$1\u00a0").replace(/ (»|[:;!?€])/g, "\u00a0$1");

/** Les étapes affichées à l'utilisateur. La signature en fait toujours partie. */
export function etapes(r: Recette): Etape[] {
  const s = sourceDe(r);
  const d = destination(r.destination);
  const conditions = r.filtres.map((f) => decrireFiltre(f, s.colonnes));
  return [
    { id: "ouvrir", titre: `Ouvrir « ${s.site} »`, parLigne: false, explication: `J'ouvre ${s.adresse}, comme vous le feriez dans votre navigateur.` },
    { id: "lire", titre: "Lire le tableau", parLigne: false, explication: `Je lis ${s.nom}, ligne par ligne : ${s.colonnes.map((c) => c.libelle).join(", ")}.` },
    { id: "trier", titre: conditions.length ? "Garder les bonnes lignes" : "Garder toutes les lignes", parLigne: false,
      explication: conditions.length ? `Je garde une ligne seulement si : ${conditions.join(" ; ")}.` : "Aucune condition : toutes les lignes sont gardées." },
    { id: "aller", titre: `Ouvrir « ${d.site} »`, parLigne: true, explication: `J'ouvre ${d.adresse} et je regarde si la ligne y est déjà, pour ne rien faire en double.` },
    { id: "remplir", titre: "Remplir le formulaire", parLigne: true, explication: `Je remplis : ${d.champs.map((c) => c.libelle).join(", ")}. S'il manque une information, je n'invente rien : la ligne est mise de côté.` },
    { id: "signer", titre: "Attendre votre accord", parLigne: true, explication: `Je relis ce qui est écrit dans la page et je vous le montre. Sans votre accord, je ne peux pas ${d.action}.` },
    { id: "valider", titre: d.bouton.libelle, parLigne: true, explication: "Je clique une seule fois. En cas de doute, je ne recommence jamais tout seul." },
    { id: "verifier", titre: "Vérifier le résultat", parLigne: true, explication: `Je cherche la ligne dans ${d.nom}. C'est seulement si je la trouve que je la compte comme faite.` },
  ];
}
