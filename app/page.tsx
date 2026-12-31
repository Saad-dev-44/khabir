import Atelier from "@/components/Atelier";
import Gains from "@/components/Gains";

export default function Page() {
  return (
    <>
      <a className="evitement" href="#atelier">Aller à l&apos;atelier</a>
      <header className="entete">
        <span className="marque">Khabir</span>
        <nav aria-label="Sections">
          <a href="#atelier">Atelier</a>
          <a href="#gains">Ce que ça rapporte</a>
          <a href="#limites">Limites</a>
        </nav>
      </header>
      <main>
        <section className="ouverture">
          <h1>Dites la tâche. Khabir la fait, vous signez.</h1>
          <p>
            Il ouvre vos sites, lit les tableaux et remplit les formulaires sous vos yeux.
            Avant chaque envoi, il s&apos;arrête et attend votre accord.
          </p>
        </section>
        <Atelier />
        <Gains />
        <section id="limites" className="limites">
          <h2>Ce qu&apos;il faut savoir</h2>
          <dl>
            <div><dt>Les sites sont des sites d&apos;entraînement</dt>
              <dd>Les six sites, les sociétés, les personnes et les montants sont inventés. Rien n&apos;est envoyé pour de vrai. Les clics et la saisie, eux, sont réels : essayez de modifier un formulaire pendant que Khabir attend votre accord.</dd></div>
            <div><dt>L&apos;IA prépare, le code contrôle</dt>
              <dd>L&apos;assistant choisit seulement quoi lire, quoi garder et quoi remplir, dans une liste fermée. La demande de signature est ajoutée par le programme : aucune phrase dans le chat ne peut l&apos;enlever.</dd></div>
            <div><dt>Le doute arrête tout</dt>
              <dd>S&apos;il manque une information, la ligne est mise de côté. Si un bouton n&apos;est pas reconnu avec certitude, Khabir ne clique pas. S&apos;il a cliqué sans retrouver le résultat, il vous demande de vérifier et ne recommence pas.</dd></div>
            <div><dt>Pour vos propres sites</dt>
              <dd>Il faut décrire chaque site une fois, et faire tourner Khabir dans un navigateur relié à vos comptes. Cette démonstration ne le fait pas encore.</dd></div>
          </dl>
        </section>
      </main>
    </>
  );
}
