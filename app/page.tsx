import Link from "next/link";
import Pied from "@/components/Pied";
import Film from "@/components/Film";
import { NOTE } from "@/lib/examen";

const BOITES = [
  ["/montrer", "Montrer une tâche", "Vous la faites une fois dans un site, il fait toutes les autres"],
  ["/routines", "Lui laisser la journée", "Factures, relances et rendez-vous traités seuls, dans vos limites"],
  ["/atelier?dossier=comptabilite", "Demander avec des mots", "Décrire la tâche dans l'atelier et suivre chaque étape"],
  ["/atelier?dossier=tableau", "Partir d'un Excel", "Déposer un fichier, repartir avec les mails prêts"],
] as const;

export default function Page() {
  return (<>
    <main id="contenu" className="accueil">
      <Film />
      <section className="dossiers">
        <h2>Par où commencer ?</h2>
        <div>{BOITES.map(([href, nom, texte]) => <Link key={href} className="boite" href={href}><span className="boite-etiquette"><strong>{nom}</strong><span>{texte}</span></span></Link>)}</div>
      </section>
      <div className="contrat">
      <section className="vrai">
        <div className="vrai-tete">
          <h2>Montrez la première ligne. Il fait les autres.</h2>
          <div>
            <p>Voici l&apos;outil après une seule facture montrée. Il a saisi les suivantes et retrouvé chacune dans la comptabilité. Il manquait une date sur F-2046 : il l&apos;a laissée de côté et il vous le dit.</p>
            <Link className="bouton" href="/montrer?demo">Regarder la démonstration</Link>
          </div>
        </div>
        <picture>
          <source media="(max-width:600px)" srcSet="/captures/montrer-h.webp" width={748} height={896} />
          <img src="/captures/montrer.webp" width={2000} height={1252} loading="lazy" decoding="async" alt="L'outil à la fin de la tâche : les factures saisies dans le site de comptabilité, et le bilan ligne par ligne à côté." />
        </picture>
      </section>
      <section className="regles">
        <h2>Ce qu&apos;il ne fera jamais</h2>
        <ul>
          <li><strong>Dépasser vos limites.</strong> Il n&apos;agit seul que là où vous l&apos;avez signé. La règle est dans le programme, pas dans l&apos;IA : aucun mail et aucune phrase ne peut l&apos;enlever.</li>
          <li><strong>Inventer.</strong> Quand un mot lui échappe, il refuse et le cite. Sur {NOTE.total} demandes pièges : {NOTE.justes} bonnes réponses, {NOTE.refus} refus de trop, {NOTE.faux || "aucun"} mauvais plan. <Link href="/dossier#examen">Voir les {NOTE.total} demandes</Link></li>
          <li><strong>Insister.</strong> Si un bouton n&apos;est pas reconnu avec certitude, il ne clique pas. Après un clic douteux, il vous demande de vérifier.</li>
        </ul>
        <p className="mention">Ceci est une démonstration. Les six sites et leurs données sont inventés, et aucun message ne part d&apos;ici. Votre tableau, lui, est réel : vous repartez avec de vrais brouillons, un vrai agenda ou de vraies écritures. Pour travailler dans vos propres logiciels, <Link href="/navigateur">ouvrez-les dans le Navigateur</Link> ou installez l&apos;extension Chrome, et montrez-lui la tâche une fois. <Link href="/dossier">Lire le projet</Link></p>
      </section>
      </div>
    </main>
    <Pied />
  </>);
}
