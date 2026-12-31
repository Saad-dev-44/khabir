"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES = [["/montrer", "Montrer"], ["/routines", "Routines"], ["/atelier", "Atelier"], ["/gains", "Gains"], ["/verifier", "Vérifier"], ["/dossier", "Projet"]] as const;

/** Une feuille posée en haut de l'écran ; la plume souligne la page ouverte. */
export default function Entete() {
  const ici = usePathname();
  return (
    <header className="entete"><div>
      <Link href="/" className="marque" aria-current={ici === "/" ? "page" : undefined}>Paraphe</Link>
      <nav aria-label="Pages">
        {PAGES.map(([href, nom]) => <Link key={href} href={href} className={`onglet ${href === "/gains" || href === "/verifier" ? "second" : ""}`} aria-current={ici === href ? "page" : undefined}>{nom}<svg viewBox="0 0 100 9" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d="M2 6C20 2 34 7 52 4s30 2 46-1" /></svg></Link>)}
      </nav>
    </div></header>
  );
}
