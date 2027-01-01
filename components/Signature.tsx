"use client";

import { useEffect, useRef } from "react";
import type { Decision, DemandeSignature } from "@/lib/moteur";
import { EXEMPLE_CHEMINS } from "@/lib/trace";
import { Trace } from "./Paraphe";

/** Le bon à signer. Avec « trancher », il attend une réponse ; sinon, c'est la trace signée. */
export default function Signature({ demande: d, decision, trancher, paraphe }: {
  demande: DemandeSignature; decision?: Decision; trancher?: (d: Decision) => void; paraphe: readonly string[] | null;
}) {
  const titre = useRef<HTMLHeadingElement>(null);
  const actif = !!trancher;
  useEffect(() => {
    // On amène le lecteur au bon à signer, sans voler la main à quelqu'un qui écrit.
    const champ = document.activeElement;
    if (actif && !(champ instanceof HTMLInputElement && champ.value)) titre.current?.focus({ preventScroll: true });
    // Sans l'animation d'arrivée le temps de la mesure : elle décalait le défilement, et la question restait à moitié cachée.
    const bon = titre.current?.closest<HTMLElement>(".bon");
    if (actif && bon) { bon.style.animation = "none"; bon.scrollIntoView({ block: "start" }); bon.style.animation = ""; }
  }, [actif, d]);

  if (!trancher) {
    const oui = decision === "signer" || decision === "tout_signer";
    return (
      <div className={`bon signe ${oui ? "" : "refus"}`}>
        <p><strong>{d.nom}</strong><br />{oui ? (decision === "tout_signer" ? "Signé, et les suivantes aussi" : "Signé") : decision === "passer" ? "Ligne passée" : "Arrêté"}</p>
        {oui && <Trace chemins={paraphe ?? EXEMPLE_CHEMINS} />}
      </div>
    );
  }
  const reste = d.total - d.rang;
  return (
    <section className="bon" aria-labelledby="bon-titre">
      <h3 id="bon-titre" ref={titre} tabIndex={-1}>Puis-je {d.action} ?</h3>
      <p className="bon-rang">{d.nom}{d.total > 1 && `, ligne ${d.rang} sur ${d.total}`}</p>
      {d.motif && <p className="bon-motif">{d.motif}</p>}
      <dl>{d.contenu.map((c) => <div key={c.libelle}><dt>{c.libelle}</dt><dd className={c.long ? "long" : ""}>{c.valeur || "(vide)"}</dd></div>)}</dl>
      <p className="bon-rang">Bouton visé : «&nbsp;{d.bouton}&nbsp;»</p>
      <div className="bon-actions">
        <button type="button" className="encre" onClick={() => trancher("signer")}>Signer</button>
        <button type="button" onClick={() => trancher("passer")}>{d.total > 1 ? "Passer cette ligne" : "Ne pas le faire"}</button>
        {reste > 0 && <button type="button" onClick={() => trancher("tout_signer")}>{reste === 1 ? "Signer aussi la suivante" : `Signer aussi les ${reste} suivantes`}</button>}
      </div>
    </section>
  );
}
