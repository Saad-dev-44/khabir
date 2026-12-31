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

type Message = { id: number; de: "vous" | "paraphe"; texte: string }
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

export default function Atelier({ paraphe }: { paraphe: readonly string[] | null }) {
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

  const dire = useCallback((de: "vous" | "paraphe", t: string) => setMessages((m) => [...m, { id: suivant++, de, texte: t }]), []);
  const montrer = useCallback((a: string) => {
    setApp(a);
    if (cadre.current) cadre.current.src = `/bac/index.html?app=${a}&n=${suivant++}`;
  }, []);

  useEffect(() => {
    try { sessionStorage.setItem("paraphe.relooke", "false"); } catch { /* stockage refusé par le navigateur */ }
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
      dire("paraphe", "Un plan est en cours. Arrêtez-le ou laissez-le finir, puis redemandez-moi ce changement.");
      return;
    }
    dire("paraphe", rep.reponse);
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
    dire("paraphe", `${fini.etat === "termine" ? "C'est fini. " : ""}${fini.message}${suite}`);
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
    const url = URL.createObjectURL(new Blob([versCsv(lignes)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = "journal-paraphe.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const plan = recette ? etapes(recette) : [];
  const rangEtape = plan.findIndex((e) => e.id === etape?.id);

  const fait = bilan?.etat === "termine";
  const choisir = (demandeExemple: string) => {
    void envoyer(demandeExemple);
    document.getElementById("poste")?.scrollIntoView({ block: "start" });
  };

  return (
    <section id="atelier" className="atelier" aria-labelledby="titre-atelier">
      <h2 id="titre-atelier">Quel dossier lui confier ?</h2>
      <div className="dossiers">
        {EXEMPLES.map((x) => (
          <button key={x.metier} type="button" className="dossier" onClick={() => choisir(x.demande)} disabled={reflechit || enCours}>
            <strong>{x.metier}</strong><span>{x.demande}</span>
          </button>
        ))}
      </div>

      <div className="poste" id="poste">
        <div className="navigateur">
          <div className="barre">
            <span className="adresse"><span className="lecteur">Site affiché : </span>{ADRESSES[app]}</span>
            <details className="options">
              <summary>Options</summary>
              <div>
                <label><input type="checkbox" checked={rapide} onChange={(e) => setRapide(e.target.checked)} />Aller vite</label>
                <label><input type="checkbox" checked={relooke} disabled={enCours} onChange={(e) => refondre(e.target.checked)} />Simuler une refonte des sites</label>
                <button type="button" onClick={vider} disabled={enCours}>Vider les formulaires envoyés</button>
              </div>
            </details>
          </div>
          <iframe ref={cadre} title="Site d'entraînement piloté par Paraphe" onLoad={surChargement} />
          <div className="avance">
            <p role="status">
              {demande ? <strong className="attend">Il attend votre signature</strong>
                : etape ? <strong>{insecable(plan[rangEtape]?.titre ?? "")}</strong>
                  : <strong>{fait ? "Terminé" : "Vous avez la main sur la page"}</strong>}
              {etape?.rang && <span>{etape.nom}, {etape.rang} sur {etape.total}</span>}
            </p>
            {recette && (
              <div className="cran" aria-hidden="true">
                {plan.map((e, k) => <i key={e.id} className={rangEtape === k ? "la" : rangEtape > k || fait ? "ok" : ""} />)}
              </div>
            )}
          </div>
        </div>

        <div className="chat">
          <div className="fil" ref={fil} role="log" aria-label="Conversation" tabIndex={0}>
            {messages.length === 0 && <p className="bulle paraphe">Bonjour. Choisissez un dossier au-dessus, ou écrivez-moi la tâche comme à un collègue.</p>}
            {messages.map((m) => (m.de === "accord"
              ? <Signature key={m.id} demande={m.demande} decision={m.decision} paraphe={paraphe} />
              : <p key={m.id} className={`bulle ${m.de}`}><span className="lecteur">{m.de === "vous" ? "Vous : " : "Paraphe : "}</span>{insecable(m.texte)}</p>))}
            {reflechit && <p className="bulle paraphe attente">Je prépare une réponse…</p>}
            {demande && <Signature demande={demande} trancher={(d) => trancher.current?.(d)} paraphe={paraphe} />}
          </div>
          <div className="commande">
            {recette && (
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
        </div>
      </div>

      {bilan && (
        <div className="releve">
          <div className="ligne-titre"><h3>Relevé</h3><button type="button" onClick={exporter}>Télécharger le journal (CSV)</button></div>
          <p>{insecable(bilan.message)}</p>
          {resultats.length > 0 && (
            <table>
              <thead><tr><th scope="col">Ligne</th><th scope="col">État</th><th scope="col">Détail</th></tr></thead>
              <tbody>{resultats.map((r, i) => (
                <tr key={i}><td>{r.nom}</td><td><span className={`pastille ${r.etat}`}>{ETATS[r.etat]}</span></td><td>{insecable(r.detail)}</td></tr>
              ))}</tbody>
            </table>
          )}
          <details><summary>Voir le journal complet</summary>
            <ul className="journal">{journal.map((j, i) => <li key={i} className={j.niveau}><time>{j.heure}</time><span>{insecable(j.texte)}</span></li>)}</ul>
          </details>
        </div>
      )}
    </section>
  );
}
