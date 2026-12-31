"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { EXEMPLES, schemaReponse } from "@/lib/assistant";
import { repondreLocalement } from "@/lib/assistant-local";
import { DESTINATIONS, SOURCES, source } from "@/lib/catalogue";
import { versCsv } from "@/lib/csv";
import { type Bilan, type Decision, type DemandeSignature, type EtatLigne, type Resultat, executer } from "@/lib/moteur";
import { PilotePage } from "@/lib/pilote-page";
import { type IdEtape, type Recette, etapes, insecable } from "@/lib/recette";
import Signature from "./Signature";

type Message = { id: number; de: "vous" | "khabir"; texte: string }
  | { id: number; de: "accord"; demande: DemandeSignature; decision: Decision };
type Journal = { heure: string; niveau: string; texte: string };
type Mode = "local" | "claude";

const ADRESSES: Record<string, string> = Object.fromEntries(
  [...Object.values(SOURCES), ...Object.values(DESTINATIONS)].map((s) => [s.app, s.adresse]));
const ETATS: Record<EtatLigne, string> = {
  faite: "Faite", deja: "Déjà présente", passee: "Passée", incomplete: "Incomplète", a_verifier: "À vérifier", echec: "Échec",
};
const RAISONS: Record<string, string> = {
  quota: "Trop de demandes à Claude pour l'instant : l'assistant local a répondu.",
  panne: "Claude ne répond pas : l'assistant local a pris le relais.",
  reponse: "La réponse de Claude n'était pas utilisable : l'assistant local a pris le relais.",
};
const schemaApi = schemaReponse.extend({ mode: z.enum(["local", "claude"]), raison: z.string().nullable() });

let suivant = 1;

export default function Atelier() {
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
  const [app, setApp] = useState("fournisseurs");
  const [relooke, setRelooke] = useState(false);
  const [rapide, setRapide] = useState(false);
  const cadre = useRef<HTMLIFrameElement>(null);
  const fil = useRef<HTMLDivElement>(null);
  const arret = useRef<AbortController | null>(null);
  const trancher = useRef<((d: Decision) => void) | null>(null);
  const rapideRef = useRef(false);

  const dire = useCallback((de: "vous" | "khabir", t: string) => setMessages((m) => [...m, { id: suivant++, de, texte: t }]), []);
  const montrer = useCallback((a: string) => {
    setApp(a);
    if (cadre.current) cadre.current.src = `/bac/index.html?app=${a}&n=${suivant++}`;
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem("khabir.relooke", "false"); } catch { /* stockage refusé par le navigateur */ }
    montrer("fournisseurs");
    return () => arret.current?.abort();
  }, [montrer]);
  useEffect(() => { fil.current?.scrollTo({ top: fil.current.scrollHeight }); }, [messages, demande, reflechit]);
  useEffect(() => { rapideRef.current = rapide; }, [rapide]);

  // Quand on navigue à la main dans le cadre, l'adresse affichée suit.
  const surChargement = () => {
    const a = cadre.current?.contentDocument?.body?.dataset.pret;
    if (a) setApp(a);
  };

  const envoyer = async (t: string) => {
    const propre = t.trim().slice(0, 600);
    if (!propre || reflechit) return;
    setTexte("");
    dire("vous", propre);
    setReflechit(true);
    const ctx = { recette, bilan: bilan && { etat: bilan.etat, message: bilan.message, resultats: bilan.resultats } };
    let rep: z.infer<typeof schemaApi>;
    try {
      const res = await fetch("/api/assistant", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(42_000),
        body: JSON.stringify({
          message: propre, ...ctx,
          historique: messages.flatMap((m) => (m.de === "accord" ? [] : [{ de: m.de, texte: m.texte.slice(0, 3000) }])).slice(-12),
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
      dire("khabir", "Un plan est en cours. Arrêtez-le ou laissez-le finir, puis redemandez-moi ce changement.");
      return;
    }
    dire("khabir", rep.reponse);
    if (rep.recette) {
      setRecette(rep.recette);
      setBilan(null); setResultats([]); setJournal([]); setEtape(null);
      montrer(source(rep.recette.source).app);
    }
  };

  const lancer = async () => {
    if (!recette || !cadre.current || arret.current) return;
    const ac = new AbortController();
    arret.current = ac;
    setEnCours(true); setBilan(null); setResultats([]); setJournal([]);
    const doux = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pilote = new PilotePage(cadre.current, {
      signal: ac.signal, surAdresse: setApp, rythme: () => (rapideRef.current ? 60 : doux ? 250 : 480),
    });
    const fini = await executer(recette, {
      pilote, signal: ac.signal,
      signer: (d) => new Promise<Decision>((ok) => {
        trancher.current = (decision) => {
          trancher.current = null;
          setDemande(null);
          setMessages((m) => [...m, { id: suivant++, de: "accord", demande: d, decision }]);
          ok(decision);
        };
        setDemande(d);
      }),
      emettre: (e) => {
        if (e.type === "etape") setEtape({ id: e.etape, rang: e.rang, total: e.total, nom: e.nom });
        if (e.type === "resultat") setResultats((r) => [...r, e.resultat]);
        if (e.type === "journal") setJournal((j) => [...j, { heure: new Date().toLocaleTimeString("fr-FR"), niveau: e.niveau, texte: e.texte }]);
      },
    });
    arret.current = null;
    setEnCours(false); setEtape(null); setBilan(fini);
    const suite = fini.resultats.some((r) => r.etat === "incomplete") ? " Demandez-moi pourquoi une ligne est incomplète." : "";
    dire("khabir", `${fini.etat === "termine" ? "C'est fini. " : ""}${fini.message}${suite}`);
  };

  const arreter = () => { arret.current?.abort(); trancher.current?.("arreter"); };

  const refondre = (v: boolean) => {
    setRelooke(v);
    try { sessionStorage.setItem("khabir.relooke", JSON.stringify(v)); } catch { /* idem */ }
    montrer(app);
  };
  const vider = () => {
    try { for (const d of Object.values(DESTINATIONS)) sessionStorage.removeItem(`khabir.bac.${d.app}`); } catch { /* idem */ }
    montrer(app);
  };
  const exporter = () => {
    const lignes = [["Heure", "Niveau", "Événement"], ...journal.map((j) => [j.heure, j.niveau, j.texte])];
    const url = URL.createObjectURL(new Blob([versCsv(lignes)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = "journal-khabir.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const plan = recette ? etapes(recette) : [];
  const rangEtape = plan.findIndex((e) => e.id === etape?.id);

  return (
    <section id="atelier" aria-label="Atelier">
      <div className="atelier">
        <div className="chat">
          <div className="fil" ref={fil} role="log" aria-label="Conversation" tabIndex={0}>
            {messages.length === 0 && (
              <div className="accueil">
                <p>Quelle tâche voulez-vous confier ? Écrivez-la comme à un collègue, ou prenez un exemple.</p>
                {EXEMPLES.map((x) => (
                  <button key={x.metier} type="button" className="exemple" onClick={() => void envoyer(x.demande)} disabled={reflechit}>
                    <strong>{x.metier}</strong>{x.demande}
                  </button>
                ))}
              </div>
            )}
            {messages.map((m) => (m.de === "accord"
              ? <Signature key={m.id} demande={m.demande} decision={m.decision} />
              : <p key={m.id} className={`bulle ${m.de}`}><span className="lecteur">{m.de === "vous" ? "Vous : " : "Khabir : "}</span>{insecable(m.texte)}</p>))}
            {reflechit && <p className="bulle khabir attente">Je prépare une réponse…</p>}
            {demande && <Signature demande={demande} trancher={(d) => trancher.current?.(d)} />}
          </div>
          <div className="commande">
            {enCours
              ? <button type="button" className="stop" onClick={arreter}>Arrêter</button>
              : recette && <button type="button" className="principal" onClick={() => void lancer()} disabled={reflechit}>{bilan ? "Relancer le plan" : "Lancer le plan"}</button>}
            <form onSubmit={(e: FormEvent) => { e.preventDefault(); void envoyer(texte); }}>
              <label className="lecteur" htmlFor="message">Votre message</label>
              <input id="message" value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={600} autoComplete="off"
                placeholder={recette ? "Seulement plus de 1 000 €…" : "Décrivez la tâche…"} />
              <button type="submit" disabled={reflechit || !texte.trim()}>Envoyer</button>
            </form>
            <p className="mode">{note ?? (mode === "claude" ? "Réponses préparées par Claude. Relisez le plan avant de le lancer."
              : "Assistant local : des règles écrites à la main, sans IA.")}</p>
          </div>
        </div>

        <div className="navigateur">
          <div className="barre">
            <span className="adresse"><span className="lecteur">Site affiché : </span>{ADRESSES[app]}</span>
            <span className={`etat ${enCours ? (demande ? "attend" : "actif") : ""}`} role="status">
              {demande ? "Attend votre accord" : enCours ? "Khabir travaille" : "Vous avez la main"}
            </span>
          </div>
          <iframe ref={cadre} title="Site d'entraînement piloté par Khabir" onLoad={surChargement} />
          <div className="reglages">
            <label><input type="checkbox" checked={relooke} disabled={enCours} onChange={(e) => refondre(e.target.checked)} />Simuler une refonte des sites</label>
            <label><input type="checkbox" checked={rapide} onChange={(e) => setRapide(e.target.checked)} />Aller vite</label>
            <button type="button" onClick={vider} disabled={enCours}>Vider les formulaires envoyés</button>
          </div>
        </div>

        <aside className="plan" aria-label="Plan">
          <h2>{recette ? recette.titre : "Le plan"}</h2>
          {!recette && <p>Khabir écrira ici les étapes, une par une, avant de commencer. Vous pourrez ouvrir chacune pour savoir à quoi elle sert.</p>}
          {etape?.rang && <p className="avance"><strong>{etape.nom}</strong> <span>{etape.rang} sur {etape.total}</span></p>}
          <ol>
            {plan.map((e, i) => (
              <li key={e.id} className={rangEtape === i ? "courante" : rangEtape > i || bilan?.etat === "termine" ? "passee" : ""}
                aria-current={rangEtape === i ? "step" : undefined}>
                <details><summary>{insecable(e.titre)}</summary><p>{insecable(e.explication)}</p></details>
              </li>
            ))}
          </ol>
          {recette && <p className="aide">Les étapes 4 à 8 se répètent pour chaque ligne.</p>}
        </aside>
      </div>

      {(resultats.length > 0 || journal.length > 0) && (
        <div className="suivi">
          <div>
            <h2>Résultat</h2>
            {bilan && <p>{bilan.message}</p>}
            {resultats.length > 0 && (
              <table>
                <thead><tr><th scope="col">Ligne</th><th scope="col">État</th><th scope="col">Détail</th></tr></thead>
                <tbody>{resultats.map((r, i) => (
                  <tr key={i}><td>{r.nom}</td><td><span className={`pastille ${r.etat}`}>{ETATS[r.etat]}</span></td><td>{insecable(r.detail)}</td></tr>
                ))}</tbody>
              </table>
            )}
          </div>
          <div>
            <div className="ligne-titre"><h2>Journal</h2><button type="button" onClick={exporter} disabled={enCours}>Télécharger (CSV)</button></div>
            <ul className="journal" tabIndex={0} aria-label="Journal">{journal.map((j, i) => <li key={i} className={j.niveau}><time>{j.heure}</time><span>{insecable(j.texte)}</span></li>)}</ul>
          </div>
        </div>
      )}
    </section>
  );
}
