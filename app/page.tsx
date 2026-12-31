import Link from "next/link";
import Film from "@/components/Film";
import { NOTE } from "@/lib/examen";

const BOITES = [
  ["comptabilite", "Comptabilité", "Saisir les factures de plus de 500 €"],
  ["batiment", "Bâtiment", "Relancer les devis sans réponse depuis 10 jours"],
  ["recrutement", "Recrutement", "Planifier les entretiens des candidats présélectionnés"],
  ["tableau", "Votre tableau", "Déposer un fichier Excel, repartir avec les mails prêts"],
] as const;

export default function Page() {
  return (
    <main id="contenu" className="accueil">
      <Film />
      <section className="dossiers">
        <h2>Prenez un dossier.</h2>
        <div>{BOITES.map(([id, nom, texte]) => <Link key={id} className="boite" href={`/atelier?dossier=${id}`}><span className="boite-etiquette"><strong>{nom}</strong><span>{texte}</span></span></Link>)}</div>
      </section>
      <div className="contrat">
      <section className="fiable">
        <p className="fiable-nombre">{NOTE.faux}</p>
        <div>
          <h2>mauvais plan sur {NOTE.total} demandes pièges</h2>
          <p>Quand un mot lui échappe, il ne devine pas : il refuse et cite ce mot. Il a donné {NOTE.justes} bonnes réponses et {NOTE.refus} refus de trop.</p>
          <Link href="/dossier#examen">Voir les {NOTE.total} demandes</Link>
        </div>
      </section>
      <section className="regles">
        <h2>Ce qu&apos;il ne fera jamais</h2>
        <ul>
          <li><strong>Envoyer sans vous.</strong> La demande de signature est dans le programme, pas dans l&apos;IA. Aucune phrase dans le chat ne peut l&apos;enlever.</li>
          <li><strong>Inventer.</strong> S&apos;il manque une date ou une adresse, la ligne est mise de côté et il vous dit pourquoi.</li>
          <li><strong>Insister.</strong> Si un bouton n&apos;est pas reconnu avec certitude, il ne clique pas. Après un clic douteux, il vous demande de vérifier.</li>
        </ul>
        <p className="mention">Ceci est une démonstration. Les six sites et leurs données sont inventés, et aucun message ne part d&apos;ici. Votre tableau, lui, est réel : vous repartez avec de vrais brouillons, un vrai agenda ou de vraies écritures. Pour travailler directement dans vos logiciels, il faut décrire chaque site et relier vos comptes. <Link href="/dossier">Lire le projet</Link></p>
      </section>
      </div>
    </main>
  );
}
