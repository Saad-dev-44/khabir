import Link from "next/link";

export default function Introuvable() {
  return (
    <main id="contenu" className="perdu" data-heure="jour"><div>
      <h1>Cette page n&apos;est pas dans le dossier.</h1>
      <p>L&apos;adresse a peut-être changé, ou elle est mal recopiée.</p>
      <div className="actions"><Link className="bouton" href="/">Revenir à l&apos;accueil</Link><Link className="lien" href="/montrer">Montrer une tâche</Link></div>
    </div></main>
  );
}
