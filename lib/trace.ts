/** Un paraphe : des traits dans un cadre de 300 × 120. Il reste dans la page, rien n'est envoyé. */
export type Point = readonly [number, number];
export type Trait = readonly Point[];
export const LARGEUR = 300;
export const HAUTEUR = 120;

/** Tracé lissé : chaque point devient le sommet d'une courbe entre deux milieux. */
export function versChemin(t: Trait): string {
  const n = (v: number) => Math.round(v * 10) / 10;
  const [a, ...suite] = t;
  if (!a) return "";
  if (!suite.length) return `M${n(a[0])} ${n(a[1])}l.1 .1`;
  let d = `M${n(a[0])} ${n(a[1])}`;
  for (let i = 0; i < suite.length - 1; i++) {
    const p = suite[i]!;
    const q = suite[i + 1]!;
    d += `Q${n(p[0])} ${n(p[1])} ${n((p[0] + q[0]) / 2)} ${n((p[1] + q[1]) / 2)}`;
  }
  const z = suite.at(-1)!;
  return `${d}L${n(z[0])} ${n(z[1])}`;
}

const longueur = (t: Trait) => t.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - t[i]![0], p[1] - t[i]![1]), 0);

/** Un clic ou un petit point ne vaut pas signature. */
export const assezLong = (traits: readonly Trait[]) => traits.reduce((s, t) => s + longueur(t), 0) > 90;

/** Une grande signature déborde du cadre : on la réduit d'un bloc, sans jamais la couper. */
export function rentrer(traits: readonly Trait[], bord = 6): Trait[] {
  const x = traits.flatMap((t) => t.map((p) => p[0])), y = traits.flatMap((t) => t.map((p) => p[1]));
  if (!x.length) return [];
  const g = Math.min(...x), d = Math.max(...x), h = Math.min(...y), b = Math.max(...y);
  if (g >= bord && h >= bord && d <= LARGEUR - bord && b <= HAUTEUR - bord) return [...traits];
  const e = Math.min(1, (LARGEUR - 2 * bord) / (d - g || 1), (HAUTEUR - 2 * bord) / (b - h || 1));
  const place = (v: number, min: number, max: number, cote: number) => { const m = ((max - min) * e) / 2, c = Math.min(cote - bord - m, Math.max(bord + m, (min + max) / 2)); return c + (v - (min + max) / 2) * e; };
  return traits.map((t) => t.map(([px, py]) => [place(px, g, d, LARGEUR), place(py, h, b, HAUTEUR)] as const));
}

/** Paraphe d'exemple, pour qui ne veut ou ne peut pas dessiner. */
export const EXEMPLE_CHEMINS = [
  "M62 96C70 66 82 26 96 18c16-8 26 10 14 28-9 14-27 20-36 18 18-2 30 4 40 14 8 8 18 6 24-6 5-10 14-16 17-8 3 9-10 22-13 13-2-9 14-19 21-9 5 8 1 16 9 14 10-3 12-19 21-19 8 0 3 16 12 16 14 0 22-14 42-22",
  "M54 104c50-10 118-16 196-14-52 2-96 6-128 14",
];
