import { json } from "../requete";

const ICI = new Set(["localhost", "127.0.0.1", "[::1]"]), BOUCLE = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
export const actif = () => !process.env.VERCEL && process.env.PARAPHE_NAVIGATEUR !== "non";
const nomDe = (h: string) => h.replace(/:\d+$/, "").toLowerCase();

/**
 * Ce service tient un navigateur avec les comptes de la personne : il ne répond qu'à cet ordinateur et à cette page.
 * L'hôte arrête un site qui se ferait passer pour localhost, l'origine arrête les autres sites ouverts à côté.
 */
export function refuser(req: Request): Response | null {
  const non = json({ erreur: "Le navigateur ne marche que sur l'ordinateur où Paraphe est installé." }, 403);
  if (!actif()) return non;
  const h = req.headers.get("host"), devant = req.headers.get("x-forwarded-host"), de = req.headers.get("x-forwarded-for");
  if (!h || !ICI.has(nomDe(h)) || (devant && devant !== h)) return non;
  if (de && !de.split(",").every((x) => BOUCLE.has(x.trim()))) return non;
  return req.headers.get("sec-fetch-site") === "same-origin" ? null : non;
}
