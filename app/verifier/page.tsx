import type { Metadata } from "next";
import Link from "next/link";
import Verifier from "@/components/Verifier";

export const metadata: Metadata = { title: "Vérifier un procès-verbal, Paraphe", description: "Savoir si un procès-verbal Paraphe a été modifié depuis son sceau." };

export default function Page() {
  return (
    <main className="cadrage">
      <header><Link className="marque" href="/">Paraphe</Link></header>
      <article>
        <h1>Vérifier un procès-verbal</h1>
        <p className="chapeau">Déposez le fichier .json reçu après un passage. Vous saurez s&apos;il a été modifié. Son contenu reste dans votre navigateur : seule son empreinte est comparée au sceau du serveur.</p>
        <Verifier />
      </article>
    </main>
  );
}
