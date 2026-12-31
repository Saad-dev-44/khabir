"use client";

import { useEffect, useState } from "react";
import { type Hypotheses, calculerGains } from "@/lib/gains";
import { demander } from "@/lib/monde/etat";
import { type Mesure, lireMesure } from "@/lib/memoire";

const DEPART: Record<keyof Hypotheses, string> = { lignesParMois: "200", minutesAvant: "6", minutesApres: "0,5", coutHoraire: "32", coutMensuel: "90", miseEnPlace: "2500" };
const MAX: Hypotheses = { lignesParMois: 100000, minutesAvant: 480, minutesApres: 480, coutHoraire: 1000, coutMensuel: 100000, miseEnPlace: 1000000 };
const NOMS: Record<keyof Hypotheses, string> = {
  lignesParMois: "Lignes traitées par mois", minutesAvant: "Minutes par ligne à la main", minutesApres: "Minutes par ligne pour relire et signer",
  coutHoraire: "Coût d'une heure de travail, en euros", coutMensuel: "Coût mensuel de l'outil, en euros", miseEnPlace: "Mise en place, en euros",
};
const euros = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const nombre = (n: number, d = 1) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });
const duree = (min: number) => (min < 1 ? `${Math.max(1, Math.round(min * 60))} s` : `${nombre(min)} min`);

export default function Gains() {
  const [saisie, setSaisie] = useState(DEPART);
  const [mesure, setMesure] = useState<Mesure | null>(null);
  useEffect(() => setMesure(lireMesure()), []);
  const h = Object.fromEntries(Object.entries(MAX).map(([k, max]) => [k, Math.min(max, Math.max(0, Number(saisie[k as keyof Hypotheses].replace(/\s/g, "").replace(",", ".")) || 0))])) as unknown as Hypotheses;
  const g = calculerGains(h);
  const mois = Array.from({ length: 12 }, (_, i) => g.netParMois * (i + 1) - h.miseEnPlace);
  const haut = Math.max(0, ...mois);
  const bas = Math.min(0, ...mois);
  const etendue = haut - bas || 1;

  // Dans la ville, chaque mois est une pile : haute quand on gagne, bordeaux quand on rembourse encore.
  const piles = mois.map((v) => ((v || 0) / Math.max(haut, -bas, 1)) * 17);
  const cle = piles.map((v) => v.toFixed(2)).join();
  useEffect(() => { demander({ gains: cle.split(",").map(Number) }); }, [cle]);

  const trou = (id: keyof Hypotheses) => (
    <input type="text" inputMode="decimal" maxLength={8} autoComplete="off" aria-label={NOMS[id]} value={saisie[id]}
      style={{ width: `${Math.max(2, saisie[id].length) * 0.62 + 0.5}em` }} onChange={(e) => setSaisie((s) => ({ ...s, [id]: e.target.value.replace(/[^\d.,\s]/g, "") }))} />
  );
  return (
    <div className="gains">
      <section className="gains-phrase">
        <h1>Complétez avec vos chiffres.</h1>
        <p>
          Nous traitons {trou("lignesParMois")} lignes par mois. À la main, chacune prend {trou("minutesAvant")} minutes. Avec Paraphe,
          relire et signer prend {trou("minutesApres")} minute. Une heure de travail coûte {trou("coutHoraire")} €. L&apos;outil
          coûte {trou("coutMensuel")} € par mois et {trou("miseEnPlace")} € à installer.
        </p>
        <p className="gains-note">Les chiffres de départ sont des exemples, pas des résultats mesurés.</p>
        {mesure && (
          <p className="mesure">Pendant votre dernier essai, vous avez mis {duree(mesure.minutes)} par ligne pour relire et signer, sur {mesure.lignes} {mesure.lignes > 1 ? "lignes" : "ligne"}.
            <button type="button" onClick={() => setSaisie((s) => ({ ...s, minutesApres: String(Math.max(0.01, Math.round(mesure.minutes * 100) / 100)).replace(".", ",") }))}>Utiliser ma mesure</button></p>
        )}
      </section>
      <section className="gains-resultat" aria-label="Résultat">
        <div aria-live="polite">
          <p className="grand-nombre">{nombre(g.heuresParMois)}<small> h</small></p>
          <p className="grand-legende">gagnées chaque mois, soit {euros(g.netParMois)} net.</p>
          <p className="verdict">{g.rembourseEnMois === null ? "Avec ces chiffres, l'outil ne se rembourse pas. Mieux vaut ne pas automatiser cette tâche."
            : g.rembourseEnMois === 0 ? "Aucune mise en place à rembourser." : `L'installation est remboursée en ${nombre(g.rembourseEnMois)} mois.`}</p>
        </div>
        <figure>
          <figcaption>Gain cumulé sur un an : {euros(g.premiereAnnee)}</figcaption>
          <div className="barres" style={{ "--zero": `${(-bas / etendue) * 100}%` } as React.CSSProperties}>
            {mois.map((v, i) => (
              <span key={i} title={`Mois ${i + 1} : ${euros(v)}`}>
                <i className={v < 0 ? "perte" : ""} style={{ height: `${(Math.abs(v) / etendue) * 100}%`, ...(v < 0 ? { top: `${(haut / etendue) * 100}%` } : { bottom: `${(-bas / etendue) * 100}%` }) }} />
              </span>
            ))}
          </div>
          <div className="mois" aria-hidden="true">{mois.map((_, i) => <span key={i}>{i + 1}</span>)}</div>
          <p className="piles">Une pile par mois. Bordeaux tant que l&apos;installation n&apos;est pas remboursée.</p>
          <p className="formule">{nombre(h.lignesParMois)} × ({nombre(h.minutesAvant)} − {nombre(h.minutesApres, 2)}) min ÷ 60 × {euros(h.coutHoraire)} − {euros(h.coutMensuel)} = {euros(g.netParMois)} par mois</p>
        </figure>
      </section>
    </div>
  );
}
