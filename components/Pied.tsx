import Link from "next/link";

const COLONNES = [
  ["Automatiser", [["/montrer", "Montrer une tâche"], ["/navigateur", "Ouvrir un vrai site"], ["/routines", "Lui laisser la journée"], ["/atelier", "Demander avec des mots"], ["/extension/paraphe-extension.zip", "Télécharger l'extension Chrome"]]],
  ["Décider", [["/gains", "Calculer les gains"], ["/verifier", "Vérifier un procès-verbal"], ["/dossier", "Lire le projet"]]],
] as const;

export default function Pied() {
  return (
    <footer className="pied">
      <div>
        <Link href="/" className="marque"><svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="7" fill="#1624d8" /><path d="M8 25C10 16 13 8 16.6 7c5-1 6 6 1 9-3 2-7 2-8 1 5 0 7 5 9.6 5 2 0 3.6-2 5.4-4" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>Paraphe</Link>
        <p>Il fait le travail, vous signez. Ceci est une démonstration : les sociétés, les personnes et les montants affichés sont inventés.</p>
      </div>
      {COLONNES.map(([titre, liens]) => (
        <nav key={titre} aria-label={titre}><h2>{titre}</h2><ul>{liens.map(([href, nom]) => <li key={href}>{href.endsWith(".zip") ? <a href={href} download>{nom}</a> : <Link href={href}>{nom}</Link>}</li>)}</ul></nav>
      ))}
    </footer>
  );
}
