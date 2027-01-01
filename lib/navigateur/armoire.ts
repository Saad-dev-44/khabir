import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { type Flow, lireFlow } from "./flow";

export interface ArmoireFlows { lire(): Promise<Flow[]>; ranger(f: Flow): Promise<void>; enlever(id: string): Promise<void> }

/** Les flows, dans un fichier de cet ordinateur, lisible par cet utilisateur seulement. */
export function creerArmoire(dossier: string): ArmoireFlows {
  const fichier = join(dossier, "flows.json");
  let file: Promise<unknown> = Promise.resolve();
  /** Une écriture à la fois : deux lancements qui finissent ensemble ne s'effacent pas. */
  const tour = <T>(f: () => Promise<T>): Promise<T> => { const p = file.then(f, f); file = p.catch(() => {}); return p; };
  /** Un fichier qu'on ne comprend pas est copié à côté avant d'être remplacé. */
  const ecarter = () => copyFile(fichier, join(dossier, `flows.abime-${Date.now()}.json`));
  const charger = async (pourEcrire: boolean): Promise<Flow[]> => {
    let brut: string;
    try { brut = await readFile(fichier, "utf8"); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return []; throw e; }
    let v: unknown;
    try { v = JSON.parse(brut); } catch { v = null; }
    const bons = Array.isArray(v) ? v.flatMap((x) => lireFlow(x) ?? []) : [];
    if (pourEcrire && (!Array.isArray(v) || bons.length !== v.length)) await ecarter();
    return bons;
  };
  const ecrire = async (l: Flow[]) => {
    await mkdir(dossier, { recursive: true, mode: 0o700 });
    await writeFile(`${fichier}.neuf`, JSON.stringify(l, null, 1), { mode: 0o600 });
    await rename(`${fichier}.neuf`, fichier);
  };
  return {
    lire: () => tour(() => charger(false)),
    ranger: (f) => tour(async () => { const l = await charger(true), i = l.findIndex((x) => x.id === f.id); if (i < 0) l.unshift(f); else l[i] = f; await ecrire(l); }),
    enlever: (id) => tour(async () => ecrire((await charger(true)).filter((x) => x.id !== id))),
  };
}
