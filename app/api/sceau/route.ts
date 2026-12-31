import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { creerQuota } from "@/lib/quota";
import { adresse, json, lireCorps } from "@/lib/requete";

export const runtime = "nodejs";

/**
 * Scelle une empreinte (jamais un contenu) avec l'heure du serveur, ou vérifie un sceau. Rien n'est stocké :
 * le cachet se recalcule avec PARAPHE_SECRET. Changer ce secret rend les anciens sceaux invérifiables.
 */
const empreinte = z.string().regex(/^[0-9a-f]{64}$/);
const schema = z.union([
  z.strictObject({ empreinte, heure: z.iso.datetime(), cachet: z.string().regex(/^[0-9a-f]{64}$/) }),
  z.strictObject({ empreinte }),
]);
const prendre = creerQuota(30);

export async function POST(req: Request) {
  const lu = await lireCorps(req, 1000);
  if ("refus" in lu) return lu.refus;
  const d = schema.safeParse(lu.corps);
  if (!d.success) return json({ erreur: "Demande invalide." }, 400);
  const secret = process.env.PARAPHE_SECRET;
  if (!secret || secret.length < 32) return json({ erreur: "Le sceau n'est pas activé sur ce serveur." }, 503);
  if (!prendre(adresse(req), 20_000)) return json({ erreur: "Trop de demandes." }, 429);

  const cachet = (e: string, heure: string) => createHmac("sha256", secret).update(`paraphe-sceau-v1\n${e}\n${heure}`).digest();
  if ("cachet" in d.data) return json({ valide: timingSafeEqual(cachet(d.data.empreinte, d.data.heure), Buffer.from(d.data.cachet, "hex")) });
  const heure = new Date().toISOString();
  return json({ empreinte: d.data.empreinte, heure, cachet: cachet(d.data.empreinte, heure).toString("hex") });
}
