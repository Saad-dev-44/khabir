import Link from "next/link";
import Film from "@/components/Film";
import { NOTE } from "@/lib/examen";

const BOITES = [
  ["/montrer", "Montrer une tâche", "Vous la faites une fois dans un site, il fait toutes les autres"],
  ["/routines", "Lui laisser la journée", "Factures, relances et rendez-vous traités seuls, dans vos limites"],
  ["/atelier?dossier=comptabilite", "Demander avec des mots", "Décrire la tâche dans l'atelier et suivre chaque étape"],
  ["/atelier?dossier=tableau", "Partir d'un Excel", "Déposer un fichier, repartir avec les mails prêts"],
] as const;

export default function Page() {
  return (
    <main id="contenu" className="accueil">
      <Film />
      <section className="dossiers">
        <h2>Par où commencer ?</h2>
        <div>{BOITES.map(([href, nom, texte]) => <Link key={href} className="boite" href={href}><span className="boite-etiquette"><strong>{nom}</strong><span>{texte}</span></span></Link>)}</div>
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
          <li><strong>Dépasser vos limites.</strong> Il n&apos;agit seul que là où vous l&apos;avez signé. La règle est dans le programme, pas dans l&apos;IA : aucun mail et aucune phrase ne peut l&apos;enlever.</li>
          <li><strong>Inventer.</strong> S&apos;il manque une date ou une adresse, la ligne est mise de côté et il vous dit pourquoi.</li>
          <li><strong>Insister.</strong> Si un bouton n&apos;est pas reconnu avec certitude, il ne clique pas. Après un clic douteux, il vous demande de vérifier.</li>
        </ul>
        <p className="mention">Ceci est une démonstration. Les six sites et leurs données sont inventés, et aucun message ne part d&apos;ici. Votre tableau, lui, est réel : vous repartez avec de vrais brouillons, un vrai agenda ou de vraies écritures. Pour travailler dans vos propres logiciels, installez l&apos;extension Chrome et montrez-lui la tâche une fois. <Link href="/dossier">Lire le projet</Link></p>
      </section>
      </div>
    </main>
  );
}
