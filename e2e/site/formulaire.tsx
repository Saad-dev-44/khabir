import { useState } from "react";
import { createRoot } from "react-dom/client";

/** Un formulaire comme on en trouve partout : champs contrôlés par React, bouton éteint tant qu'il manque quelque chose, tout s'affiche en retard. */
function Formulaire() {
  const [v, setV] = useState({ client: "", montant: "", date: "", type: "" });
  const [vu, setVu] = useState(false);
  setTimeout(() => setVu(true), 300);
  if (!vu) return <p>Chargement…</p>;
  const pret = v.client && v.montant && v.date && v.type;
  return (
    <form method="post" action="/nouveau">
      <input name="client" placeholder="Nom du client" value={v.client} onChange={(e) => setV({ ...v, client: e.target.value })} />
      <label>Montant<input name="montant" type="number" step="0.01" value={v.montant} onChange={(e) => setV({ ...v, montant: e.target.value })} /></label>
      <label>Payable le<input name="date" type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></label>
      <label>Type<select name="type" value={v.type} onChange={(e) => setV({ ...v, type: e.target.value })}><option value="">Choisir</option><option value="s">Service</option><option value="m">Matériel</option></select></label>
      <button disabled={!pret}>Créer la fiche</button>
    </form>
  );
}
createRoot(document.getElementById("app")!).render(<Formulaire />);
