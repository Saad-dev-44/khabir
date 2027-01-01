"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Cadre } from "@/lib/gestes/cadre";
import type { Repere, TableauLu } from "@/lib/gestes/page";
import type { Rangee } from "@/lib/gestes/tache";
import { type Armoire, type Gardee, lireGardee } from "@/lib/gestes/gardee";
import { estExcel, lireExcel } from "@/lib/excel";
import { decoder, lireFichier } from "@/lib/fichier";
import { lireParaphe } from "@/lib/memoire";
import { demander, ecrire, voeu } from "@/lib/monde/etat";
import { type ProcesVerbal, sceller } from "@/lib/proces-verbal";
import { EXEMPLE_CHEMINS } from "@/lib/trace";
import Carnet, { type Depart } from "./Carnet";
import FeuilleProcesVerbal from "./ProcesVerbal";

const page = (app: string) => `/bac/index.html?app=${app}`;
type Demo = { source: string; cible: string; nom: string; texte: string; gestes: [string, (r: Rangee) => string][]; bouton: string };
const CHOIX: Record<string, Demo> = {
  factures: { source: "fournisseurs", cible: "compta", nom: "Saisir des factures", texte: "Du portail fournisseurs à la comptabilité", bouton: "Enregistrer l'écriture",
    gestes: [["Numéro de facture", (r) => r["Numéro"]!], ["Nom du fournisseur", (r) => r["Fournisseur"]!], ["Montant TTC", (r) => r["Montant TTC"]!], ["Date d'échéance", (r) => r["Échéance"]!]] },
  devis: { source: "devis", cible: "messagerie", nom: "Relancer des devis", texte: "Du suivi des devis à la messagerie", bouton: "Envoyer le message",
    gestes: [["Destinataire", (r) => r["E-mail"]!], ["Objet du message", (r) => `Votre devis ${r["Devis"]}`], ["Texte du message", (r) => `Bonjour,\n\nAvez-vous pu regarder notre devis ${r["Devis"]} pour ${r["Client"]} ?\n\nCordialement,`]] },
  candidats: { source: "candidatures", cible: "agenda", nom: "Planifier des entretiens", texte: "Des candidatures à l'agenda", bouton: "Créer le rendez-vous",
    gestes: [["Personne reçue", (r) => r["Candidat"]!], ["Date du rendez-vous", (r) => r["Date proposée"]!], ["Heure de début", (r) => r["Heure proposée"]!], ["Objet du rendez-vous", (r) => `Entretien ${r["Poste"]}`]] },
};
const CLE = "paraphe.taches";
const lireTaches = (): Gardee[] => { try { return (JSON.parse(localStorage.getItem(CLE) ?? "[]") as unknown[]).flatMap((x) => lireGardee(x) ?? []); } catch { return []; } };
const armoire: Armoire = {
  lire: async () => lireTaches(),
  ranger: async (g) => { try { localStorage.setItem(CLE, JSON.stringify([g, ...lireTaches().filter((x) => x.id !== g.id)].slice(0, 20))); } catch { /* sans stockage, la tâche vit le temps de la page */ } },
  enlever: async (id) => { try { localStorage.setItem(CLE, JSON.stringify(lireTaches().filter((x) => x.id !== id))); } catch { /* idem */ } },
};
const poser = (cle: string, v: unknown) => { try { sessionStorage.setItem(cle, JSON.stringify(v)); } catch { /* stockage refusé */ } };
const enTableau = (t: ReturnType<typeof lireFichier>): TableauLu => ({ titre: "Votre tableau", colonnes: t.source.colonnes.map((c) => c.libelle), lignes: t.lignes.map((l) => t.source.colonnes.map((c) => l[c.id] ?? "")) });

export default function Montrer() {
  const cadre = useRef<HTMLIFrameElement>(null);
  const [terrain, setTerrain] = useState<Cadre | null>(null);
  const [paraphe, setParaphe] = useState<readonly string[]>(EXEMPLE_CHEMINS);
  const [site, setSite] = useState("");
  const [volet, setVolet] = useState<"site" | "ailleurs" | "pv">("site");
  const [pv, setPv] = useState<ProcesVerbal | null>(null);
  const [choix, setChoix] = useState<Demo | null>(null);
  const [refonte, setRefonte] = useState(false);
  const [demain, setDemain] = useState(false);
  const [collage, setCollage] = useState("");
  const [souci, setSouci] = useState<string | null>(null);
  const [visite, setVisite] = useState(false);
  const [vue, setVue] = useState<"carnet" | "site">("carnet");

  const lanceur = useRef<(() => void) | null>(null);
  // « /montrer?demo » : la démonstration part toute seule.
  useEffect(() => { if (terrain && new URLSearchParams(location.search).has("demo")) { history.replaceState(null, "", "/montrer"); lanceur.current?.(); } }, [terrain]);
  useEffect(() => {
    for (const c of ["paraphe.relooke", "paraphe.demain"]) poser(c, false);
    try { sessionStorage.removeItem("paraphe.fichier"); } catch { /* idem */ }
    const p = lireParaphe() ?? EXEMPLE_CHEMINS;
    setParaphe(p); ecrire(p, false);
    const c = new Cadre(cadre.current!);
    void c.ouvrir(page("compta")).catch(() => {}).then(() => setTerrain(c));
  }, []);

  const choisir = async (d: Demo, commencer: (d: Depart) => Promise<void>) => {
    setChoix(d); setVolet("site"); setPv(null);
    await terrain!.ouvrir(page(d.source));
    const [t] = await terrain!.tableaux();
    await commencer({ tableau: { ...t!, titre: d.nom }, source: { page: page(d.source), titre: t!.titre }, depart: page(d.cible) });
  };
  const apporter = async (texte: string, cible: string, commencer: (d: Depart) => Promise<void>) => {
    try { const t = enTableau(lireFichier(texte)); setSouci(null); setChoix(null); setVolet("site"); setPv(null); await commencer({ tableau: t, source: null, depart: page(cible) }); } catch (e) { setSouci((e as Error).message); }
  };
  const pourMoi = async (d: Demo, r: Rangee) => {
    const viser = (genre: Repere["genre"], libelle: string): Repere => ({ genre, libelle, id: "", nom: "", chemin: "", rang: 0, ligne: "" });
    const rythme = matchMedia("(prefers-reduced-motion: reduce)").matches ? 40 : 420;
    for (const [champ, v] of d.gestes) await terrain!.faire({ type: "ecrire", repere: viser("champ", champ), valeur: v(r) }, { rythme });
    await terrain!.faire({ type: "cliquer", repere: viser("bouton", d.bouton), valeur: "" }, { rythme });
  };
  const [cible, setCible] = useState("compta");
  const importer = async (f: File | undefined, commencer: (d: Depart) => Promise<void>) => {
    if (!f) return;
    try { const o = await f.arrayBuffer(); await apporter(estExcel(o) ? await lireExcel(o) : decoder(o), cible, commencer); } catch (e) { setSouci((e as Error).message); }
  };

  return (
    <main id="contenu" className="montrer" data-heure="nuit" data-vue={vue}>
      <h1 className="lecteur">Montrer une tâche à Paraphe</h1>
      {visite && <p className="visite" role="status">Démonstration en cours<button type="button" onClick={() => setVisite(false)}>Reprendre la main</button></p>}
      <div className="bascule" role="group" aria-label="Affichage"><button type="button" aria-pressed={vue === "carnet"} onClick={() => setVue("carnet")}>Consignes</button><button type="button" aria-pressed={vue === "site"} onClick={() => setVue("site")}>Site</button></div>
      <section className="plan" aria-label="Le site">
        <div className="toile">
          <div className="navigateur" inert={volet !== "site"}>
            <p className="adresse"><span className="lecteur">Site affiché : </span>{site}</p>
            <iframe ref={cadre} title="Site où montrer la tâche" onLoad={() => setSite(cadre.current?.contentDocument?.title ?? "")} />
          </div>
          {volet === "ailleurs" && <Ailleurs fermer={() => { setVolet("site"); setVue("carnet"); }} />}
          {volet === "pv" && pv && <div className="volet bureau"><button type="button" className="retour" onClick={() => { setVolet("site"); setVue("carnet"); }}>Revenir au site</button><FeuilleProcesVerbal pv={pv} /></div>}
        </div>
      </section>
      <section className="carnet-colonne" aria-label="Le carnet">
        {terrain ? <Carnet terrain={terrain} armoire={armoire} paraphe={paraphe} visite={visite}
          enPhase={(p) => { if (p !== "fini") setVolet("site"); if (p === "montre") setVue("site"); if (p !== "montre") setVue("carnet"); if (p === "accueil") setVisite(false); }}
          montrerPourMoi={choix ? (r) => pourMoi(choix, r) : undefined}
          surSigne={() => demander({ coups: voeu.coups + 1 })}
          surFini={(f) => { demander({ faites: voeu.faites + 1 }); setPv({ constat: f.constat, sceau: null }); void sceller(f.constat).then((sceau) => setPv((v) => (v?.constat === f.constat ? { constat: f.constat, sceau } : v))); }}
          apres={(f, reprendre) => <>
            {visite && !demain && <Ensuite faire={() => { setDemain(true); poser("paraphe.demain", true); reprendre({ ...f.gardee, seul: true }); }} />}
            {visite && demain && <Ensuite faire={() => setVisite(false)} />}
            {f.gardee.tache.source && !demain && (
              <div className="demain"><h3>Et demain ?</h3><p>De nouvelles lignes arrivent dans le tableau. Il les trouve et les fait, sans refaire les anciennes.</p>
                <button type="button" className="encre" onClick={() => { setDemain(true); poser("paraphe.demain", true); reprendre({ ...f.gardee, seul: true }); }}>Passer à demain matin</button></div>
            )}
            <ul className="suites">
              <li><button type="button" onClick={() => { setVolet("pv"); setVue("site"); }}>Voir le procès-verbal</button></li>
              <li><button type="button" onClick={() => { setVolet("ailleurs"); setVue("site"); }}>Le faire sur mes vrais sites</button></li>
            </ul>
          </>}
          accueil={({ commencer, gardees, erreur }) => { lanceur.current = () => { setVisite(true); void choisir(CHOIX.factures!, commencer); }; return <>
            <h2>Montrez-lui une fois.</h2>
            <p className="carnet-aide">Faites la tâche sur une ligne, comme d&apos;habitude. Il regarde, il comprend, et il fait toutes les autres.</p>
            <button type="button" className="encre" onClick={() => lanceur.current?.()}>Regarder la démonstration</button>
            <h3>Ou essayez vous-même</h3>
            <div className="choix">
              {Object.entries(CHOIX).map(([id, d]) => <button key={id} type="button" className="boite" onClick={() => void choisir(d, commencer)}><span className="boite-etiquette"><strong>{d.nom}</strong><span>{d.texte}</span></span></button>)}
              <button type="button" className="boite" onClick={() => { setVolet("ailleurs"); setVue("site"); }}><span className="boite-etiquette"><strong>N&apos;importe quel site</strong><span>Vos vrais logiciels, avec l&apos;extension Chrome</span></span></button>
            </div>
            {erreur}
            {gardees}
            <details className="apporter"><summary>Partir de mon tableau Excel</summary>
              <label htmlFor="mon-tableau">Collez vos lignes avec leurs titres. Elles restent dans cette page.</label>
              <textarea id="mon-tableau" rows={4} spellCheck={false} value={collage} onChange={(e) => setCollage(e.target.value)} placeholder={"Client\tMontant\tÉchéance"} />
              <label>Où les saisir<select value={cible} onChange={(e) => setCible(e.target.value)}><option value="compta">Comptabilité</option><option value="messagerie">Messagerie</option><option value="agenda">Agenda</option></select></label>
              {souci && <p className="erreur-texte" role="alert">{souci}</p>}
              <div className="actions"><button type="button" disabled={!collage.trim()} onClick={() => void apporter(collage, cible, commencer)}>Utiliser ces lignes</button>
                <label className="apport-fichier">Ouvrir un fichier<input className="lecteur" type="file" accept=".xlsx,.csv,.txt,.tsv" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void importer(f, commencer); }} /></label></div>
            </details>
            <label className="refonte"><input type="checkbox" checked={refonte} onChange={(e) => { setRefonte(e.target.checked); poser("paraphe.relooke", e.target.checked); void terrain.adresse().then((a) => terrain.ouvrir(a)).catch(() => {}); }} /><span>Changer l&apos;apparence des sites, pour voir s&apos;il se perd</span></label>
          </>; }} />
          : <p className="carnet-aide">J&apos;ouvre le site…</p>}
      </section>
    </main>
  );
}

/** Pendant la visite, le lendemain arrive tout seul. */
function Ensuite({ faire }: { faire: () => void }) {
  const f = useRef(faire);
  f.current = faire;
  useEffect(() => { const t = setTimeout(() => f.current(), 3200); return () => clearTimeout(t); }, []);
  return null;
}

function Ailleurs({ fermer }: { fermer: () => void }) {
  return (
    <div className="volet ailleurs">
      <h2>Sur vos vrais sites</h2>
      <p>Une page web n&apos;a pas le droit de toucher aux autres sites, et c&apos;est une bonne règle. Pour travailler dans vos logiciels, Paraphe s&apos;installe dans Chrome, à côté de la page.</p>
      <p>Si Paraphe tourne sur votre ordinateur, <Link href="/navigateur">ouvrez votre site directement ici</Link>, sans rien installer.</p>
      <a className="encre" href="/extension/paraphe-extension.zip" download>Télécharger l&apos;extension</a>
      <ol>
        <li>Décompressez le fichier dans un dossier que vous gardez.</li>
        <li>Dans Chrome, ouvrez <code>chrome://extensions</code> et activez le mode développeur.</li>
        <li>Cliquez sur «&nbsp;Charger l&apos;extension non empaquetée&nbsp;» et choisissez ce dossier.</li>
        <li>Ouvrez votre logiciel, cliquez sur l&apos;icône Paraphe, montrez la tâche une fois.</li>
      </ol>
      <h3>Ce qu&apos;il faut savoir</h3>
      <ul>
        <li>Elle demande l&apos;accès à un site au moment où vous le choisissez, et à celui-là seulement.</li>
        <li>Vos tableaux et vos tâches restent dans votre navigateur. Elle n&apos;envoie rien à Paraphe.</li>
        <li>Les mots de passe ne sont ni lus ni gardés : elle s&apos;arrête et vous laisse taper.</li>
        <li>Pour une tâche de tous les jours, Chrome doit être ouvert à l&apos;heure choisie.</li>
        <li>Certains sites interdisent l&apos;automatisation dans leurs conditions. Vérifiez-les avant.</li>
      </ul>
      <div className="actions"><button type="button" onClick={fermer}>Revenir à l&apos;essai</button><Link href="/routines">Voir les tâches sans écran</Link></div>
    </div>
  );
}
