"use client";

import { useEffect, useRef } from "react";
import type { Decision, DemandeSignature } from "@/lib/moteur";

const TAMPONS: Record<Decision, string> = {
  signer: "Bon pour accord", tout_signer: "Bon pour accord, et pour la suite", passer: "Passée", arreter: "Arrêtée",
};

/** Le bon à signer. Avec « trancher », il attend une réponse ; sinon, c'est la trace tamponnée. */
export default function Signature({ demande: d, decision, trancher }: {
  demande: DemandeSignature; decision?: Decision; trancher?: (d: Decision) => void;
}) {
  const titre = useRef<HTMLHeadingElement>(null);
  const actif = !!trancher;
  useEffect(() => {
    // On amène le lecteur au bon à signer, sans voler la main à quelqu'un qui écrit.
    const champ = document.activeElement;
    if (actif && !(champ instanceof HTMLInputElement && champ.value)) titre.current?.focus({ preventScroll: true });
    if (actif && window.matchMedia("(max-width: 760px)").matches) titre.current?.scrollIntoView({ block: "center" });
  }, [actif, d]);

  if (!trancher) {
    return (
      <div className="bon signe">
        <p><strong>{d.nom}</strong></p>
        <p className={`tampon ${decision === "signer" || decision === "tout_signer" ? "" : "refus"}`}>{TAMPONS[decision!]}</p>
      </div>
    );
  }
  const reste = d.total - d.rang;
  return (
    <section className="bon" aria-labelledby="bon-titre">
      <h3 id="bon-titre" ref={titre} tabIndex={-1}>Puis-je {d.action} ?</h3>
      <p className="bon-rang">{d.nom}, ligne {d.rang} sur {d.total}</p>
      {d.motif && <p className="bon-motif">{d.motif}</p>}
      <dl>{d.contenu.map((c) => <div key={c.libelle}><dt>{c.libelle}</dt><dd className={c.long ? "long" : ""}>{c.valeur || "(vide)"}</dd></div>)}</dl>
      <p className="bon-rang">Bouton visé : « {d.bouton} »</p>
      <div className="bon-actions">
        <button type="button" className="signer" onClick={() => trancher("signer")}>Signer</button>
        <button type="button" onClick={() => trancher("passer")}>Passer cette ligne</button>
        {reste > 0 && <button type="button" onClick={() => trancher("tout_signer")}>{reste === 1 ? "Signer aussi la suivante" : `Signer aussi les ${reste} suivantes`}</button>}
      </div>
    </section>
  );
}
