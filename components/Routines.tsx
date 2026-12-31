"use client";

import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { DESTINATIONS, type IdDestination } from "@/lib/catalogue";
import { lireParaphe } from "@/lib/memoire";
import { demander, ecrire, voeu } from "@/lib/monde/etat";
import { type Constat, type ProcesVerbal, sceller } from "@/lib/proces-verbal";
import { insecable } from "@/lib/recette";
import { FIN, HEURE_RELANCES, MESSAGES } from "@/lib/routines/journee";
import { DELEGATION, type Delegation, type Etat, type Message, NOMS, type Passage, compterPassages, debutDeJournee, dire, enPhrases, enResultats, horloge, matin, recevoir, refuser, signer, verifierDelegation } from "@/lib/routines/moteur";
import { routineN8n } from "@/lib/routines/n8n";
import { xmlDuPdf } from "@/lib/routines/pdf";
import { preparerLivrable, telecharger } from "@/lib/sorties";
import { EXEMPLE_CHEMINS } from "@/lib/trace";
import { Trace } from "./Paraphe";
import FeuilleProcesVerbal from "./ProcesVerbal";

const OUVRE = 480; // 8 h
const MOTS: Record<Passage["etat"], string> = { seul: "Fait seul", attend: "Vous attend", signe: "Signé", refuse: "Refusé", ecarte: "Écarté" };
const MANQUES: Record<Passage["manque"][number], string> = { numero: "Numéro de la facture", tiers: "Nom du fournisseur", ttc: "Montant TTC", echeance: "Échéance (jj/mm/aaaa)" };
type Nombres = "plafond" | "plafondDevis" | "debut" | "fin" | 0 | 1 | 2;

/** Ce qui se passe entre deux instants de la journée, dans l'ordre. */
function vivre(e: Etat, de: number, a: number, d: Delegation): Etat {
  const faits: [number, (x: Etat) => Etat][] = [...MESSAGES.map((m): [number, (x: Etat) => Etat] => [m.minute, (x) => recevoir(x, m, d)]), [HEURE_RELANCES, (x) => matin(x, d, HEURE_RELANCES)]];
  return faits.filter(([m]) => m > de && m <= a).sort((x, y) => x[0] - y[0]).reduce((x, [, f]) => f(x), e);
}

export default function Routines() {
  const [d, setD] = useState<Delegation>(DELEGATION);
  const [paraphe, setParaphe] = useState<readonly string[]>(EXEMPLE_CHEMINS);
  const [jour, setJour] = useState<{ minute: number; etat: Etat } | null>(null);
  const [marche, setMarche] = useState(false);
  const [debut, setDebut] = useState("");
  const [pv, setPv] = useState<ProcesVerbal | null>(null);
  const titre = useRef<HTMLHeadingElement>(null);
  useEffect(() => { const p = lireParaphe() ?? EXEMPLE_CHEMINS; setParaphe(p); ecrire(p, false); demander({ jour: 0 }); }, []);
  const souci = verifierDelegation(d), signee = !!jour, finie = !!jour && jour.minute >= FIN;
  const n = jour && compterPassages(jour.etat);

  const avancer = useCallback((a: number) => setJour((j) => (j ? { minute: Math.min(FIN, a), etat: vivre(j.etat, j.minute, a, d) } : j)), [d]);
  useEffect(() => {
    if (!marche) return;
    let avant = performance.now();
    const t = setInterval(() => { const m = performance.now(), dt = Math.min(400, m - avant); avant = m; setJour((j) => { if (!j) return j; const a = Math.min(FIN, j.minute + dt / 55); return { minute: a, etat: vivre(j.etat, j.minute, a, d) }; }); }, 90);
    return () => clearInterval(t);
  }, [marche, d]);
  const minute = jour?.minute ?? OUVRE;
  useEffect(() => { demander({ jour: (minute - OUVRE) / (FIN - OUVRE) }); if (minute >= FIN) setMarche(false); }, [minute]);
  const faits = n ? n.seuls + n.signes : 0;
  useEffect(() => { if (faits) demander({ faites: voeu.faites + 1 }); }, [faits]);
  useEffect(() => { if (signee) { titre.current?.focus({ preventScroll: true }); scrollTo({ top: 0 }); } }, [signee]);

  const lancer = () => { demander({ coups: voeu.coups + 1 }); setDebut(new Date().toISOString()); setPv(null); setJour({ minute: OUVRE, etat: debutDeJournee() }); setMarche(true); };
  const revenir = () => { setMarche(false); setJour(null); setPv(null); demander({ jour: 0 }); };
  const trancher = (p: Passage, oui: boolean, ajout: Parameters<typeof signer>[3] = {}): string | null => {
    const quand = new Date().toISOString();
    if (!oui) { setJour((j) => j && { ...j, etat: refuser(j.etat, p.id, quand) }); return null; }
    const r = signer(jour!.etat, p.id, d, ajout, quand);
    if (r.erreur) return r.erreur;
    demander({ coups: voeu.coups + 1 });
    setJour({ ...jour!, etat: r.etat });
    return null;
  };
  const prouver = () => {
    const constat: Constat = {
      version: 1, titre: "Journée sous délégation", conditions: enPhrases(d), debut, fin: new Date().toISOString(), paraphe: [...paraphe],
      lignes: jour!.etat.passages.map((p) => ({
        nom: p.titre, detail: p.raison, etat: p.etat === "seul" || p.etat === "signe" ? "faite" : p.etat === "attend" ? "incomplete" : "passee",
        accord: p.etat === "seul" ? { heure: debut, lot: true } : p.etat === "signe" ? { heure: p.quand!, lot: false } : null,
        contenu: p.etat === "seul" || p.etat === "signe" ? p.actions.map((a) => ({ libelle: NOMS[a.vers], valeur: dire(a) })) : [],
      })),
    };
    setPv({ constat, sceau: null });
    void sceller(constat).then((sceau) => setPv((v) => (v?.constat === constat ? { constat, sceau } : v)));
  };

  const trou = (cle: Nombres, nom: string) => {
    const v = typeof cle === "number" ? d.etapes[cle] : d[cle];
    return <input type="number" min={0} max={999999} aria-label={nom} value={v} style={{ width: `${Math.max(1, String(v).length) * 0.64 + 0.5}em` }}
      onChange={(e) => { const x = Math.min(999999, Math.max(0, Math.round(Number(e.target.value) || 0))); setD((y) => (typeof cle === "number" ? { ...y, etapes: y.etapes.map((z, i) => (i === cle ? x : z)) as Delegation["etapes"] } : { ...y, [cle]: x })); }} />;
  };
  const article = (cle: "factures" | "relances" | "rendezvous", nom: string, corps: ReactNode) => (
    <li data-eteinte={!d[cle] || undefined}>
      <label className="interrupteur"><input type="checkbox" role="switch" checked={d[cle]} onChange={(e) => setD({ ...d, [cle]: e.target.checked })} /><strong>{nom}</strong></label>
      <div inert={!d[cle]}>{corps}</div>
    </li>
  );

  if (!jour || !n) return (
    <main id="contenu" className="routines" data-heure="jour">
      <section className="delegation">
        <h1><span>Signez une fois.</span> <span>Il s&apos;occupe de la journée.</span></h1>
        <p>Vous fixez les limites. Dedans, il lit vos mails et agit seul. Dehors, il vous demande.</p>
        <ol>
          {article("factures", "Les factures", <>
            <p>Il lit chaque facture reçue, la contrôle et la saisit seul jusqu&apos;à {trou("plafond", "Montant maximum d'une facture saisie seul, en euros")} €. Au-dessus, il vous demande, sauf si elle correspond exactement à une commande.</p>
            <label><input type="checkbox" checked={d.prevenir} onChange={(e) => setD({ ...d, prevenir: e.target.checked })} />Répondre au fournisseur</label>
            <label><input type="checkbox" checked={d.echeances} onChange={(e) => setD({ ...d, echeances: e.target.checked })} />Noter la date de paiement dans l&apos;agenda</label>
          </>)}
          {article("relances", "Les devis sans réponse", <p>Chaque matin à 9 h, il relance après {trou(0, "Première relance, en jours")} puis {trou(1, "Deuxième relance, en jours")} jours, et vous note un appel après {trou(2, "Appel, en jours")} jours. Il vous demande au-dessus de {trou("plafondDevis", "Montant maximum d'un devis relancé seul, en euros")} €.</p>)}
          {article("rendezvous", "Les rendez-vous", <p>Il lit les demandes, regarde votre agenda et réserve entre {trou("debut", "Début des rendez-vous, en heures")} h et {trou("fin", "Fin des rendez-vous, en heures")} h. Si l&apos;heure est prise, il en propose deux autres.</p>)}
        </ol>
        <label className="toujours">Me demander toujours pour<input type="text" maxLength={80} placeholder="un nom de fournisseur" value={d.toujours} onChange={(e) => setD({ ...d, toujours: e.target.value })} /></label>
        <p className="routines-note">Un IBAN qui change, un fournisseur inconnu ou une information absente vous reviennent toujours, quel que soit le montant.</p>
        {souci && <p className="erreur-texte" role="alert">{souci}</p>}
        <div className="signer-bas"><Trace chemins={paraphe} className="fixe" /><button type="button" className="encre" disabled={!!souci} onClick={lancer}>Signer et lancer la journée</button></div>
      </section>
      <aside className="propre"><h2>Une tâche rien qu&apos;à vous ?</h2><p>Montrez-la une fois dans votre logiciel. Il la refera sur chaque nouvelle ligne.</p><Link className="bouton" href="/montrer">Lui montrer</Link></aside>
    </main>
  );

  const attendent = jour.etat.passages.filter((p) => p.etat === "attend");
  return (
    <main id="contenu" className="routines encours" data-heure={jour.minute > 960 ? "nuit" : "jour"}>
      <header className="cadran">
        <h1 ref={titre} tabIndex={-1}><time>{horloge(jour.minute)}</time></h1>
        <p role="status">{finie ? "La journée est finie. " : ""}{n.recus === 0 ? "Il attend le premier message." : <><strong>{n.seuls} {n.seuls > 1 ? "réglés" : "réglé"} sans vous</strong>, {n.attendent ? `${n.attendent} qui ${n.attendent > 1 ? "attendent" : "attend"} votre signature` : "rien à signer"}.</>}</p>
        <div className="actions">
          {!finie && <><button type="button" onClick={() => setMarche(!marche)}>{marche ? "Mettre en pause" : "Reprendre"}</button><button type="button" className="lien" onClick={() => avancer(FIN)}>Aller au soir</button></>}
          <button type="button" className="lien" onClick={revenir}>Changer les limites</button>
        </div>
        <i aria-hidden="true" style={{ transform: `scaleX(${(jour.minute - OUVRE) / (FIN - OUVRE)})` }} />
      </header>
      <section className="attente" aria-label="Vous attendent">
        <h2>{attendent.length ? "À vous." : "Rien à signer."}</h2>
        {!attendent.length && <p className="attente-vide">{finie ? "Tout est réglé." : "Faites autre chose. Il vous appellera ici s'il a un doute."}</p>}
        {attendent.map((p) => <Bon key={p.id} p={p} trancher={trancher} />)}
      </section>
      <section className="arrivees" aria-label="Sa journée">
        <h2>Sa journée</h2>
        <ol>{[...jour.etat.passages].reverse().map((p) => (
          <li key={p.id} data-etat={p.etat}><details>
            <summary><time>{horloge(p.minute)}</time><span><strong>{insecable(p.titre)}</strong>{insecable(p.raison)}</span><em>{MOTS[p.etat]}</em></summary>
            <div className="dedans">
              {(p.etat === "seul" || p.etat === "signe") && p.actions.length > 0 && <><h3>Ce qu&apos;il a fait</h3><ul>{p.actions.map((a, i) => <li key={i}><b>{NOMS[a.vers]}</b> {insecable(dire(a))}{a.vers === "messagerie" && <pre>{a.valeurs.texte}</pre>}</li>)}</ul></>}
              {p.controles.length > 0 && <><h3>Ce qu&apos;il a vérifié</h3><ul>{p.controles.map((c) => <li key={c.nom}><b>{c.nom}</b> {insecable(c.detail)}</li>)}</ul></>}
              {p.message && <><h3>Le message reçu</h3><p>{p.message.de.nom}, {p.message.de.email || "sans adresse"}</p><pre>{p.message.objet}{"\n\n"}{p.message.texte}</pre></>}
            </div>
          </details></li>
        ))}</ol>
      </section>
      <section className="suite">
        <Apporter recevoir={(m) => setJour((j) => j && { ...j, etat: recevoir(j.etat, { ...m, id: `v${j.etat.passages.length}`, minute: j.minute }, d) })} />
        <div className="emporter-jour">
          <h2>À emporter</h2>
          <ul>
            {(Object.keys(DESTINATIONS) as IdDestination[]).map((v) => { const r = enResultats(jour.etat, v); return r.length > 0 && <li key={v}><span>{NOMS[v]}, {r.length} {r.length > 1 ? "éléments" : "élément"}</span><button type="button" onClick={() => { const l = preparerLivrable(v, r); if (l) telecharger(l); }}>Télécharger</button></li>; })}
            <li><span>La preuve de la journée</span><button type="button" disabled={!n.recus} onClick={prouver}>Dresser le procès-verbal</button></li>
            <li><span>La routine des factures, à faire tourner jour et nuit dans n8n</span><button type="button" onClick={() => telecharger({ nom: "paraphe-routine-factures.json", type: "application/json", contenu: JSON.stringify(routineN8n(d), null, 2) })}>Télécharger pour n8n</button></li>
          </ul>
          <p className="routines-note">Cette journée est un exemple : les quatorze mails et les sociétés sont inventés, et rien ne part d&apos;ici. Les règles, elles, sont les mêmes que dans le fichier n8n. Il restera à y relier votre boîte mail.</p>
        </div>
      </section>
      {pv && <section className="preuve-jour" ref={(x) => { x?.scrollIntoView({ block: "start" }); }}><FeuilleProcesVerbal pv={pv} /><div className="actions"><button type="button" onClick={() => telecharger({ nom: "proces-verbal-paraphe.json", type: "application/json", contenu: JSON.stringify(pv, null, 2) })}>Télécharger la preuve</button></div></section>}
    </main>
  );
}

function Bon({ p, trancher }: { p: Passage; trancher: (p: Passage, oui: boolean, ajout?: Record<string, string>) => string | null }) {
  const [ajout, setAjout] = useState<Record<string, string>>({});
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <form className="bon" onSubmit={(e) => { e.preventDefault(); setErreur(trancher(p, true, ajout)); }} data-danger={p.danger || undefined}>
      <h3>{insecable(p.titre)}</h3>
      <p className={p.danger ? "bon-motif" : "bon-raison"}>{insecable(p.raison)}</p>
      <dl>{p.lu.filter((x) => x.valeur).map((x) => <div key={x.libelle}><dt>{x.libelle}</dt><dd>{x.valeur}</dd></div>)}</dl>
      {p.manque.map((k) => <label key={k} className="bon-champ">{MANQUES[k]}<input required value={ajout[k] ?? ""} onChange={(e) => setAjout({ ...ajout, [k]: e.target.value })} /></label>)}
      {erreur && <p className="erreur-texte" role="alert">{erreur}</p>}
      <div className="bon-actions"><button type="submit" className="encre">{p.danger ? "Signer quand même" : "Signer"}</button><button type="button" onClick={() => trancher(p, false)}>Refuser</button></div>
    </form>
  );
}

function Apporter({ recevoir }: { recevoir: (m: Omit<Message, "id" | "minute">) => void }) {
  const [texte, setTexte] = useState("");
  const [dit, setDit] = useState<string | null>(null);
  const [survol, setSurvol] = useState(false);
  const de = { nom: "Vous", email: "" };
  const lire = (t: string) => { recevoir({ de, objet: "Document apporté", texte: t }); setTexte(""); setDit("C'est lu. La réponse est en haut de sa journée."); };
  const ouvrir = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 10_000_000) { setDit("Ce fichier dépasse 10 Mo."); return; }
    try {
      const o = new Uint8Array(await f.arrayBuffer()), tete = new TextDecoder().decode(o.slice(0, 5));
      const xml = tete === "%PDF-" ? await xmlDuPdf(o) : /\.xml$/i.test(f.name) ? new TextDecoder().decode(o) : null;
      if (xml) { recevoir({ de, objet: f.name, texte: "", piece: { nom: f.name, xml } }); setDit("C'est lu. La réponse est en haut de sa journée."); }
      else if (tete === "%PDF-") setDit("Ce PDF n'est pas une facture électronique (Factur-X). Copiez son texte et collez-le ici.");
      else lire(new TextDecoder().decode(o).slice(0, 20_000));
    } catch { setDit("Je n'arrive pas à lire ce fichier."); }
  };
  return (
    <div className={`apporter-facture ${survol ? "survol" : ""}`} onDragOver={(e) => { e.preventDefault(); setSurvol(true); }} onDragLeave={() => setSurvol(false)} onDrop={(e) => { e.preventDefault(); setSurvol(false); void ouvrir(e.dataTransfer.files[0]); }}>
      <h2>Essayez avec une vraie facture</h2>
      <label htmlFor="facture">Collez le texte d&apos;une facture, ou déposez une facture électronique (PDF Factur-X ou XML). Elle reste dans cette page.</label>
      <textarea id="facture" rows={5} value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={20000} spellCheck={false} />
      {dit && <p role="status">{dit}</p>}
      <div className="actions"><button type="button" disabled={!texte.trim()} onClick={() => lire(texte)}>Lui donner</button>
        <label className="apport-fichier">Ouvrir un fichier<input className="lecteur" type="file" accept=".pdf,.xml,.txt" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void ouvrir(f); }} /></label></div>
    </div>
  );
}
