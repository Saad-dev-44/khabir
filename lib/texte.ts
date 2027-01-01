/** Minuscules, sans accents ni ponctuation, espaces simples. Toutes les écritures : deux noms arabes restent différents. */
export function normaliser(t: string): string {
  return t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/œ/g, "oe").replace(/[^\p{L}\p{N}@.]+/gu, " ").trim();
}

/** « 1 248,50 € » -> 1248.5 ; null si ce n'est pas un nombre. */
export function lireNombre(t: string): number | null {
  let brut = t.replace(/[\s\u00a0\u202f€]/g, "").replace(/(ans?|jours?|j)$/i, "");
  if (brut.includes(",")) brut = brut.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(brut)) brut = brut.replace(/\./g, "");
  return /^-?\d+(\.\d+)?$/.test(brut) ? Number(brut) : null;
}

/** Ressemblance entre deux libellés, de 0 à 1 (paires de lettres communes, coefficient de Dice). */
export function ressemblance(a: string, b: string): number {
  const paires = (t: string) => {
    const s = normaliser(t).replace(/ /g, "");
    return Array.from({ length: Math.max(s.length - 1, 0) }, (_, i) => s.slice(i, i + 2));
  };
  const pa = paires(a);
  const pb = paires(b);
  if (!pa.length || !pb.length) return 0;
  const reste = [...pb];
  let communes = 0;
  for (const p of pa) {
    const i = reste.indexOf(p);
    if (i >= 0) { communes++; reste.splice(i, 1); }
  }
  return (2 * communes) / (pa.length + pb.length);
}

/** Mots qui changent le sens : « Envoyer » et « Ne pas envoyer » se ressemblent, mais ne font pas la même chose. */
const CONTRAIRES = ["ne", "pas", "non", "sans", "annuler", "supprimer", "effacer", "refuser", "brouillon"];

/** Ressemblance de deux libellés : 0 si le sens s'oppose, au moins 0,8 si tous les mots attendus sont présents. */
export function note(attendu: string, trouve: string): number {
  const a = new Set(normaliser(attendu).split(" "));
  const t = new Set(normaliser(trouve).split(" "));
  if (CONTRAIRES.some((m) => a.has(m) !== t.has(m))) return 0;
  const base = ressemblance(attendu, trouve);
  return [...a].every((m) => m && t.has(m)) ? Math.max(base, 0.8) : base;
}

const SEUIL = 0.55;
const ECART = 0.12;

/**
 * Retrouve l'élément dont le libellé ressemble le plus à celui attendu. Renvoie -1 si rien ne ressemble assez
 * ou si deux éléments se valent : mieux vaut s'arrêter que cliquer au hasard.
 */
export function plusRessemblant(attendu: string, libelles: string[]): number {
  const notes = libelles.map((l, i) => ({ i, note: note(attendu, l) })).sort((a, b) => b.note - a.note);
  const [premier, second] = notes;
  if (!premier || premier.note < SEUIL) return -1;
  if (second && premier.note - second.note < ECART) return -1;
  return premier.i;
}
