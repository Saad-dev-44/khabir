"use client";

import Link from "next/link";
import { type PointerEvent, useCallback, useEffect, useRef, useState } from "react";
import { garderParaphe, lireParaphe } from "@/lib/memoire";
import { demander, ecrire, regard, tracer, voeu } from "@/lib/monde/etat";
import { TENUES, moment } from "@/lib/monde/plans";
import { EXEMPLE_CHEMINS, HAUTEUR, LARGEUR, type Point, type Trait, assezLong, rentrer, versChemin } from "@/lib/trace";

const ETAPES = ["Ouvrir", "Montrer", "Refaire", "Signer", "Prouver"] as const;
const borner = ([x, y]: Point): Point => [Math.min(LARGEUR + 60, Math.max(-60, x)), Math.min(HAUTEUR + 90, Math.max(-60, y))];

/** Le film de l'accueil : le défilement mène la caméra, et au milieu c'est au visiteur d'écrire. */
export default function Film() {
  const piste = useRef<HTMLElement>(null);
  const [etape, setEtape] = useState(0);
  const [paraphe, setParaphe] = useState<string[] | null>(null);
  const [traits, setTraits] = useState<Trait[]>([]);
  const enCours = useRef<Point[] | null>(null);
  const zone = useRef<HTMLDivElement>(null);
  const [plat, setPlat] = useState(false); // sans la ville, on dessine à plat

  useEffect(() => { const p = lireParaphe(); setParaphe(p); ecrire(p ?? EXEMPLE_CHEMINS, true); }, []);
  useEffect(() => {
    const el = piste.current!;
    let image = 0;
    const lire = () => {
      image = 0;
      const p = Math.min(1, Math.max(0, (scrollY - el.offsetTop) / (el.offsetHeight - innerHeight)));
      el.style.setProperty("--p", p.toFixed(4));
      if (voeu.film !== p) demander({ film: p });
      setEtape(moment(p).tenu);
    };
    const demande = () => { image ||= requestAnimationFrame(lire); };
    lire();
    addEventListener("scroll", demande, { passive: true }); addEventListener("resize", demande);
    return () => { cancelAnimationFrame(image); removeEventListener("scroll", demande); removeEventListener("resize", demande); };
  }, []);
  // La page est blanche quand on arrive pour signer ; si on passe sans signer, l'exemple revient.
  useEffect(() => {
    if (etape === 3) setPlat(!regard.viser);
    if (paraphe) return;
    if (etape === 3) tracer(traits); else if (voeu.traits) { ecrire(EXEMPLE_CHEMINS, true); }
  }, [etape, paraphe, traits]);

  const aller = (n: number) => { const el = piste.current!, [a, b] = TENUES[n]!; scrollTo({ top: el.offsetTop + ((a + b) / 2) * (el.offsetHeight - innerHeight) }); };
  const point = (e: PointerEvent): Point => {
    const b = zone.current!.getBoundingClientRect();
    return borner(regard.viser?.(e.clientX, e.clientY) ?? [((e.clientX - b.left) / b.width) * LARGEUR, ((e.clientY - b.top) / b.height) * HAUTEUR]);
  };
  const debut = (e: PointerEvent<HTMLDivElement>) => {
    if (paraphe || !e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    enCours.current = [point(e)];
  };
  const suite = (e: PointerEvent) => {
    const t = enCours.current;
    if (!t || !e.isPrimary) return;
    // Une main rapide saute des points entre deux images : le navigateur les a gardés.
    const natifs = e.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const n of natifs.length ? natifs : [e.nativeEvent]) { const p = point(n as unknown as PointerEvent), d = t.at(-1)!; if (Math.hypot(p[0] - d[0], p[1] - d[1]) > 1.4) t.push(p); }
    if (plat) setTraits((v) => (v.at(-1) === t ? [...v] : [...v, t])); else tracer(traits.includes(t) ? traits : [...traits, t]);
  };
  const fin = () => { const t = enCours.current; enCours.current = null; if (t && t.length > 1) setTraits((v) => (v.includes(t) ? [...v] : [...v, t])); };
  const garder = useCallback((c: string[]) => { setParaphe(c); garderParaphe(c); setTraits([]); ecrire(c, true); }, []);
  const refaire = () => { setParaphe(null); garderParaphe(null); setTraits([]); tracer([]); };

  const moments = (n: number) => ({ className: `moment m${n}`, "data-ici": etape === n || undefined, inert: etape !== n });
  return (
    <section ref={piste} className="piste" data-etape={etape} data-heure={etape === 3 ? "nuit" : "jour"} aria-label="Présentation">
      <div className="scene">
        <div {...moments(0)}>
          <h1>Il fait le travail. Vous signez.</h1>
          <p>Montrez une tâche une seule fois, dans vos sites. Paraphe la refait sur toutes les lignes, chaque jour.</p>
          <div className="actions"><Link className="bouton" href="/montrer">Lui montrer une tâche</Link><button type="button" className="lien" onClick={() => aller(1)}>Voir comment</button></div>
        </div>
        <div {...moments(1)}><h2>Il regarde.</h2><p>Vous faites la première ligne, comme d&apos;habitude. Il retient chaque clic et chaque valeur.</p></div>
        <div {...moments(2)}><h2>Il refait.</h2><p>Toutes les autres lignes, sous vos yeux. S&apos;il manque une information, il la met de côté.</p></div>
        <div {...moments(3)}>
          <div className="signer-tete"><h2>{paraphe ? "C'est signé." : "À vous."}</h2><p>{paraphe ? "Ce paraphe vous suivra dans l'atelier." : "Signez ses limites une fois, ou chaque page. C'est vous qui choisissez."}</p></div>
          <div ref={zone} className={`signer-zone ${plat ? "plat" : ""}`} data-fait={paraphe ? "" : undefined} role="img" aria-label="Zone de signature. Sans souris, utilisez le bouton « Signer pour moi »."
            onPointerDown={debut} onPointerMove={suite} onPointerUp={fin} onPointerCancel={fin}>
            {plat && <svg className="trace vif" viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`} aria-hidden="true">{(paraphe ?? traits.map(versChemin)).map((d, i) => <path key={i} d={d} />)}</svg>}
          </div>
          <div className="actions">
            {paraphe ? <><button type="button" className="bouton" onClick={() => aller(4)}>Continuer</button><button type="button" className="lien" onClick={refaire}>Refaire</button></>
              : <><button type="button" className="bouton" disabled={!assezLong(traits)} onClick={() => garder(rentrer(traits).map(versChemin))}>C&apos;est mon paraphe</button>
                {traits.length ? <button type="button" className="lien" onClick={refaire}>Effacer</button> : <button type="button" className="lien" onClick={() => garder([...EXEMPLE_CHEMINS])}>Signer pour moi</button>}</>}
          </div>
        </div>
        <div {...moments(4)}><h2>Tout se prouve.</h2><p>Chaque accord est daté et scellé. Un seul caractère modifié se voit.</p></div>
        <div {...moments(5)}>
          <div className="fin-carte"><h2>La ville était un formulaire. La route, votre signature.</h2>
          <div className="actions"><Link className="bouton" href="/montrer">Lui montrer une tâche</Link></div></div>
        </div>
        <nav className="etapes-film" aria-label="Moments du film">
          <i aria-hidden="true" />
          {ETAPES.map((nom, i) => <button key={nom} type="button" aria-current={Math.min(4, etape) === i ? "step" : undefined} data-vu={etape >= i || undefined} onClick={() => aller(i)}>{nom}</button>)}
        </nav>
      </div>
    </section>
  );
}
