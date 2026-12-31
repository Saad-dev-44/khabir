import { HAUTEUR, LARGEUR, type Point } from "../trace";

/** Le cadre du paraphe, posé au centre de la case « Signature ». */
export const ECHELLE = 0.19;
export const auSol = ([x, y]: Point): [number, number] => [(x - LARGEUR / 2) * ECHELLE, (y - HAUTEUR / 2) * ECHELLE];
export const auCadre = (x: number, z: number): Point => [x / ECHELLE + LARGEUR / 2, z / ECHELLE + HAUTEUR / 2];

export const RANGS = 7;
/** x y z, nx ny nz, distance depuis le début, place dans la largeur. */
export const PAR_SOMMET = 8;
export interface Encre { sommets: Float32Array; indices: Uint32Array; longueur: number; pointe: (s: number) => { x: number; z: number; haut: number } }

/**
 * Un ruban d'encre bombé, large ou fin selon la direction comme sous une vraie plume.
 * Reçoit des traits déjà lissés, en unités du cadre.
 */
export function ruban(traits: readonly (readonly Point[])[]): Encre {
  const v: number[] = [], ind: number[] = [], suite: { s: number; x: number; z: number; leve: boolean }[] = [];
  let s = 0;
  for (const t of traits) {
    const p = t.map(auSol).filter((q, i, a) => !i || Math.hypot(q[0] - a[i - 1]![0], q[1] - a[i - 1]![1]) > 0.02);
    if (p.length < 2) continue;
    if (suite.length) s += 2.5; // la plume se lève et se déplace
    const total = p.slice(1).reduce((l, q, i) => l + Math.hypot(q[0] - p[i]![0], q[1] - p[i]![1]), 0);
    let ici = 0, large = 0;
    p.forEach((q, i) => {
      const a = p[Math.max(0, i - 1)]!, b = p[Math.min(p.length - 1, i + 1)]!;
      if (i) { const d = Math.hypot(q[0] - a[0], q[1] - a[1]); s += d; ici += d; }
      const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / n, tz = (b[1] - a[1]) / n;
      const voulu = 0.34 + 0.5 * Math.abs(tx * 0.62 + tz * 0.78);
      large = i ? large + (voulu - large) * 0.25 : voulu;
      const bout = Math.min(1, ici / 1.6 + 0.12, (total - ici) / 2.4 + 0.16);
      const w = large * bout;
      const base = v.length / PAR_SOMMET;
      for (let k = 0; k < RANGS; k++) {
        const c = (k / (RANGS - 1)) * 2 - 1, h = Math.sqrt(Math.max(0, 1 - c * c));
        v.push(q[0] - tz * c * w, 0.03 + 0.3 * w * h, q[1] + tx * c * w);
        const cote = c * 0.95, haut = 0.35 + h;
        const m = Math.hypot(cote, haut);
        v.push((-tz * cote) / m, haut / m, (tx * cote) / m, s, c);
        if (i && k) { const e = base + k; ind.push(e - 1 - RANGS, e - 1, e, e - 1 - RANGS, e, e - RANGS); }
      }
      suite.push({ s, x: q[0], z: q[1], leve: !i });
    });
  }
  const pointe = (d: number) => {
    if (!suite.length) return { x: 0, z: 0, haut: 3 };
    let a = 0, b = suite.length - 1;
    if (d >= suite[b]!.s) return { ...suite[b]!, haut: 0 };
    while (b - a > 1) { const m = (a + b) >> 1; if (suite[m]!.s <= d) a = m; else b = m; }
    const p = suite[a]!, q = suite[b]!, f = Math.min(1, Math.max(0, (d - p.s) / (q.s - p.s || 1)));
    return { x: p.x + (q.x - p.x) * f, z: p.z + (q.z - p.z) * f, haut: q.leve ? Math.sin(Math.PI * f) * 2.2 : 0 };
  };
  return { sommets: new Float32Array(v), indices: new Uint32Array(ind), longueur: s, pointe };
}
