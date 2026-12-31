/** Une archive ZIP sans compression : assez pour livrer plusieurs petits fichiers d'un coup. */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc = (o: Uint8Array) => { let c = ~0; for (const x of o) c = TABLE[(c ^ x) & 255]! ^ (c >>> 8); return ~c >>> 0; };

export function versZip(fichiers: { nom: string; contenu: string }[]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder();
  const morceaux: Uint8Array[] = [];
  const index: Uint8Array[] = [];
  let position = 0;
  for (const f of fichiers) {
    const nom = enc.encode(f.nom);
    const o = enc.encode(f.contenu);
    const commun = (v: DataView, d: number) => {
      v.setUint16(d, 20, true); v.setUint16(d + 2, 0x800, true); // noms en UTF-8
      v.setUint16(d + 6, 0, true); v.setUint16(d + 8, 0x21, true); // 1er janvier 1980 : pas de date inventée
      v.setUint32(d + 10, crc(o), true); v.setUint32(d + 14, o.length, true); v.setUint32(d + 18, o.length, true);
      v.setUint16(d + 22, nom.length, true);
    };
    const tete = new Uint8Array(30);
    const vt = new DataView(tete.buffer);
    vt.setUint32(0, 0x04034b50, true); commun(vt, 4);
    const fiche = new Uint8Array(46);
    const vf = new DataView(fiche.buffer);
    vf.setUint32(0, 0x02014b50, true); vf.setUint16(4, 20, true); commun(vf, 6); vf.setUint32(42, position, true);
    morceaux.push(tete, nom, o);
    index.push(fiche, nom);
    position += 30 + nom.length + o.length;
  }
  const taille = index.reduce((s, x) => s + x.length, 0);
  const fin = new Uint8Array(22);
  const v = new DataView(fin.buffer);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, fichiers.length, true); v.setUint16(10, fichiers.length, true);
  v.setUint32(12, taille, true); v.setUint32(16, position, true);
  const sortie = new Uint8Array(position + taille + 22);
  let i = 0;
  for (const m of [...morceaux, ...index, fin]) { sortie.set(m, i); i += m.length; }
  return sortie;
}
