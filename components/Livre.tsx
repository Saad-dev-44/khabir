"use client";

import Link from "next/link";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { garderParaphe, lireParaphe } from "@/lib/memoire";
import { EXEMPLE_CHEMINS } from "@/lib/trace";
import { Feuille, Trace } from "./Paraphe";
import Tampon from "./Tampon";

/** Où chaque feuille se tourne, en part du défilement. Entre deux, la page reste à plat pour être lue. */
const DEPARTS = [0.03, 0.28, 0.52, 0.76];
const DUREE = 0.15;
const doux = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

const ETAPES = [
  ["Il lit.", "Vos factures, vos devis, vos candidats. Il garde seulement les lignes que vous avez demandées."],
  ["Il remplit.", "Champ par champ, dans vos logiciels, sous vos yeux. S'il manque une information, il s'arrête."],
  ["Vous signez.", "Rien ne part sans vous. Essayez : ce paraphe vous suivra dans l'atelier."],
  ["Tout se prouve.", "Chaque accord est daté et scellé. Un seul caractère modifié se voit."],
] as const;
const ONGLETS = ["Lire", "Remplir", "Signer", "Prouver"];
const FACTURES = [["F-2041", "Papeterie Noroît", "248,40 €", false], ["F-2042", "Maison Verrières", "1 890,00 €", true], ["F-2043", "Transports Galerne", "612,00 € payée", false], ["F-2044", "Atelier Brisant", "3 420,00 €", true], ["F-2047", "Nettoyage Embrun", "540,00 €", true]] as const;
const CHAMPS = [["Numéro de facture", "F-2042"], ["Nom du fournisseur", "Maison Verrières"], ["Montant TTC", "1 890,00 €"], ["Date d'échéance", "15/01/2027"]];

function Legende({ n, dos = false }: { n: number; dos?: boolean }) {
  return <div className={dos ? "legende" : "legende-courte"} aria-hidden={dos || undefined}><h2>{ETAPES[n]![0]}</h2><p>{ETAPES[n]![1]}</p></div>;
}

export default function Livre() {
  const piste = useRef<HTMLElement>(null);
  const [etape, setEtape] = useState(0);
  const [paraphe, setParaphe] = useState<string[] | null>(null);
  useEffect(() => setParaphe(lireParaphe()), []);

  useEffect(() => {
    const el = piste.current;
    if (!el) return;
    const calme = window.matchMedia("(prefers-reduced-motion: reduce)");
    let image = 0;
    const poser = () => {
      image = 0;
      const p = Math.min(1, Math.max(0, (window.scrollY - el.offsetTop) / (el.offsetHeight - window.innerHeight)));
      let n = 0;
      DEPARTS.forEach((d, i) => {
        const x = (p - d) / DUREE;
        const t = calme.matches ? (x >= 0.5 ? 1 : 0) : doux(x);
        if (t > 0.5) n = i + 1;
        el.style.setProperty(`--t${i}`, t.toFixed(4));
        el.style.setProperty(`--o${i}`, Math.sin(Math.PI * t).toFixed(4));
      });
      setEtape(n);
    };
    const demander = () => { image ||= requestAnimationFrame(poser); };
    poser();
    window.addEventListener("scroll", demander, { passive: true });
    window.addEventListener("resize", demander);
    return () => { cancelAnimationFrame(image); window.removeEventListener("scroll", demander); window.removeEventListener("resize", demander); };
  }, []);

  const aller = (n: number) => {
    const el = piste.current!;
    window.scrollTo({ top: el.offsetTop + (DEPARTS[n]! + DUREE + 0.03) * (el.offsetHeight - window.innerHeight) });
  };
  const signer = (c: string[] | null) => { setParaphe(c); garderParaphe(c); };

  const page = (n: number, contenu: ReactNode) => (
    <div className="face">
      <div className="buvard" />
      <button type="button" className="languette" style={{ top: `${9 + n * 17}%` }} tabIndex={-1} aria-hidden="true" onClick={() => aller(n)}>{ONGLETS[n]}</button>
      <Legende n={n} />
      {contenu}
      <div className="ombre" />
    </div>
  );
  const dos = (n: number, cuir = false) => (
    <div className="face dos" aria-hidden="true">
      <div className={cuir ? "garde" : "buvard"} />
      {!cuir && <span className="languette" style={{ top: `${9 + (n - 1) * 17}%` }}>{ONGLETS[n - 1]}</span>}
      <Legende n={n} dos />
      <div className="ombre" />
    </div>
  );
  const feuille = (i: number): CSSProperties => ({ "--t": `var(--t${i},0)`, "--o": `var(--o${i},0)`, "--z": `${(4 - i) * 2}px`, "--z2": `${i * 2}px` } as CSSProperties);

  return (
    <section ref={piste} className="piste" data-etape={etape} aria-label="Présentation">
      <div className="scene">
        <div className="accroche" inert={etape > 0}>
          <h1>Il fait le travail. Vous signez.</h1>
          <p>Factures, relances, rendez-vous : Paraphe remplit vos logiciels et vous présente chaque page à signer.</p>
          <div className="actions"><Link className="bouton" href="/atelier">Ouvrir l&apos;atelier</Link><button type="button" className="lien" onClick={() => aller(0)}>Tourner les pages</button></div>
        </div>
        <div className="livre">
          <div className="plat" />
          <div className="feuillet fixe" style={{ "--z": "0px" } as CSSProperties}>
            {page(3, (
              <div className="papier constat">
                <div className="constat-tete"><h3>Procès-verbal</h3><Tampon lignes={["Scellé", "intact"]} /></div>
                <ul>{FACTURES.filter((f) => f[3]).map((f) => <li key={f[0]}><span>{f[1]}<small>{f[2]}</small></span><Trace chemins={paraphe ?? EXEMPLE_CHEMINS} className="fixe" /></li>)}</ul>
                <Link className="bouton" href="/atelier">Lui confier un vrai dossier</Link>
              </div>
            ))}
          </div>
          <div className="feuillet" style={feuille(3)} inert={etape !== 3}>
            {page(2, <Feuille signe={paraphe} surSigner={signer} />)}
            {dos(3)}
          </div>
          <div className="feuillet" style={feuille(2)}>
            {page(1, (
              <div className="papier fiche">
                <h3>Nouvelle écriture</h3>
                <dl>{CHAMPS.map(([l, v], i) => <div key={l}><dt>{l}</dt><dd><span style={{ transitionDelay: `${0.15 + i * 0.35}s` }}>{v}</span></dd></div>)}</dl>
                <p className="faux-bouton">Enregistrer l&apos;écriture</p>
              </div>
            ))}
            {dos(2)}
          </div>
          <div className="feuillet" style={feuille(1)}>
            {page(0, (
              <div className="papier liste">
                <h3>Factures de plus de 500 €</h3>
                <table><tbody>{FACTURES.map((f, i) => <tr key={f[0]} className={f[3] ? "garde-ligne" : ""} style={{ transitionDelay: `${0.1 + i * 0.13}s` }}><td>{f[0]}</td><td>{f[1]}</td><td>{f[2]}</td></tr>)}</tbody></table>
              </div>
            ))}
            {dos(1)}
          </div>
          <div className="feuillet couverture" style={feuille(0)}>
            <div className="face cuir" aria-hidden="true"><div className="etiquette"><strong>Paraphe</strong><span>À signer</span></div><div className="ombre" /></div>
            {dos(0, true)}
          </div>
        </div>
      </div>
    </section>
  );
}
