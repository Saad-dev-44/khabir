import type { Bilan, EtatLigne } from "./moteur";
import { type Recette, decrireFiltre, sourceDe } from "./recette";
import { destination } from "./catalogue";

/** Le procès-verbal d'un passage : ce qui a été demandé, signé et fait. Le fichier reste chez l'utilisateur. */
export interface Constat {
  version: 1; titre: string; conditions: string[]; debut: string; fin: string; paraphe: string[];
  lignes: { nom: string; etat: EtatLigne; detail: string; accord: { heure: string; lot: boolean } | null; contenu: { libelle: string; valeur: string }[] }[];
}
export interface Sceau { empreinte: string; heure: string; cachet: string }
export interface ProcesVerbal { constat: Constat; sceau: Sceau | null }

export function dresser(r: Recette, b: Pick<Bilan, "resultats">, paraphe: readonly string[], debut: Date, fin: Date): Constat {
  const champs = destination(r.destination).champs;
  return {
    version: 1, titre: r.titre, conditions: r.filtres.map((f) => decrireFiltre(f, sourceDe(r).colonnes)),
    debut: debut.toISOString(), fin: fin.toISOString(), paraphe: [...paraphe],
    lignes: b.resultats.map((x) => ({
      nom: x.nom, etat: x.etat, detail: x.detail, accord: x.accord ?? null,
      contenu: x.contenu ? champs.map((c) => ({ libelle: c.libelle, valeur: x.contenu![c.id] ?? "" })) : [],
    })),
  };
}

/** Texte unique pour un même contenu : les clés sont triées, donc l'ordre du fichier ne compte pas. */
export function canonique(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonique).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${canonique(x)}`).join(",")}}`;
  return JSON.stringify(v) ?? "null";
}
export async function empreinte(c: Constat): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonique(c)));
  return [...new Uint8Array(h)].map((o) => o.toString(16).padStart(2, "0")).join("");
}

const appeler = async (corps: object): Promise<unknown> => {
  const res = await fetch("/api/sceau", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps), signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
};
/** Seule l'empreinte part au serveur, jamais le contenu. null : le serveur ne scelle pas ou ne répond pas. */
export async function sceller(c: Constat): Promise<Sceau | null> {
  try {
    const e = await empreinte(c);
    const s = (await appeler({ empreinte: e })) as Sceau;
    return s.empreinte === e && s.heure && s.cachet ? { empreinte: e, heure: s.heure, cachet: s.cachet } : null;
  } catch { return null; }
}

export type Verification = "intact" | "modifie" | "sans_sceau" | "impossible";
export async function verifier(pv: ProcesVerbal): Promise<Verification> {
  if (!pv.sceau) return "sans_sceau";
  if ((await empreinte(pv.constat)) !== pv.sceau.empreinte) return "modifie";
  try { return ((await appeler(pv.sceau)) as { valide: boolean }).valide ? "intact" : "modifie"; } catch { return "impossible"; }
}
