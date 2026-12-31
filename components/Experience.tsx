"use client";

import { useEffect, useRef, useState } from "react";
import { type Scene, lancerScene } from "@/lib/scene-papiers";
import Atelier from "./Atelier";
import { Feuille } from "./Paraphe";

export default function Experience() {
  const toile = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene | null>(null);
  const [paraphe, setParaphe] = useState<string[] | null>(null);

  useEffect(() => {
    if (!toile.current) return;
    scene.current = lancerScene(toile.current, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    return () => { scene.current?.arreter(); scene.current = null; };
  }, []);

  const signer = (c: string[] | null) => { setParaphe(c); scene.current?.ranger(!!c); };

  return (
    <>
      <section className="scene">
        <canvas ref={toile} aria-hidden="true" />
        <header className="entete"><span className="marque">Paraphe</span><a href="#gains">Calculer le gain</a></header>
        <div className="scene-contenu">
          <div className="scene-texte">
            <h1>Il fait le travail. Vous signez.</h1>
            <p>Factures à saisir, clients à relancer, rendez-vous à poser : Paraphe s&apos;en charge dans vos logiciels. Rien ne part sans votre signature.</p>
            <a className="bouton-clair" href="#atelier">{paraphe ? "Lui confier un dossier" : "Voir la démonstration"}</a>
          </div>
          <Feuille signe={paraphe} surSigner={signer} />
        </div>
      </section>
      <Atelier paraphe={paraphe} />
    </>
  );
}
