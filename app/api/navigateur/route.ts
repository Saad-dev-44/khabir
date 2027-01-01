import { z } from "zod";
import { refuser } from "@/lib/navigateur/garde";
import { service } from "@/lib/navigateur/service";
import { json, lireCorps } from "@/lib/requete";

export const runtime = "nodejs";

const x = z.number().min(0).max(1280), y = z.number().min(0).max(800), n = z.number().int().min(1).max(3), id = z.string().max(80), rang = z.number().int().min(0), texte = z.string().max(100_000);
const entree = z.discriminatedUnion("t", [
  z.strictObject({ t: z.literal("bouge"), x, y }),
  z.strictObject({ t: z.literal("bas"), x, y, n, droit: z.boolean().optional() }), z.strictObject({ t: z.literal("haut"), x, y, n, droit: z.boolean().optional() }),
  z.strictObject({ t: z.literal("roue"), x, y, dx: z.number().min(-5000).max(5000), dy: z.number().min(-5000).max(5000) }),
  z.strictObject({ t: z.literal("touche"), k: z.string().regex(/^(.|((ControlOrMeta|Shift|Alt)\+){0,3}(Enter|Tab|Backspace|Delete|Escape|Home|End|PageUp|PageDown|Arrow(Up|Down|Left|Right)|[a-z]))$/u) }),
  z.strictObject({ t: z.literal("texte"), v: texte }),
]);
const valeurs = z.record(z.string().max(60), texte);
const commande = z.discriminatedUnion("c", [
  z.strictObject({ c: z.literal("ouvrir"), url: z.string().max(4000) }),
  z.strictObject({ c: z.literal("naviguer"), sens: z.enum(["arriere", "recharger"]) }),
  z.strictObject({ c: z.literal("entrer"), liste: z.array(entree).max(500) }),
  z.strictObject({ c: z.literal("choisir"), rang: rang.nullable() }),
  z.strictObject({ c: z.literal("trancher"), oui: z.boolean(), texte: texte.optional() }),
  z.strictObject({ c: z.literal("effacer"), rang, revision: z.number() }),
  z.strictObject({ c: z.literal("enregistrer"), nom: z.string().max(200), demandees: z.record(z.string().regex(/^\d+$/), z.string().max(60)), preuve: z.string().max(500), seul: z.boolean(), revision: z.number() }),
  z.strictObject({ c: z.literal("lancer"), id, valeurs: valeurs.optional(), tout: z.boolean().optional(), tableau: z.strictObject({ titre: z.string(), colonnes: z.array(z.string()).max(200), lignes: z.array(z.array(z.string())).max(1000) }).optional() }),
  z.strictObject({ c: z.literal("repondre"), reponse: z.enum(["signer", "tout_signer", "passer", "arreter"]) }),
  z.strictObject({ c: z.literal("regler"), id, heure: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(), seul: z.boolean().optional() }),
  z.strictObject({ c: z.literal("oublier"), id }),
  z.strictObject({ c: z.enum(["recommencer", "preuves", "tape", "arreter", "ranger", "fermer", "fermerFenetre", "lireNote"]) }),
]);

export async function POST(req: Request) {
  const non = refuser(req);
  if (non) return non;
  const lu = await lireCorps(req, 2_000_000);
  if ("refus" in lu) return lu.refus;
  const d = commande.safeParse(lu.corps);
  if (!d.success) return json({ erreur: "Demande invalide." }, 400);
  const o = d.data, s = service();
  try {
    switch (o.c) {
      case "ouvrir": await s.ouvrir(o.url); break;
      case "naviguer": await s.naviguer(o.sens); break;
      case "entrer": await s.entrer(o.liste); break;
      case "choisir": await s.choisir(o.rang); break;
      case "trancher": await s.trancher(o.oui, o.texte); break;
      case "effacer": s.effacer(o.rang, o.revision); break;
      case "enregistrer": return json({ id: await s.enregistrer(o) });
      case "lancer": await s.lancer(o.id, o); break;
      case "repondre": s.repond(o.reponse); break;
      case "regler": await s.regler(o.id, { ...(o.heure !== undefined && { heure: o.heure }), ...(o.seul !== undefined && { seul: o.seul }) }); break;
      case "oublier": await s.oublier(o.id); break;
      case "preuves": return json({ preuves: await s.preuves() });
      case "recommencer": s.recommencer(); break;
      case "tape": s.estTape(); break;
      case "arreter": s.arreter(); break;
      case "ranger": s.ranger(); break;
      case "fermer": await s.fermer(); break;
      case "fermerFenetre": await s.fermerFenetre(); break;
      case "lireNote": s.lireNote();
    }
    return json({ ok: true });
  } catch (e) { return json({ erreur: e instanceof Error ? e.message : "Quelque chose n'a pas marché." }, 409); }
}
