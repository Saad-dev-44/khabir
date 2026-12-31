/// <reference path="./chrome.d.ts" />
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import Carnet, { type Depart } from "../components/Carnet";
import { versCsv } from "../lib/csv";
import { estExcel, lireExcel } from "../lib/excel";
import { decoder, lireFichier } from "../lib/fichier";
import type { TableauLu } from "../lib/gestes/page";
import { telecharger } from "../lib/sorties";
import { EXEMPLE_CHEMINS } from "../lib/trace";
import { armoire } from "./armoire";
import { Onglet, autoriser } from "./onglet";

const faire = new URLSearchParams(location.search).get("faire");
const onglet = new Onglet(!faire);
const actif = async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true })).find((t) => !t.url?.startsWith("chrome-extension:"));
const dire = (e: unknown) => (e instanceof Error ? e.message : String(e));

function Accueil({ commencer }: { commencer: (d: Depart) => Promise<void> }) {
  const [vus, setVus] = useState<TableauLu[]>([]);
  const [tableau, setTableau] = useState<{ t: TableauLu; page: string | null } | null>(null);
  const [adresse, setAdresse] = useState("");
  const [page, setPage] = useState("");
  const [collage, setCollage] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => {
    const suivre = () => { void actif().then((t) => { if (t?.url?.startsWith("http")) setAdresse(t.url); }); };
    suivre();
    chrome.tabs.onActivated.addListener(suivre); chrome.tabs.onUpdated.addListener(suivre);
    return () => { chrome.tabs.onActivated.removeListener(suivre); chrome.tabs.onUpdated.removeListener(suivre); };
  }, []);
  const essayer = async (f: () => Promise<void>) => { setErreur(null); try { await f(); } catch (e) { setErreur(dire(e)); } };
  const lirePage = () => essayer(async () => {
    if (!adresse) throw new Error("Ouvrez la page du tableau, puis cliquez de nouveau sur l'icône Paraphe en haut de Chrome.");
    await autoriser(adresse);
    onglet.id = (await actif())!.id!;
    const t = await onglet.tableaux();
    if (!t.length) throw new Error("Je ne vois pas de tableau sur cette page. Copiez-le ici, ou ouvrez un fichier.");
    setPage(adresse); setVus(t); setTableau({ t: t.reduce((a, b) => (b.lignes.length > a.lignes.length ? b : a)), page: adresse });
  });
  const apporter = (texte: string) => essayer(async () => {
    const f = lireFichier(texte);
    setVus([]); setTableau({ page: null, t: { titre: "Mon tableau", colonnes: f.source.colonnes.map((c) => c.libelle), lignes: f.lignes.map((l) => f.source.colonnes.map((c) => l[c.id] ?? "")) } });
  });
  const partir = () => essayer(async () => {
    const url = /^https?:\/\//.test(adresse) ? adresse : `https://${adresse}`;
    await autoriser(url);
    const t = await actif();
    onglet.id = t?.url && new URL(t.url).origin === new URL(url).origin ? t.id! : -1;
    await commencer({ tableau: tableau!.t, source: tableau!.page ? { page: tableau!.page, titre: tableau!.t.titre } : null, depart: url });
  });
  return (
    <>
      <h2>Montrez-lui une fois.</h2>
      <p className="carnet-aide">Donnez-lui une liste et un site. Vous faites la première ligne, il fait les autres.</p>
      <section className="depart">
        <h3>La liste</h3>
        {tableau && <p className="lus"><strong>{tableau.t.titre}</strong> : {tableau.t.lignes.length} lignes, avec {tableau.t.colonnes.slice(0, 5).join(", ")}.</p>}
        {vus.length > 1 && <label>Un autre tableau de la page<select value={vus.indexOf(tableau!.t)} onChange={(e) => setTableau({ t: vus[Number(e.target.value)]!, page })}>{vus.map((v, i) => <option key={i} value={i}>{v.titre} ({v.lignes.length} lignes)</option>)}</select></label>}
        <div className="actions"><button type="button" className={tableau ? "" : "encre"} onClick={() => void lirePage()}>Lire le tableau de cette page</button></div>
        <details className="apporter"><summary>Ou un fichier Excel</summary>
          <label htmlFor="collage">Collez vos lignes avec leurs titres.</label>
          <textarea id="collage" rows={4} spellCheck={false} value={collage} onChange={(e) => setCollage(e.target.value)} />
          <div className="actions"><button type="button" disabled={!collage.trim()} onClick={() => void apporter(collage)}>Utiliser ces lignes</button>
            <label className="apport-fichier">Ouvrir un fichier<input className="lecteur" type="file" accept=".xlsx,.csv,.txt,.tsv" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void essayer(async () => { const o = await f.arrayBuffer(); await apporter(estExcel(o) ? await lireExcel(o) : decoder(o)); }); }} /></label></div>
        </details>
      </section>
      {tableau && (
        <section className="depart">
          <h3>Le site où saisir</h3>
          <label>Ouvrez la page du formulaire, ou collez son adresse.<input type="url" value={adresse} placeholder="https://" onChange={(e) => setAdresse(e.target.value)} /></label>
          <button type="button" className="encre" disabled={!adresse.trim()} onClick={() => void partir()}>Commencer</button>
        </section>
      )}
      {erreur && <p className="erreur-texte" role="alert">{erreur}</p>}
    </>
  );
}

function Panneau() {
  return <Carnet terrain={onglet} armoire={armoire} paraphe={EXEMPLE_CHEMINS} heures auto={faire ?? undefined}
    accueil={({ commencer, gardees, erreur }) => <>{faire ? <h2>Tâche du jour</h2> : <Accueil commencer={commencer} />}{erreur}{gardees}</>}
    apres={(f) => <button type="button" onClick={() => telecharger({ nom: "compte-rendu-paraphe.csv", type: "text/csv;charset=utf-8", contenu: versCsv([["Ligne", "État", "Détail", "Accord"], ...f.constat.lignes.map((l) => [l.nom, l.etat, l.detail, l.accord?.heure ?? ""])]) })}>Télécharger le compte rendu</button>} />;
}
createRoot(document.getElementById("racine")!).render(<Panneau />);
