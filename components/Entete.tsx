"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES = [["/atelier", "Atelier"], ["/gains", "Gains"], ["/verifier", "Vérifier"], ["/dossier", "Projet"]] as const;

/** Les onglets du parapheur : celui de la page ouverte se fond dans sa feuille. */
export default function Entete() {
  const ici = usePathname();
  return (
    <header className="entete">
      <Link href="/" className="marque" aria-current={ici === "/" ? "page" : undefined}>Paraphe</Link>
      <nav aria-label="Pages">
        {PAGES.map(([href, nom]) => <Link key={href} href={href} className="onglet" aria-current={ici === href ? "page" : undefined}>{nom}</Link>)}
      </nav>
    </header>
  );
}
