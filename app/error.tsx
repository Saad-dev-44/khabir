"use client";

export default function Panne({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="contenu" className="perdu" data-heure="jour"><div>
      <h1>Cette page s&apos;est arrêtée.</h1>
      <p>Rien n&apos;a été envoyé. Vous pouvez la relancer : ce que vous aviez apporté sera à redonner.</p>
      <div className="actions"><button type="button" className="encre" onClick={reset}>Relancer la page</button></div>
    </div></main>
  );
}
