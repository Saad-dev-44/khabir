import { type Colonne, type IdDestination, type Source, destination } from "./catalogue";
import { type Ligne, type Recette, defaut, remplir } from "./recette";
import { lireNombre, normaliser } from "./texte";

/** Lit un tableau copié depuis Excel ou un fichier CSV. Tout se passe dans le navigateur. */

export const LIGNES_MAX = 200;
const COLONNES_MAX = 30;
const CELLULE_MAX = 500;

/** Découpe un CSV : guillemets, retours à la ligne dans une cellule, séparateur deviné sur la première ligne. */
export function decouper(texte: string): string[][] {
  const t = texte.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  let hors = "";
  let cite = false;
  for (const c of t) { if (c === '"') cite = !cite; else if (c === "\n" && !cite) break; else if (!cite) hors += c; }
  const sep = ["\t", ";", ","].map((s) => ({ s, n: hors.split(s).length })).sort((a, b) => b.n - a.n)[0]!.s;
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let cellule = "";
  let dedans = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (dedans) {
      if (c !== '"') cellule += c;
      else if (t[i + 1] === '"') { cellule += '"'; i++; } else dedans = false;
    } else if (c === '"' && cellule === "") dedans = true;
    else if (c === sep) { ligne.push(cellule); cellule = ""; }
    else if (c === "\n") { ligne.push(cellule); lignes.push(ligne); ligne = []; cellule = ""; } else cellule += c;
  }
  if (dedans) throw new Error("Un guillemet n'est pas refermé dans ce tableau.");
  if (cellule || ligne.length) { ligne.push(cellule); lignes.push(ligne); }
  return lignes.map((l) => l.map((x) => x.replace(/\s+/g, " ").trim())).filter((l) => l.some(Boolean));
}

/** Les CSV d'Excel en France sont souvent en Windows-1252 : on essaie UTF-8 d'abord. */
export function decoder(octets: ArrayBuffer): string {
  const debut = new Uint8Array(octets.slice(0, 4));
  if (debut[0] === 0xd0 && debut[1] === 0xcf) throw new Error("C'est un ancien fichier Excel (.xls), ou un fichier protégé. Enregistrez-le en .xlsx, puis réessayez.");
  if (debut[0] === 0xff && debut[1] === 0xfe) return new TextDecoder("utf-16le").decode(octets);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(octets); } catch { return new TextDecoder("windows-1252").decode(octets); }
}

export interface Tableau { source: Source; lignes: Ligne[]; coupees: number }

export function lireFichier(texte: string): Tableau {
  const brut = decouper(texte);
  const [titres, ...corps] = brut;
  if (!titres || titres.length < 2) throw new Error("Je ne vois pas de colonnes. Copiez le tableau entier, avec la ligne des titres.");
  if (!corps.length) throw new Error("Il faut la ligne des titres et au moins une ligne en dessous.");
  if (titres.length > COLONNES_MAX) throw new Error(`Ce tableau a ${titres.length} colonnes. Gardez les ${COLONNES_MAX} plus utiles.`);
  const longue = corps.findIndex((l) => l.length > titres.length && l.slice(titres.length).some(Boolean));
  if (longue >= 0) throw new Error(`La ligne ${longue + 2} a plus de cellules que de titres. Vérifiez le tableau.`);
  if (corps.some((l) => l.some((c) => c.length > CELLULE_MAX))) throw new Error(`Une cellule dépasse ${CELLULE_MAX} caractères.`);

  const pris = new Set<string>();
  const vus = new Map<string, number>();
  const colonnes: Colonne[] = titres.map((t, i) => {
    let libelle = t || `Colonne ${i + 1}`;
    const deja = vus.get(libelle) ?? 0;
    vus.set(libelle, deja + 1);
    if (deja) libelle = `${libelle} (${deja + 1})`;
    const base = normaliser(libelle).replace(/[^a-z0-9]+/g, "_").replace(/^[^a-z]+|_+$/g, "") || `colonne_${i + 1}`;
    let id = base;
    for (let k = 2; pris.has(id); k++) id = `${base}_${k}`;
    pris.add(id);
    const v = corps.map((l) => l[i] ?? "").filter(Boolean);
    const nombre = v.length > 0 && v.every((x) => lireNombre(x) !== null) && !v.some((x) => /^0\d/.test(x)); // 06…, 01000 : téléphone, code postal
    const distinctes = [...new Set(v)];
    const categorie = !nombre && distinctes.length > 1 && distinctes.length <= 6 && distinctes.length * 1.5 < v.length + 1 && distinctes.every((x) => x.length >= 3 && x.length <= 30);
    return { id, libelle, type: nombre ? "nombre" : "texte", ...(categorie ? { valeurs: distinctes } : {}) };
  });
  const lignes = corps.slice(0, LIGNES_MAX).map((l) => Object.fromEntries(colonnes.map((c, i) => [c.id, l[i] ?? ""])));
  const nomLigne = devinerColonne(colonnes, lignes, "nom") ?? colonnes[0]!.id;
  return {
    lignes, coupees: Math.max(corps.length - LIGNES_MAX, 0),
    source: { id: "fichier", app: "fichier", nom: "votre tableau", site: "Votre tableau", adresse: "votre-tableau", tableau: "#tableau-fichier", colonnes, nomLigne },
  };
}

const INDICES = {
  nom: /\b(nom|client|contact|candidat|societe|entreprise|raison sociale|fournisseur|personne|prenom)\b/,
  email: /\b(e ?mail|mail|courriel)\b/,
  date: /\b(date|jour|echeance)\b/, heure: /\b(heure|horaire|creneau)\b/,
  montant: /\b(montant|total|prix|solde|ttc|ht)\b/, numero: /\b(numero|n|no|num|ref|reference|facture|devis|id)\b/,
} as const;

/** Devine le rôle d'une colonne, par son contenu pour l'e-mail, sinon par son titre. */
export function devinerColonne(colonnes: readonly Colonne[], lignes: readonly Ligne[], role: keyof typeof INDICES): string | undefined {
  if (role === "email") {
    const parContenu = colonnes.find((c) => lignes.some((l) => (l[c.id] ?? "").includes("@")));
    if (parContenu) return parContenu.id;
  }
  return colonnes.find((c) => INDICES[role].test(normaliser(c.libelle)))?.id;
}

const v = (id: string | undefined) => (id ? `{{${id}}}` : "");

/** Un premier jet de formulaire, d'après les titres des colonnes. L'utilisateur corrige avant de lancer. */
export function proposerChamps(t: Tableau, id: IdDestination): Record<string, string> {
  const col = (role: keyof typeof INDICES) => devinerColonne(t.source.colonnes, t.lignes, role);
  const nom = v(col("nom") ?? t.source.nomLigne);
  if (id === "messagerie") {
    const details = t.source.colonnes.filter((c) => ![col("email"), col("nom")].includes(c.id) && !c.valeurs && t.lignes.every((l) => l[c.id])).slice(0, 3);
    return {
      destinataire: v(col("email")), objet: `Votre dossier : ${nom}`,
      texte: `Bonjour,\n\nJe reviens vers vous au sujet de votre dossier.\n${details.map((c) => `${c.libelle} : ${v(c.id)}\n`).join("")}\nPouvez-vous me dire où vous en êtes ?\n\nCordialement,`,
    };
  }
  if (id === "agenda") return { personne: nom, date: v(col("date")), heure: v(col("heure")), objet: "Rendez-vous" };
  return { numero: v(col("numero")), tiers: nom, montant: v(col("montant")), echeance: v(col("date")) };
}

export function recetteFichier(t: Tableau, id: IdDestination, champs: Record<string, string>): Recette {
  const dst = destination(id);
  return { titre: `Votre tableau vers ${dst.nom}`, source: "fichier", perso: t.source, destination: id, filtres: [],
    champs: dst.champs.map((c) => ({ champ: c.id, valeur: (champs[c.id] ?? "").trim() })) };
}

/** Ce qui cloche dans le tableau, dit avant de lancer plutôt qu'à la vingtième ligne. */
export function controler(t: Tableau, r: Recette): string[] {
  const dst = destination(r.destination);
  const nom = (l: Ligne, i: number) => l[t.source.nomLigne] || `ligne ${i + 1}`;
  const liste = (x: string[]) => `${x.slice(0, 3).join(", ")}${x.length > 3 ? ` et ${x.length - 3} de plus` : ""}`;
  const manque: string[] = [];
  const faux: string[] = [];
  const doubles: string[] = [];
  const vues = new Set<string>();
  t.lignes.forEach((l, i) => {
    const v = r.champs.map((c) => ({ champ: dst.champs.find((x) => x.id === c.champ)!, ...remplir(c.valeur, l) }));
    if (v.some((x) => x.manquants.length)) { manque.push(nom(l, i)); return; }
    if (v.some((x) => defaut(x.champ, x.texte.trim()))) { faux.push(nom(l, i)); return; }
    const cle = JSON.stringify(v.filter((x) => dst.cle.includes(x.champ.id)).map((x) => x.texte.toLowerCase()));
    if (vues.has(cle)) doubles.push(nom(l, i));
    vues.add(cle);
  });
  const un = (n: number, s: string, p: string) => `${n} ${n > 1 ? p : s}`;
  return [
    ...(manque.length ? [`${un(manque.length, "ligne a", "lignes ont")} une information manquante : ${liste(manque)}.`] : []),
    ...(faux.length ? [`${un(faux.length, "ligne a", "lignes ont")} une adresse, une date ou une heure non valable : ${liste(faux)}.`] : []),
    ...(doubles.length ? [`${un(doubles.length, "ligne semble", "lignes semblent")} en double : ${liste(doubles)}. La seconde ne sera pas refaite.`] : []),
  ];
}

/** Tableau inventé, pour essayer sans avoir de fichier sous la main. */
export const EXEMPLE_TABLEAU = [
  "Client\tE-mail\tPrestation\tMontant\tÉtat",
  "Garage du Vallon\taccueil@vallon.example\tEntretien annuel\t320,00 €\tÀ relancer",
  "Fleurs d'Amarante\tbonjour@amarante.example\tSite vitrine\t1 450,00 €\tÀ relancer",
  "Cabinet Ormeau\tcontact@ormeau.example\tFormation\t780,00 €\tRéglé",
  "Librairie Pivoine\tlibrairie.pivoine\tSite vitrine\t990,00 €\tÀ relancer",
].join("\n");
