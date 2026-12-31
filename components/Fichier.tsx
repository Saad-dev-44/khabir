"use client";

import { useEffect, useRef, useState } from "react";
import { DESTINATIONS, type IdDestination, destination } from "@/lib/catalogue";
import { estExcel, lireExcel } from "@/lib/excel";
import { EXEMPLE_TABLEAU, LIGNES_MAX, type Tableau, decoder, lireFichier, proposerChamps, recetteFichier } from "@/lib/fichier";
import { type Recette, verifierRecette } from "@/lib/recette";

const FAIRE: Record<IdDestination, string> = {
  messagerie: "Écrire un e-mail par ligne", agenda: "Créer un rendez-vous par ligne", compta: "Saisir une écriture par ligne",
};
const OCTETS_MAX = 2_000_000;

export default function Fichier({ adopter }: { adopter: (t: Tableau, r: Recette) => string | null }) {
  const [texte, setTexte] = useState("");
  const [tableau, setTableau] = useState<Tableau | null>(null);
  const [cible, setCible] = useState<IdDestination>("messagerie");
  const [champs, setChamps] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  const [survol, setSurvol] = useState(false);
  const titre = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titre.current?.focus({ preventScroll: true }); }, [tableau]);

  const lire = (t: string) => {
    try {
      const lu = lireFichier(t);
      setTableau(lu); setCible("messagerie"); setChamps(proposerChamps(lu, "messagerie")); setErreur(null);
    } catch (e) { setTableau(null); setErreur((e as Error).message); }
  };
  const ouvrir = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > OCTETS_MAX) { setErreur("Ce fichier dépasse 2 Mo. Gardez seulement les lignes utiles."); return; }
    try {
      const octets = await f.arrayBuffer();
      const t = estExcel(octets) ? await lireExcel(octets) : decoder(octets);
      setTexte(t); lire(t);
    } catch (x) { setErreur((x as Error).message); }
  };
  const preparer = () => {
    const r = recetteFichier(tableau!, cible, champs);
    const vides = destination(cible).champs.filter((c) => !(champs[c.id] ?? "").trim());
    if (vides.length) { setErreur(`Il reste à remplir : ${vides.map((c) => c.libelle).join(", ")}.`); return; }
    setErreur(verifierRecette(r)[0] ?? adopter(tableau!, r));
  };

  if (!tableau) {
    return (
      <div className={`apport ${survol ? "survol" : ""}`} onDragOver={(e) => { e.preventDefault(); setSurvol(true); }} onDragLeave={() => setSurvol(false)}
        onDrop={(e) => { e.preventDefault(); setSurvol(false); void ouvrir(e.dataTransfer.files[0]); }}>
        <h3 ref={titre} tabIndex={-1}>Donnez-lui votre tableau</h3>
        <p>Ouvrez ou déposez un fichier Excel ou CSV, ou collez vos lignes avec leurs titres. Tout reste dans cet onglet et disparaît quand vous le fermez.</p>
        <label className="lecteur" htmlFor="collage">Votre tableau</label>
        <textarea id="collage" rows={7} value={texte} onChange={(e) => setTexte(e.target.value)} spellCheck={false} placeholder={"Client\tE-mail\tMontant"} />
        {erreur && <p className="erreur-texte" role="alert">{erreur}</p>}
        <div className="apport-actions">
          <button type="button" className="encre" disabled={!texte.trim()} onClick={() => lire(texte)}>Lire ce tableau</button>
          <label className="apport-fichier">Ouvrir un fichier<input className="lecteur" type="file" accept=".xlsx,.csv,.txt,.tsv" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void ouvrir(f); }} /></label>
          <button type="button" className="lien" onClick={() => { setTexte(EXEMPLE_TABLEAU); lire(EXEMPLE_TABLEAU); }}>Essayer avec un exemple</button>
        </div>
      </div>
    );
  }

  const colonnes = tableau.source.colonnes;
  return (
    <div className="apport">
      <h3 ref={titre} tabIndex={-1}>Que faire de chaque ligne ?</h3>
      <p>{tableau.lignes.length} lignes et {colonnes.length} colonnes lues.
        {tableau.coupees > 0 && ` Cette démonstration s'arrête à ${LIGNES_MAX} lignes : les ${tableau.coupees} dernières sont laissées de côté.`} Vérifiez ce que j&apos;ai deviné.</p>
      <fieldset className="apport-choix">
        <legend className="lecteur">Action</legend>
        {(Object.keys(FAIRE) as IdDestination[]).map((d) => (
          <label key={d}><input type="radio" name="cible" checked={cible === d} onChange={() => { setCible(d); setChamps(proposerChamps(tableau, d)); setErreur(null); }} />{FAIRE[d]}</label>
        ))}
      </fieldset>
      <div className="apport-champs">
        {DESTINATIONS[cible].champs.map((c) => {
          const valeur = champs[c.id] ?? "";
          const poser = (v: string) => setChamps({ ...champs, [c.id]: v });
          if ("long" in c) return <label key={c.id} className="large">{c.libelle}<textarea rows={11} maxLength={2000} value={valeur} onChange={(e) => poser(e.target.value)} /></label>;
          if (c.id === "objet") return <label key={c.id}>{c.libelle}<input type="text" maxLength={300} value={valeur} onChange={(e) => poser(e.target.value)} /></label>;
          return (
            <label key={c.id}>{c.libelle}
              <select value={valeur} onChange={(e) => poser(e.target.value)}>
                <option value="">Choisir une colonne</option>
                {colonnes.map((k) => <option key={k.id} value={`{{${k.id}}}`}>{k.libelle}</option>)}
              </select>
            </label>
          );
        })}
      </div>
      {cible !== "compta" && <p className="apport-aide">Pour reprendre une colonne dans un texte, écrivez {colonnes.slice(0, 5).map((c) => `{{${c.id}}}`).join(", ")}.</p>}
      {erreur && <p className="erreur-texte" role="alert">{erreur}</p>}
      <div className="apport-actions">
        <button type="button" className="encre" onClick={preparer}>Préparer le plan</button>
        <button type="button" className="lien" onClick={() => { setTableau(null); setErreur(null); }}>Changer de tableau</button>
      </div>
    </div>
  );
}
