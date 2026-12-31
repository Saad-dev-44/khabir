import { EXEMPLE_CHEMINS, type Point, type Trait } from "../trace";

/**
 * Ce que les pages demandent au monde 3D. Elles écrivent ici, le monde lit à chaque image :
 * sans carte graphique, personne ne lit et les pages marchent quand même.
 */
export type Plan = "film" | "atelier" | "gains" | "verifier" | "projet" | "routines";
export const voeu = {
  plan: "film" as Plan,
  /** Avancée du film de l'accueil, de 0 à 1. */
  film: 0,
  /** L'encre posée au sol : des chemins finis, ou des traits en train de se faire. */
  chemins: [...EXEMPLE_CHEMINS] as readonly string[],
  traits: null as readonly Trait[] | null,
  /** Change à chaque nouvelle encre ; `anime` la fait écrire par la plume. */
  encre: 0,
  anime: true,
  gains: null as readonly number[] | null,
  /** L'heure de la journée sous délégation, de 0 (matin) à 1 (soir). */
  jour: 0,
  verdict: null as "intact" | "modifie" | null,
  /** Un accord vient d'être signé, une ligne vient d'aboutir. */
  coups: 0,
  faites: 0,
  /** Vrai quand la page a changé quelque chose : utile si l'image ne bouge pas toute seule. */
  neuf: true,
};
/** Rempli par le monde quand il est debout. */
export const regard = { viser: null as ((x: number, y: number) => Point | null) | null };

export function demander(v: Partial<typeof voeu>): void { Object.assign(voeu, v, { neuf: true }); }
export function ecrire(chemins: readonly string[], anime: boolean): void { demander({ chemins, traits: null, anime, encre: voeu.encre + 1 }); }
export function tracer(traits: readonly Trait[]): void { demander({ traits, anime: false, encre: voeu.encre + 1 }); }
