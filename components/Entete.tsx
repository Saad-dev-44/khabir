"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const PAGES = [
  ["/montrer", "Montrer", "Une tâche faite une fois, il la refait"], ["/navigateur", "Navigateur", "Un vrai site ouvert ici, et vos flows"], ["/routines", "Routines", "Factures, devis et rendez-vous de la journée"],
  ["/atelier", "Atelier", "Demander avec des mots, ou depuis un Excel"], ["/gains", "Gains", "Combien d'heures, combien d'euros"],
  ["/verifier", "Vérifier", "Savoir si une preuve a été modifiée"], ["/dossier", "Projet", "Quatre semaines pour le mettre en place"],
] as const;

/** Une feuille posée en haut de l'écran ; la plume souligne la page ouverte. Sur un téléphone, la feuille se déplie. */
export default function Entete() {
  const ici = usePathname();
  const [ouvert, setOuvert] = useState(false);
  const tete = useRef<HTMLElement>(null), bouton = useRef<HTMLButtonElement>(null);
  useEffect(() => setOuvert(false), [ici]);
  useEffect(() => {
    if (!ouvert) return;
    const touche = (e: KeyboardEvent) => { if (e.key === "Escape") { setOuvert(false); bouton.current?.focus(); } };
    const dehors = (e: PointerEvent) => { if (!tete.current?.contains(e.target as Node)) setOuvert(false); };
    addEventListener("keydown", touche); addEventListener("pointerdown", dehors);
    return () => { removeEventListener("keydown", touche); removeEventListener("pointerdown", dehors); };
  }, [ouvert]);
  return (
    <header className="entete" ref={tete} data-ouvert={ouvert || undefined}><div>
      <Link href="/" className="marque" aria-current={ici === "/" ? "page" : undefined}><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#1624d8" /><path d="M8 25C10 16 13 8 16.6 7c5-1 6 6 1 9-3 2-7 2-8 1 5 0 7 5 9.6 5 2 0 3.6-2 5.4-4" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>Paraphe</Link>
      <button type="button" ref={bouton} className="menu-bouton" aria-expanded={ouvert} aria-controls="menu" onClick={() => setOuvert(!ouvert)}>{ouvert ? "Fermer" : "Menu"}</button>
      <nav id="menu" aria-label="Pages">
        {PAGES.map(([href, nom, texte]) => <Link key={href} href={href} className="onglet" aria-current={ici === href ? "page" : undefined} onClick={() => setOuvert(false)}><b>{nom}<svg viewBox="0 0 100 9" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d="M2 6C20 2 34 7 52 4s30 2 46-1" /></svg></b><small>{texte}</small></Link>)}
      </nav>
    </div></header>
  );
}
