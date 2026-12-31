"use client";

import { DEBUTS } from "@/lib/debuts";
import Link from "next/link";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { EXEMPLES, type Reponse, schemaReponse } from "@/lib/assistant";
import { repondreLocalement } from "@/lib/assistant-local";
import { DESTINATIONS, SOURCES, destination } from "@/lib/catalogue";
import { versCsv } from "@/lib/csv";
import { type Tableau, controler } from "@/lib/fichier";
import { type Bilan, type Decision, type DemandeSignature, type Resultat, executer } from "@/lib/moteur";
import { versN8n } from "@/lib/n8n";
import { PilotePage } from "@/lib/pilote-page";
import { type IdEtape, type Recette, etapes, insecable, sourceDe } from "@/lib/recette";
import { EXEMPLE_CHEMINS } from "@/lib/trace";
import { type ProcesVerbal, dresser, sceller } from "@/lib/proces-verbal";
import { preparerLivrable, telecharger } from "@/lib/sorties";
import { garderMesure, garderParaphe, lireParaphe } from "@/lib/memoire";
import { demander, ecrire, voeu } from "@/lib/monde/etat";
import Fichier from "./Fichier";
import { Feuille, Trace } from "./Paraphe";
import FeuilleProcesVerbal from "./ProcesVerbal";
import Signature from "./Signature";

type Message = { id: number; de: "vous" | "paraphe"; texte: string; /** Vient du tableau de l'utilisateur : jamais transmis à Claude. */ prive?: boolean }
  | { id: number; de: "accord"; demande: DemandeSignature; decision: Decision };
type Journal = { heure: string; niveau: string; texte: string };
type Mode = "local" | "claude";

const ADRESSES: Record<string, string> = Object.fromEntries(
  [...Object.values(SOURCES), ...Object.values(DESTINATIONS), { app: "fichier", adresse: "votre-tableau" }].map((s) => [s.app, s.adresse]));
const RAISONS: Record<string, string> = {
  quota: "Trop de demandes à Claude pour l'instant : l'assistant local a répondu.",
  panne: "Claude ne répond pas : l'assistant local a pris le relais.",
  reponse: "La réponse de Claude n'était pas utilisable : l'assistant local a pris le relais.",
};
const schemaApi = schemaReponse.extend({ mode: z.enum(["local", "claude"]), raison: z.string().nullable() });

let suivant = 1;

type Vue = "echange" | "site" | "fichier" | "pv" | "emporter" | "journal";
const DOSSIERS = ["comptabilite", "batiment", "recrutement"]; // dans l'ordre des exemples

export default function Atelier() {
  const [paraphe, setParaphe] = useState<string[] | null>(null);
  const [vue, setVue] = useState<Vue>("echange");
  const [dossier, setDossier] = useState<string | null>(null);
  const carnet = useRef<HTMLDialogElement>(null);
  const arrivee = useRef(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [texte, setTexte] = useState("");
  const [reflechit, setReflechit] = useState(false);
  const [mode, setMode] = useState<Mode | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [recette, setRecette] = useState<Recette | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [etape, setEtape] = useState<{ id: IdEtape; rang?: number; total?: number; nom?: string } | null>(null);
  const [demande, setDemande] = useState<DemandeSignature | null>(null);
  const [resultats, setResultats] = useState<Resultat[]>([]);
  const [journal, setJournal] = useState<Journal[]>([]);
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const [pv, setPv] = useState<ProcesVerbal | null>(null);
  const [app, setApp] = useState("fournisseurs");
  const [relooke, setRelooke] = useState(false);
  const [rapide, setRapide] = useState(false);
  const cadre = useRef<HTMLIFrameElement>(null);
  const fil = useRef<HTMLDivElement>(null);
  const arret = useRef<AbortController | null>(null);
  const trancher = useRef<((d: Decision) => void) | null>(null);
  const rapideRef = useRef(false);

  const dire = useCallback((de: "vous" | "paraphe", t: string, prive = false) => setMessages((m) => [...m, { id: suivant++, de, texte: t, prive }]), []);
  const montrer = useCallback((a: string) => {
    setApp(a);
    if (cadre.current) cadre.current.src = `/bac/index.html?app=${a}&n=${suivant++}`;
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem("paraphe.relooke", "false"); } catch { /* stockage refusé par le navigateur */ }
    montrer("fournisseurs");
    return () => arret.current?.abort();
  }, [montrer]);
  useEffect(() => { if (!demande) fil.current?.scrollTo({ top: fil.current.scrollHeight }); }, [messages, demande, reflechit]);
  useEffect(() => { rapideRef.current = rapide; }, [rapide]);

  // Quand on navigue à la main dans le cadre, l'adresse affichée suit.
  const surChargement = () => {
    const a = cadre.current?.contentDocument?.body?.dataset.pret;
    if (a) setApp(a);
  };

  const envoyer = async (t: string, neuf = false) => {
    const propre = t.trim().slice(0, 600);
    if (!propre || reflechit) return;
    setTexte("");
    const prive = !neuf && recette?.source === "fichier";
    dire("vous", propre, prive);
    setReflechit(true);
    const ctx = neuf ? { recette: null, bilan: null } : { recette, bilan: bilan && { etat: bilan.etat, message: bilan.message, resultats: bilan.resultats } };
    let rep: Reponse & { mode: Mode; raison: string | null };
    try {
      if (prive) throw new Error("Le tableau de l'utilisateur reste ici : l'assistant local répond.");
      const res = await fetch("/api/assistant", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(42_000),
        body: JSON.stringify({
          message: propre, ...ctx,
          historique: messages.flatMap((m) => (m.de === "accord" || m.prive ? [] : [{ de: m.de, texte: m.texte.slice(0, 3000) }])).slice(-12),
        }),
      });
      if (!res.ok) throw new Error(String(res.status));
      rep = schemaApi.parse(await res.json());
    } catch {
      rep = { ...repondreLocalement(propre, ctx), mode: "local", raison: null };
    }
    setReflechit(false);
    setMode(rep.mode);
    setNote(rep.raison ? RAISONS[rep.raison] ?? null : null);
    if (rep.recette && arret.current) {
      dire("paraphe", "Un plan est en cours. Arrêtez-le ou laissez-le finir, puis redemandez-moi ce changement.");
      return;
    }
    dire("paraphe", rep.reponse, prive);
    if (rep.recette) {
      setRecette(rep.recette);
      setBilan(null); setPv(null); setResultats([]); setJournal([]); setEtape(null);
      montrer(sourceDe(rep.recette).app);
    }
  };

  const lancer = async () => {
    if (!recette || !cadre.current || arret.current) return;
    const ac = new AbortController();
    arret.current = ac;
    setEnCours(true); setBilan(null); setPv(null); setResultats([]); setJournal([]);
    const doux = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pilote = new PilotePage(cadre.current, {
      signal: ac.signal, surAdresse: setApp, rythme: () => (rapideRef.current ? 60 : doux ? 250 : 480),
    });
    setVue("site");
    const debut = new Date();
    const fini = await executer(recette, {
      pilote, signal: ac.signal,
      signer: (d) => new Promise<Decision>((ok) => {
        trancher.current = (decision) => {
          trancher.current = null;
          setDemande(null); setVue("site");
          setMessages((m) => [...m, { id: suivant++, de: "accord", demande: d, decision }]);
          if (decision === "signer" || decision === "tout_signer") demander({ coups: voeu.coups + 1 });
          ok(decision);
        };
        setDemande(d); setVue("echange");
      }),
      emettre: (e) => {
        if (e.type === "etape") setEtape({ id: e.etape, rang: e.rang, total: e.total, nom: e.nom });
        if (e.type === "resultat") { setResultats((r) => [...r, e.resultat]); if (e.resultat.etat === "faite") demander({ faites: voeu.faites + 1 }); }
        if (e.type === "journal") setJournal((j) => [...j, { heure: new Date().toLocaleTimeString("fr-FR"), niveau: e.niveau, texte: e.texte }]);
      },
    });
    arret.current = null;
    setEnCours(false); setEtape(null); setBilan(fini);
    if (fini.resultats.length) {
      const constat = dresser(recette, fini, paraphe ?? EXEMPLE_CHEMINS, debut, new Date());
      setPv({ constat, sceau: null });
      void sceller(constat).then((sceau) => setPv((p) => (p?.constat === constat ? { constat, sceau } : p)));
    }
    const vues = fini.resultats.filter((r) => r.accord || r.etat === "passee").length;
    if (fini.lecture.decisions && vues) garderMesure({ minutes: fini.lecture.ms / 60_000 / vues, lignes: vues });
    setVue(fini.resultats.length ? "pv" : "echange");
    const suite = fini.resultats.some((r) => r.etat === "incomplete") ? " Demandez-moi pourquoi une ligne est incomplète." : "";
    dire("paraphe", `${fini.etat === "termine" ? "C'est fini. " : ""}${fini.message}${suite}`, recette.source === "fichier");
  };

  const arreter = () => { arret.current?.abort(); trancher.current?.("arreter"); };

  const refondre = (v: boolean) => {
    setRelooke(v);
    try { sessionStorage.setItem("paraphe.relooke", JSON.stringify(v)); } catch { /* idem */ }
    montrer(app);
  };
  const vider = () => {
    try { for (const d of Object.values(DESTINATIONS)) sessionStorage.removeItem(`paraphe.bac.${d.app}`); } catch { /* idem */ }
    montrer(app);
  };
  const exporter = () => {
    const lignes = [["Heure", "Niveau", "Événement"], ...journal.map((j) => [j.heure, j.niveau, j.texte])];
    telecharger({ nom: "journal-paraphe.csv", type: "text/csv;charset=utf-8", contenu: versCsv(lignes) });
  };

  const plan = recette ? etapes(recette) : [];
  const rangEtape = plan.findIndex((e) => e.id === etape?.id);

  const fait = bilan?.etat === "termine" && vue !== "fichier";
  const choisir = (i: number) => { setDossier(DOSSIERS[i]!); setVue("echange"); void envoyer(EXEMPLES[i]!.demande, true); };
  const signerCarnet = (c: string[] | null) => { setParaphe(c); garderParaphe(c); ecrire(c ?? EXEMPLE_CHEMINS, true); };
  // « /atelier?dossier=batiment » ouvre directement ce dossier.
  useEffect(() => {
    if (arrivee.current) return;
    arrivee.current = true;
    setParaphe(lireParaphe()); ecrire(lireParaphe() ?? EXEMPLE_CHEMINS, false);
    const voulu = new URLSearchParams(window.location.search).get("dossier") ?? "";
    if (voulu === "tableau") { setDossier("tableau"); setVue("fichier"); } else if (DOSSIERS.includes(voulu)) choisir(DOSSIERS.indexOf(voulu));
  }); // une seule fois, quand tout est prêt
  const adopter = (t: Tableau, r: Recette) => {
    try {
      sessionStorage.setItem("paraphe.fichier", JSON.stringify({
        colonnes: t.source.colonnes.map((c) => c.libelle), lignes: t.lignes.map((l) => t.source.colonnes.map((c) => l[c.id])),
      }));
      sessionStorage.removeItem(`paraphe.bac.${destination(r.destination).app}`);
    } catch { return "Le navigateur refuse de garder ce tableau. Essayez avec moins de lignes, ou hors navigation privée."; }
    const soucis = controler(t, r);
    setVue("echange"); setRecette(r); setBilan(null); setPv(null); setResultats([]); setJournal([]); setEtape(null); setNote(null); setMode("local");
    dire("paraphe", `J'ai votre tableau : ${t.lignes.length} lignes. ${soucis.length ? `Avant de commencer, j'ai remarqué : ${soucis.join(" ")} ` : ""}Lisez-le à côté, ajoutez une condition si vous voulez (« seulement plus de 500 € »), puis lancez le plan. Aucun message ne part d'ici : à la fin, vous récupérez les fichiers à utiliser dans vos outils.`, true);
    montrer("fichier");
    return null;
  };
  const livrable = bilan && recette ? preparerLivrable(recette.destination, resultats) : null;
  const versAutomate = () => recette && telecharger({ nom: "paraphe-n8n.json", type: "application/json", contenu: JSON.stringify(versN8n(recette), null, 2) });

  const VUES: [Vue, string, boolean][] = [["echange", "Échange", true], ["site", "Site", true], ["pv", "Procès-verbal", !!pv], ["emporter", "À emporter", !!bilan], ["journal", "Journal", !!bilan]];
  const surSite = vue === "site" || vue === "echange";

  return (
    <div className="app" data-vue={vue}>
      <aside className="rayon">
        <nav aria-label="Dossiers">
          {EXEMPLES.map((x, i) => (
            <button key={x.metier} type="button" className="boite" aria-current={dossier === DOSSIERS[i] || undefined} onClick={() => choisir(i)} disabled={reflechit || enCours}>
              <span className="boite-etiquette"><strong>{x.metier}</strong><span>{x.demande}</span></span>
            </button>
          ))}
          <button type="button" className="boite" aria-current={dossier === "tableau" || undefined} onClick={() => { setDossier("tableau"); setVue("fichier"); }} disabled={reflechit || enCours}>
            <span className="boite-etiquette"><strong>Votre tableau</strong><span>Un fichier Excel ou CSV, qui ne quitte pas cette page</span></span>
          </button>
        </nav>
        <div className="reglages">
          <label><input type="checkbox" checked={rapide} onChange={(e) => setRapide(e.target.checked)} />Aller vite</label>
          <label><input type="checkbox" checked={relooke} disabled={enCours} onChange={(e) => refondre(e.target.checked)} />Simuler une refonte des sites</label>
          <button type="button" className="lien" onClick={vider} disabled={enCours}>Vider les formulaires</button>
          <button type="button" className="mon-paraphe" onClick={() => carnet.current?.showModal()}>
            {paraphe ? <><Trace chemins={paraphe} className="fixe" /><span>Changer mon paraphe</span></> : <span>Dessiner mon paraphe</span>}
          </button>
        </div>
      </aside>

      <section className="plan" aria-label="Travail en cours">
        <div className="vues" role="group" aria-label="Affichage">
          {VUES.map(([id, nom, prete]) => <button key={id} type="button" className={`vue-${id}`} disabled={!prete} aria-pressed={vue === id || (id === "site" && vue === "echange")} onClick={() => setVue(id)}>{nom}</button>)}
          <p role="status">
            {demande ? <strong className="attend">Il attend votre signature</strong>
              : etape ? <strong>{insecable(plan[rangEtape]?.titre ?? "")}</strong> : <strong>{vue === "fichier" ? "Préparez votre tableau" : fait ? "Terminé" : recette ? "Prêt à lancer" : "Choisissez un dossier"}</strong>}
            {etape?.rang && <span>{etape.nom}, {etape.rang} sur {etape.total}</span>}
          </p>
          <div className="cran" aria-hidden="true">{Array.from({ length: 8 }, (_, k) => <i key={k} className={rangEtape === k ? "la" : rangEtape > k || fait ? "ok" : ""} />)}</div>
        </div>
        <div className="toile">
          <div className="navigateur" inert={!surSite}>
            <p className="adresse"><span className="lecteur">Site affiché : </span>{ADRESSES[app]}</p>
            <iframe ref={cadre} title="Site d'entraînement piloté par Paraphe" onLoad={surChargement} />
          </div>
          {vue === "fichier" && <div className="volet"><Fichier adopter={adopter} /></div>}
          {vue === "pv" && pv && <div className="volet bureau"><FeuilleProcesVerbal pv={pv} /></div>}
          {vue === "emporter" && bilan && (
            <div className="volet emporter">
              <h2>À emporter</h2>
              <p>{insecable(bilan.message)}</p>
              <ul>
                {livrable && <li><div><h3>{livrable.bouton}</h3><p>{livrable.aide}</p></div><button type="button" className="encre" onClick={() => telecharger(livrable)}>Télécharger les fichiers</button></li>}
                {pv && <li><div><h3>Procès-verbal</h3><p>La preuve de ce qui a été signé. <Link href="/verifier">Vérifier un procès-verbal</Link></p></div><button type="button" onClick={() => telecharger({ nom: "proces-verbal-paraphe.json", type: "application/json", contenu: JSON.stringify(pv, null, 2) })}>Télécharger la preuve</button></li>}
                <li><div><h3>Workflow n8n</h3><p>Ce même plan à importer, avec votre accord demandé à chaque ligne. Il reste à y relier votre compte Google.</p></div><button type="button" onClick={versAutomate}>Automatiser avec n8n</button></li>
              </ul>
              {!!resultats.length && <p><Link href="/gains">Calculer ce que ça rapporte avec votre temps mesuré</Link></p>}
            </div>
          )}
          {vue === "journal" && bilan && (
            <div className="volet">
              <div className="ligne-titre"><h2>Journal</h2><button type="button" onClick={exporter}>Télécharger le journal (CSV)</button></div>
              <ul className="journal">{journal.map((j, i) => <li key={i} className={j.niveau}><time>{j.heure}</time><span>{insecable(j.texte)}</span></li>)}</ul>
            </div>
          )}
        </div>
      </section>

      <section className="chat" aria-label="Échange avec Paraphe">
        <div className="fil" ref={fil} role="log" aria-label="Conversation" tabIndex={0}>
          {messages.length === 0 && <p className="bulle paraphe">Bonjour. Choisissez un dossier, ou écrivez-moi la tâche comme à un collègue.</p>}
          {messages.length === 0 && !recette && <ul className="debuts" aria-label="Exemples de demandes">{DEBUTS.map((t) => <li key={t}><button type="button" onClick={() => void envoyer(t)}>{insecable(t)}</button></li>)}</ul>}
          {messages.map((m) => (m.de === "accord"
            ? <Signature key={m.id} demande={m.demande} decision={m.decision} paraphe={paraphe} />
            : <p key={m.id} className={`bulle ${m.de}`}><span className="lecteur">{m.de === "vous" ? "Vous : " : "Paraphe : "}</span>{insecable(m.texte)}</p>))}
          {reflechit && <p className="bulle paraphe attente">Je prépare une réponse…</p>}
          {demande && <Signature demande={demande} trancher={(d) => trancher.current?.(d)} paraphe={paraphe} />}
        </div>
        <div className="commande">
          {recette && !enCours && (
            <details className="etapes">
              <summary>Ce qu&apos;il va faire, en {plan.length} étapes</summary>
              <ol>{plan.map((e) => <li key={e.id}><strong>{insecable(e.titre)}.</strong> {insecable(e.explication)}</li>)}</ol>
            </details>
          )}
          {enCours
            ? <button type="button" className="stop" onClick={arreter}>Arrêter</button>
            : recette && <button type="button" className="encre grand" onClick={() => void lancer()} disabled={reflechit}>{bilan ? "Relancer le plan" : "Lancer le plan"}</button>}
          <form onSubmit={(e: FormEvent) => { e.preventDefault(); void envoyer(texte); }}>
            <label className="lecteur" htmlFor="message">Votre message</label>
            <input id="message" value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={600} autoComplete="off"
              placeholder={recette ? "Seulement plus de 1 000 €…" : "Décrivez la tâche…"} />
            <button type="submit" disabled={reflechit || !texte.trim()}>Envoyer</button>
          </form>
          <p className="mode">{note ?? (mode === "claude" ? "Réponses préparées par Claude. Relisez le plan avant de le lancer."
            : "Assistant local : des règles écrites à la main, sans IA.")}</p>
        </div>
      </section>

      <dialog ref={carnet} className="carnet" aria-label="Mon paraphe">
        <Feuille signe={paraphe} surSigner={signerCarnet} />
        <button type="button" onClick={() => carnet.current?.close()}>Fermer</button>
      </dialog>
    </div>
  );
}
