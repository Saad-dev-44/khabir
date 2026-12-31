import Experience from "@/components/Experience";
import Gains from "@/components/Gains";

export default function Page() {
  return (
    <>
      <a className="evitement" href="#atelier">Aller à la démonstration</a>
      <main>
        <Experience />
        <Gains />
        <section className="regles">
          <h2>Ce qu&apos;il ne fera jamais</h2>
          <ul>
            <li><strong>Envoyer sans vous.</strong> La demande de signature est dans le programme, pas dans l&apos;IA. Aucune phrase dans le chat ne peut l&apos;enlever.</li>
            <li><strong>Inventer.</strong> S&apos;il manque une date ou une adresse, la ligne est mise de côté et il vous dit pourquoi.</li>
            <li><strong>Insister.</strong> Si un bouton n&apos;est pas reconnu avec certitude, il ne clique pas. Après un clic douteux, il vous demande de vérifier.</li>
          </ul>
          <p className="mention">Ceci est une démonstration. Les six sites, les sociétés, les personnes et les montants sont inventés, et rien n&apos;est envoyé pour de vrai. Pour travailler dans vos propres logiciels, il faut encore décrire chaque site et relier un navigateur à vos comptes.</p>
        </section>
      </main>
    </>
  );
}
