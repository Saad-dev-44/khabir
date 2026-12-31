/**
 * Une facture Factur-X est un PDF qui contient aussi un fichier XML. On cherche ce XML dans les flux du PDF.
 * Un PDF ordinaire, ou une photo, n'en a pas : on le dit au lieu de deviner.
 */
const LIMITE = 5_000_000;
const latin = new TextDecoder("latin1");

async function deplier(o: Uint8Array<ArrayBuffer>): Promise<Uint8Array | null> {
  try {
    const lecteur = new Blob([o]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
    const morceaux: Uint8Array[] = [];
    let n = 0;
    for (;;) {
      // Des octets en trop après le flux font échouer la fin de la lecture : ce qui est déjà lu reste bon.
      const r = await lecteur.read().catch(() => ({ done: true, value: undefined }) as const);
      if (r.done) break;
      n += r.value.length;
      if (n > LIMITE) { void lecteur.cancel(); return null; }
      morceaux.push(r.value);
    }
    const tout = new Uint8Array(n);
    let i = 0;
    for (const m of morceaux) { tout.set(m, i); i += m.length; }
    return tout;
  } catch { return null; }
}

export async function xmlDuPdf(octets: Uint8Array<ArrayBuffer>): Promise<string | null> {
  const t = latin.decode(octets);
  if (!t.startsWith("%PDF")) return null;
  let i = 0;
  for (let vus = 0; vus < 3000; vus++) {
    const s = t.indexOf("stream", i);
    if (s < 0) return null;
    if (t.slice(s - 3, s) === "end") { i = s + 6; continue; }
    const debut = s + 6 + (t[s + 6] === "\r" ? 2 : 1);
    const fin = t.indexOf("endstream", debut);
    if (fin < 0) return null;
    i = fin + 9;
    const tete = t.slice(Math.max(0, t.lastIndexOf("obj", s)), s);
    if (/\/Subtype\s*\/Image|\/FontFile|\/Length1\b/.test(tete)) continue;
    const brut = octets.slice(debut, fin);
    const clair = /\/FlateDecode/.test(tete) ? await deplier(brut) : /\/Filter/.test(tete) ? null : brut;
    if (clair && /CrossIndustryInvoice[\s>]/.test(latin.decode(clair.slice(0, 4000)))) return new TextDecoder().decode(clair);
  }
  return null;
}
