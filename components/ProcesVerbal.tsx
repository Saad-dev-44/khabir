"use client";

import { useEffect, useRef } from "react";
import type { EtatLigne } from "@/lib/moteur";
import type { ProcesVerbal } from "@/lib/proces-verbal";
import { insecable } from "@/lib/recette";
import Tampon from "./Tampon";
import { HAUTEUR, LARGEUR } from "@/lib/trace";

const ETATS: Record<EtatLigne, string> = {
  faite: "Faite", deja: "Déjà présente", passee: "Passée", incomplete: "Incomplète", a_verifier: "À vérifier", echec: "Échec",
};
const jour = (t: string) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const heure = (t: string) => new Date(t).toLocaleTimeString("fr-FR");

/** La feuille signée : même rendu dans l'atelier, à l'impression et sur la page de vérification. */
export default function FeuilleProcesVerbal({ pv: { constat: c, sceau } }: { pv: ProcesVerbal }) {
  const feuille = useRef<HTMLElement>(null);
  useEffect(() => {
    // Sur le papier, on ne peut rien déplier : tout ce qui a été signé doit se lire.
    const deplier = () => feuille.current?.querySelectorAll("details").forEach((d) => { d.open = true; });
    window.addEventListener("beforeprint", deplier);
    return () => window.removeEventListener("beforeprint", deplier);
  }, []);
  return (
    <article ref={feuille} className="pv" aria-labelledby="pv-titre">
      <header>
        <div>
          <h3 id="pv-titre">Procès-verbal</h3>
          <p>{c.titre}, le {jour(c.debut)}, de {heure(c.debut)} à {heure(c.fin)}.</p>
          {c.conditions.length > 0 && <p>Conditions : {insecable(c.conditions.join(" ; "))}.</p>}
        </div>
        {sceau && <Tampon titre={`Scellé le ${jour(sceau.heure)} à ${heure(sceau.heure)}`} lignes={[new Date(sceau.heure).toLocaleDateString("fr-FR"), heure(sceau.heure)]} />}
      </header>
      <ol>
        {c.lignes.map((l, i) => (
          <li key={i}>
            <div className="pv-ligne">
              <p><strong>{l.nom}</strong> <span className={`pastille ${l.etat}`}>{ETATS[l.etat]}</span></p>
              <p>{insecable(l.detail)}</p>
              {l.contenu.length > 0 && <details><summary>Ce qui a été signé</summary><dl>{l.contenu.map((x) => <div key={x.libelle}><dt>{x.libelle}</dt><dd>{x.valeur}</dd></div>)}</dl></details>}
            </div>
            {l.accord && (
              <div className="pv-accord">
                <svg className="trace fixe" viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`} role="img" aria-label="Paraphe">{c.paraphe.map((d, k) => <path key={k} d={d} />)}</svg>
                <span>{l.accord.lot ? "Accord groupé" : "Accord"} à {heure(l.accord.heure)}</span>
              </div>
            )}
          </li>
        ))}
      </ol>
      <footer>
        {sceau ? <p>Empreinte : <span className="empreinte">{sceau.empreinte}</span></p> : <p>Ce procès-verbal n&apos;est pas scellé.</p>}
        <p>Le sceau montre que ce document n&apos;a pas changé depuis l&apos;heure indiquée. Il ne prouve pas l&apos;identité de la personne : ce n&apos;est pas une signature électronique au sens de la loi.</p>
        <button type="button" onClick={() => window.print()}>Imprimer ou enregistrer en PDF</button>
      </footer>
    </article>
  );
}
