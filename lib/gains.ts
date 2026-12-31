export interface Hypotheses {
  lignesParMois: number; minutesAvant: number; minutesApres: number; coutHoraire: number;
  coutMensuel: number; miseEnPlace: number;
}
export interface Gains {
  heuresParMois: number; netParMois: number; premiereAnnee: number;
  /** Mois avant de rembourser la mise en place ; null si le gain mensuel ne la rembourse jamais. */
  rembourseEnMois: number | null;
}

/** Calcul simple et visible : aucune donnée cachée, chaque nombre vient des hypothèses affichées. */
export function calculerGains(h: Hypotheses): Gains {
  const heuresParMois = (h.lignesParMois * (h.minutesAvant - h.minutesApres)) / 60;
  const netParMois = heuresParMois * h.coutHoraire - h.coutMensuel;
  return {
    heuresParMois, netParMois,
    premiereAnnee: netParMois * 12 - h.miseEnPlace,
    rembourseEnMois: h.miseEnPlace <= 0 && netParMois >= 0 ? 0 : netParMois > 0 ? h.miseEnPlace / netParMois : null,
  };
}
