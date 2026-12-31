import type { Plan } from "./etat";

export type V3 = [number, number, number];
/** Où se tient la caméra. `pointe` : les positions partent de la pointe du stylo. `dx`, `dy` décalent l'image pour laisser la place aux mots. */
export interface Vue { oeil: V3; cible: V3; champ: number; dx: number; dy: number; flou: number; pointe: number }
export interface Heure { soleil: V3; zenith: V3; horizon: V3; ambiance: V3; lampe: V3; brume: number; expo: number }
const vue = (oeil: V3, cible: V3, champ: number, dx = 0, dy = 0, flou = 0, pointe = 0): Vue => ({ oeil, cible, champ, dx, dy, flou, pointe });

const MATIN: Heure = { soleil: [2.9, 1.85, 0.98], zenith: [0.13, 0.27, 0.66], horizon: [1.0, 0.7, 0.52], ambiance: [0.33, 0.4, 0.64], lampe: [0, 0, 0], brume: 0.0052, expo: 1.2 };
const MIDI: Heure = { soleil: [2.35, 2.05, 1.66], zenith: [0.1, 0.29, 0.78], horizon: [0.62, 0.8, 1.0], ambiance: [0.38, 0.47, 0.66], lampe: [0, 0, 0], brume: 0.0042, expo: 1.2 };
const SOIR: Heure = { soleil: [0.06, 0.09, 0.27], zenith: [0.008, 0.016, 0.085], horizon: [0.03, 0.055, 0.22], ambiance: [0.022, 0.036, 0.13], lampe: [1.75, 1.5, 1.22], brume: 0.006, expo: 1 };
const NUIT: Heure = { soleil: [0.07, 0.1, 0.3], zenith: [0.006, 0.012, 0.075], horizon: [0.028, 0.05, 0.21], ambiance: [0.024, 0.038, 0.135], lampe: [1.3, 1.05, 0.8], brume: 0.0075, expo: 1 };
const AUBE: Heure = { soleil: [2.7, 2.05, 1.4], zenith: [0.13, 0.32, 0.8], horizon: [0.95, 0.84, 0.82], ambiance: [0.36, 0.44, 0.66], lampe: [0, 0, 0], brume: 0.0032, expo: 1.2 };
const ALERTE: Heure = { soleil: [1.6, 0.1, 0.09], zenith: [0.06, 0.003, 0.012], horizon: [0.42, 0.03, 0.045], ambiance: [0.17, 0.02, 0.035], lampe: [0.2, 0.02, 0.02], brume: 0.008, expo: 1 };

/** Les feuilles volantes : ce qu'elles font à chaque moment. */
export const REPOS = 0, ENVOL = 1, FILE = 2, ARRET = 3, RANGE = 4, TEMPETE = 5;
export interface Acte { vues: [large: Vue, haute: Vue]; heure: Heure; feuilles: number }

/** Les six moments du film. Chacun tient, puis passe au suivant. */
export const FILM: Acte[] = [
  { vues: [vue([-9, 4.2, 16.5], [0.4, 5, 0], 34, 0.27, 0.05, 1, 1), vue([-9, 5, 21], [-1.6, 6, 0], 47, 0.1, 0.27, 0.7, 1)], heure: MATIN, feuilles: REPOS },
  { vues: [vue([-32, 15, 40], [14, 8, -18], 44, 0.1, 0, 0.35), vue([-22, 20, 52], [2, 11, -10], 58, 0, 0.1, 0.2)], heure: MIDI, feuilles: ENVOL },
  { vues: [vue([-18, 11, 33], [7, 10, -20], 46, 0.13, 0.03, 0.12), vue([-13, 11, 34], [4, 13, -20], 62, 0, 0.14, 0.12)], heure: MIDI, feuilles: FILE },
  { vues: [vue([0, 66, 41], [0, 0, 0], 43, 0, -0.03, 0.1), vue([0, 104, 44], [0, 0, 2], 43, 0, 0.05, 0.1)], heure: SOIR, feuilles: ARRET },
  { vues: [vue([50, 17, 38], [13, 6, 2], 40, 0.17, 0.02, 0.5), vue([36, 27, 56], [12, 5, 2], 48, 0, 0.12, 0.4)], heure: AUBE, feuilles: RANGE },
  { vues: [vue([0, 132, 38], [0, 0, 1], 46, 0, 0.13, 0), vue([0, 205, 50], [0, 0, 2], 46, 0, 0.12, 0)], heure: AUBE, feuilles: RANGE },
];
export const PAGES: Record<Exclude<Plan, "film">, Acte> = {
  atelier: { vues: [vue([-34, 24, 58], [2, 5, -8], 46, 0, 0, 0.16), vue([-20, 26, 60], [0, 4, 0], 56, 0, 0.1, 0.4)], heure: NUIT, feuilles: RANGE },
  gains: { vues: [vue([-22, 27, 76], [0, 7, 0], 38, 0.23, -0.1, 0.2), vue([-34, 42, 96], [0, 8, 2], 50, 0, 0.12, 0.2)], heure: MATIN, feuilles: RANGE },
  verifier: { vues: [vue([-18, 28, 44], [0, 0, 1], 42, 0.17, -0.02, 0.3), vue([-10, 60, 74], [0, 0, 2], 48, 0, 0.0, 0.2)], heure: SOIR, feuilles: ARRET },
  routines: { vues: [vue([44, 26, 62], [-6, 6, -6], 42, 0.2, 0, 0.18), vue([24, 40, 78], [0, 5, 0], 52, 0, 0.1, 0.2)], heure: MATIN, feuilles: FILE },
  projet: { vues: [vue([-66, 58, 74], [10, 0, -8], 40, 0.2, 0, 0.1), vue([-40, 88, 104], [0, 0, 0], 50, 0, 0.17, 0.1)], heure: AUBE, feuilles: RANGE },
};
/** La lumière suit la journée : matin, midi, soir. */
export const lumiere = (j: number): Heure => { const x = Math.min(1, Math.max(0, j)); return x < 0.35 ? entreHeures(MATIN, MIDI, x / 0.35) : entreHeures(MIDI, SOIR, Math.max(0, (x - 0.6) / 0.4)); };
export const INTACT: Heure = AUBE;
export const MODIFIE: Heure = ALERTE;

/** Part du film où chaque acte est tenu : la caméra ne bouge qu'entre deux. */
export const TENUES: [number, number][] = [[0, 0.04], [0.17, 0.25], [0.37, 0.46], [0.57, 0.68], [0.79, 0.86], [0.96, 1]];
const doux = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** Entre quels actes on est, et de combien. */
export function moment(p: number): { a: number; b: number; f: number; tenu: number } {
  for (let i = 0; i < TENUES.length; i++) {
    const [d, f] = TENUES[i]!;
    if (p <= f) {
      if (p >= d || !i) return { a: i, b: i, f: 0, tenu: i };
      const avant = TENUES[i - 1]![1], x = (p - avant) / (d - avant);
      return { a: i - 1, b: i, f: doux(x), tenu: x < 0.5 ? i - 1 : i };
    }
  }
  return { a: 5, b: 5, f: 0, tenu: 5 };
}
const mel = (a: number, b: number, f: number) => a + (b - a) * f;
const mel3 = (a: V3, b: V3, f: number): V3 => [mel(a[0], b[0], f), mel(a[1], b[1], f), mel(a[2], b[2], f)];
/** D'une vue à l'autre en passant au-dessus des piles, jamais au travers. */
export function entreVues(a: Vue, b: Vue, f: number): Vue {
  const haut = Math.sin(f * Math.PI) * Math.min(16, Math.hypot(a.oeil[0] - b.oeil[0], a.oeil[2] - b.oeil[2]) * 0.22);
  const oeil = mel3(a.oeil, b.oeil, f);
  oeil[1] += haut;
  return { oeil, cible: mel3(a.cible, b.cible, f), champ: mel(a.champ, b.champ, f), dx: mel(a.dx, b.dx, f), dy: mel(a.dy, b.dy, f), flou: mel(a.flou, b.flou, f), pointe: mel(a.pointe, b.pointe, f) };
}
export function entreHeures(a: Heure, b: Heure, f: number): Heure {
  return { soleil: mel3(a.soleil, b.soleil, f), zenith: mel3(a.zenith, b.zenith, f), horizon: mel3(a.horizon, b.horizon, f), ambiance: mel3(a.ambiance, b.ambiance, f), lampe: mel3(a.lampe, b.lampe, f), brume: mel(a.brume, b.brume, f), expo: mel(a.expo, b.expo, f) };
}
