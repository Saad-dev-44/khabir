/**
 * Lit la première feuille d'un .xlsx dans le navigateur, sans bibliothèque : c'est une archive ZIP de fichiers XML.
 * Renvoie le tableau en CSV, pour passer par le même chemin que le copier-coller.
 */
const DEPLIE_MAX = 30_000_000; // une archive piégée peut se déplier à l'infini

async function ouvrirZip(octets: ArrayBuffer): Promise<(nom: string) => Promise<string | null>> {
  const v = new DataView(octets);
  let fin = octets.byteLength - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error("Ce fichier Excel est illisible ou incomplet.");
  const fichiers = new Map<string, { methode: number; taille: number; debut: number }>();
  let p = v.getUint32(fin + 16, true);
  for (let i = v.getUint16(fin + 10, true); i > 0; i--) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("Ce fichier Excel est illisible.");
    const n = v.getUint16(p + 28, true);
    fichiers.set(new TextDecoder().decode(new Uint8Array(octets, p + 46, n)), {
      methode: v.getUint16(p + 10, true), taille: v.getUint32(p + 20, true), debut: v.getUint32(p + 42, true),
    });
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  let deplie = 0;
  return async (nom) => {
    const f = fichiers.get(nom);
    if (!f) return null;
    const debut = f.debut + 30 + v.getUint16(f.debut + 26, true) + v.getUint16(f.debut + 28, true);
    const brut = new Uint8Array(octets, debut, f.taille);
    if (f.methode !== 0 && f.methode !== 8) throw new Error("Ce fichier Excel est compressé d'une façon que je ne connais pas.");
    const flux = new Blob([brut]).stream();
    const lecteur = (f.methode === 8 ? flux.pipeThrough(new DecompressionStream("deflate-raw")) : flux).getReader();
    const dec = new TextDecoder();
    let texte = "";
    for (;;) {
      const { done, value } = await lecteur.read();
      if (done) return texte + dec.decode();
      deplie += value.length;
      if (deplie > DEPLIE_MAX) { await lecteur.cancel(); throw new Error("Ce fichier Excel est trop lourd. Gardez seulement les lignes utiles."); }
      texte += dec.decode(value, { stream: true });
    }
  };
}

const enXml = (t: string) => {
  const d = new DOMParser().parseFromString(t, "application/xml");
  if (d.getElementsByTagName("parsererror").length) throw new Error("Ce fichier Excel est illisible.");
  return d;
};
const tous = (n: Document | Element, nom: string) => [...n.getElementsByTagNameNS("*", nom)];
const texteDe = (n: Element) => tous(n, "t").filter((t) => t.parentElement?.localName !== "rPh").map((t) => t.textContent ?? "").join("");
const deux = (n: number) => String(n).padStart(2, "0");

/** Nombre de jours depuis 1900 (ou 1904) -> date, heure, ou les deux, écrites à la française. */
export function dateExcel(n: number, depuis1904 = false): string {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round((n + (depuis1904 ? 1462 : 0)) * 1440) * 60_000);
  const heure = `${deux(d.getUTCHours())}:${deux(d.getUTCMinutes())}`;
  if (n < 1) return heure;
  const jour = `${deux(d.getUTCDate())}/${deux(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  return n % 1 ? `${jour} ${heure}` : jour;
}
const estFormatDate = (id: number, code: string | undefined) => (id >= 14 && id <= 22) || (id >= 45 && id <= 47)
  || (!!code && /[dmyhsj]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\./g, "")) && !/general|standard/i.test(code));

export const estExcel = (octets: ArrayBuffer) => { const d = new Uint8Array(octets.slice(0, 2)); return d[0] === 0x50 && d[1] === 0x4b; };

export async function lireExcel(octets: ArrayBuffer): Promise<string> {
  const lire = await ouvrirZip(octets);
  const classeur = await lire("xl/workbook.xml");
  const liens = await lire("xl/_rels/workbook.xml.rels");
  if (!classeur || !liens) throw new Error("Ce n'est pas un classeur Excel. Collez plutôt le tableau ici.");
  const wb = enXml(classeur);
  const feuille = tous(wb, "sheet").find((s) => !["hidden", "veryHidden"].includes(s.getAttribute("state") ?? ""));
  const id = [...(feuille?.attributes ?? [])].find((a) => a.localName === "id" && a.prefix)?.value;
  const cible = tous(enXml(liens), "Relationship").find((r) => r.getAttribute("Id") === id)?.getAttribute("Target");
  const xml = cible ? await lire(cible.startsWith("/") ? cible.slice(1) : `xl/${cible}`) : null;
  if (!xml) throw new Error("Je ne trouve pas de feuille dans ce classeur.");
  const chaines = await lire("xl/sharedStrings.xml");
  const textes = chaines ? tous(enXml(chaines), "si").map(texteDe) : [];
  const styles = await lire("xl/styles.xml");
  const st = styles ? enXml(styles) : null;
  const codes = new Map(st ? tous(st, "numFmt").map((x) => [Number(x.getAttribute("numFmtId")), x.getAttribute("formatCode") ?? ""]) : []);
  const xfs = st ? tous(st, "cellXfs")[0] : undefined;
  const dates = xfs ? tous(xfs, "xf").map((x) => { const k = Number(x.getAttribute("numFmtId")); return estFormatDate(k, codes.get(k)); }) : [];
  const depuis1904 = ["1", "true"].includes(tous(wb, "workbookPr")[0]?.getAttribute("date1904") ?? "");

  const lignes = tous(enXml(xml), "row").map((r) => {
    const l: string[] = [];
    for (const c of tous(r, "c")) {
      const lettres = /^[A-Z]+/.exec(c.getAttribute("r") ?? "")?.[0];
      const col = lettres ? [...lettres].reduce((s, x) => s * 26 + x.charCodeAt(0) - 64, 0) - 1 : l.length;
      if (col > 200) continue;
      const v = tous(c, "v")[0]?.textContent ?? "";
      const type = c.getAttribute("t");
      let t = v;
      if (type === "s") t = textes[Number(v)] ?? "";
      else if (type === "inlineStr") t = texteDe(c);
      else if (type === "b") t = v === "1" ? "oui" : "non";
      else if (type === "e") t = "";
      else if (!type || type === "n") {
        if (v && dates[Number(c.getAttribute("s") ?? 0)]) t = dateExcel(Number(v), depuis1904);
        else if (v) t = String(Number(Number(v).toPrecision(15))).replace(".", ",");
      }
      while (l.length < col) l.push("");
      l[col] = t;
    }
    return l;
  });
  return lignes.map((l) => l.map((x) => `"${x.replace(/"/g, '""')}"`).join(";")).join("\n");
}
