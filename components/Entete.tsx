"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES = [["/montrer", "Montrer"], ["/routines", "Routines"], ["/atelier", "Atelier"], ["/gains", "Gains"], ["/verifier", "Vérifier"], ["/dossier", "Projet"]] as const;

/** Une feuille posée en haut de l'écran ; la plume souligne la page ouverte. */
export default function Entete() {
  const ici = usePathname();
  return (
    <header className="entete"><div>
      <Link href="/" className="marque" aria-current={ici === "/" ? "page" : undefined}><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#1624d8" /><path d="M8 25C10 16 13 8 16.6 7c5-1 6 6 1 9-3 2-7 2-8 1 5 0 7 5 9.6 5 2 0 3.6-2 5.4-4" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>Paraphe</Link>
      <nav aria-label="Pages">
        {PAGES.map(([href, nom]) => <Link key={href} href={href} className={`onglet ${href === "/gains" || href === "/verifier" ? "second" : ""}`} aria-current={ici === href ? "page" : undefined}>{nom}<svg viewBox="0 0 100 9" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d="M2 6C20 2 34 7 52 4s30 2 46-1" /></svg></Link>)}
      </nav>
    </div></header>
  );
}
