"use client";

import { useState } from "react";
import { type Hypotheses, calculerGains } from "@/lib/gains";

const CHAMPS: { id: keyof Hypotheses; libelle: string; unite: string; max: number }[] = [
  { id: "lignesParMois", libelle: "Lignes traitées par mois", unite: "lignes", max: 100000 },
  { id: "minutesAvant", libelle: "Temps par ligne à la main", unite: "min", max: 480 },
  { id: "minutesApres", libelle: "Temps par ligne pour relire et signer", unite: "min", max: 480 },
  { id: "coutHoraire", libelle: "Coût d'une heure de travail", unite: "€", max: 1000 },
  { id: "coutMensuel", libelle: "Coût mensuel de l'outil", unite: "€", max: 100000 },
  { id: "miseEnPlace", libelle: "Mise en place, une seule fois", unite: "€", max: 1000000 },
];
const DEPART: Hypotheses = { lignesParMois: 200, minutesAvant: 6, minutesApres: 0.5, coutHoraire: 32, coutMensuel: 90, miseEnPlace: 2500 };
const euros = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const nombre = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

export default function Gains() {
  const [saisie, setSaisie] = useState<Record<keyof Hypotheses, string>>(
    () => Object.fromEntries(Object.entries(DEPART).map(([k, v]) => [k, String(v)])) as Record<keyof Hypotheses, string>);
  const h = Object.fromEntries(CHAMPS.map((c) => [c.id, Math.min(c.max, Math.max(0, Number(saisie[c.id]) || 0))])) as unknown as Hypotheses;
  const g = calculerGains(h);
  return (
    <section id="gains" className="gains">
      <div>
        <h2>Ce que ça rapporte</h2>
        <p>Les valeurs de départ sont des exemples, pas des résultats mesurés. Remplacez-les par les vôtres.</p>
        <div className="hypotheses">
          {CHAMPS.map((c) => (
            <label key={c.id}>{c.libelle}
              <span><input type="number" inputMode="decimal" min={0} max={c.max} step="any" value={saisie[c.id]}
                onChange={(e) => setSaisie((s) => ({ ...s, [c.id]: e.target.value }))} />{c.unite}</span>
            </label>
          ))}
        </div>
      </div>
      <div className="facture" aria-live="polite">
        <p><span>Temps gagné par mois</span><strong>{nombre(g.heuresParMois)} h</strong></p>
        <p><span>Gain net par mois</span><strong>{euros(g.netParMois)}</strong></p>
        <p><span>Première année, mise en place déduite</span><strong>{euros(g.premiereAnnee)}</strong></p>
        <p className="verdict">{g.rembourseEnMois === null ? "Avec ces chiffres, l'outil ne se rembourse pas. Mieux vaut ne pas automatiser cette tâche."
          : g.rembourseEnMois === 0 ? "Aucune mise en place à rembourser."
            : `La mise en place est remboursée en ${nombre(g.rembourseEnMois)} mois.`}</p>
        <p className="formule">{nombre(h.lignesParMois)} × ({nombre(h.minutesAvant)} − {nombre(h.minutesApres)}) min ÷ 60 × {euros(h.coutHoraire)} − {euros(h.coutMensuel)}</p>
      </div>
    </section>
  );
}
