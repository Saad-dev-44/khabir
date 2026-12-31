"use client";

import { type PointerEvent, useRef, useState } from "react";
import { EXEMPLE_CHEMINS, HAUTEUR, LARGEUR, type Point, type Trait, assezLong, versChemin } from "@/lib/trace";

/** Le paraphe qui s'écrit tout seul, trait après trait. */
export function Trace({ chemins, className = "" }: { chemins: readonly string[]; className?: string }) {
  return (
    <svg className={`trace ${className}`} viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`} aria-hidden="true">
      {chemins.map((d, i) => <path key={`${i}-${d.length}`} d={d} pathLength={1} style={{ animationDelay: `${i * 0.38}s` }} />)}
    </svg>
  );
}

/** La feuille où l'on signe, au doigt, à la souris ou au stylet. */
export function Feuille({ signe, surSigner }: { signe: readonly string[] | null; surSigner: (chemins: string[] | null) => void }) {
  const zone = useRef<SVGSVGElement>(null);
  const [traits, setTraits] = useState<Trait[]>([]);
  const [enCours, setEnCours] = useState<Point[] | null>(null);
  const trait = useRef<Point[] | null>(null); // la main va plus vite que l'affichage : le trait vit ici

  const point = (e: PointerEvent): Point => {
    const b = zone.current!.getBoundingClientRect();
    return [((e.clientX - b.left) / b.width) * LARGEUR, ((e.clientY - b.top) / b.height) * HAUTEUR];
  };
  const debut = (e: PointerEvent<SVGSVGElement>) => {
    if (signe || !e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    trait.current = [point(e)];
    setEnCours(trait.current);
  };
  const suite = (e: PointerEvent) => {
    const t = trait.current;
    if (!t || !e.isPrimary) return;
    const p = point(e);
    if (Math.hypot(p[0] - t.at(-1)![0], p[1] - t.at(-1)![1]) <= 1.5) return;
    trait.current = [...t, p];
    setEnCours(trait.current);
  };
  const fin = () => {
    const fait = trait.current;
    trait.current = null;
    if (fait) setTraits((t) => [...t, fait]);
    setEnCours(null);
  };
  const refaire = () => { setTraits([]); surSigner(null); };
  const vus = enCours ? [...traits, enCours] : traits;

  return (
    <div className={`feuille ${signe ? "signee" : ""}`}>
      <p className="feuille-texte">{signe ? "C'est votre paraphe. Il accompagnera chacun de vos accords." : "Essayez : signez ici, au doigt ou à la souris."}</p>
      <div className="feuille-zone">
        {signe
          ? <Trace chemins={signe} />
          : (
            <svg ref={zone} className="trace vif" viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`} role="img" aria-label="Zone de signature. Sans souris, utilisez le bouton « Signer pour moi »."
              onPointerDown={debut} onPointerMove={suite} onPointerUp={fin} onPointerCancel={fin}>
              {vus.map((t, i) => <path key={i} d={versChemin(t)} />)}
            </svg>
          )}
      </div>
      <div className="feuille-actions">
        {signe ? <button type="button" className="lien" onClick={refaire}>Refaire</button> : (
          <>
            <button type="button" className="encre" disabled={!assezLong(traits)} onClick={() => surSigner(traits.map(versChemin))}>C&apos;est mon paraphe</button>
            {traits.length > 0
              ? <button type="button" className="lien" onClick={refaire}>Effacer</button>
              : <button type="button" className="lien" onClick={() => surSigner([...EXEMPLE_CHEMINS])}>Signer pour moi</button>}
          </>
        )}
      </div>
    </div>
  );
}
