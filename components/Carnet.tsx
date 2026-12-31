"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { Geste, TableauLu } from "@/lib/gestes/page";
import { type Demande, type Etape, type Forme, type Rangee, type Reponse, type Tache, apprendre, cleDe, colonnesDe, enClair, enRangees, nomDe, ranger, refaire, verifierTache } from "@/lib/gestes/tache";
import type { Armoire, Gardee } from "@/lib/gestes/gardee";
import { type Terrain, nouvelles } from "@/lib/gestes/terrain";
import { type EtatLigne, type Resultat, resumer } from "@/lib/moteur";
import type { Constat } from "@/lib/proces-verbal";
import { insecable } from "@/lib/recette";
import Signature from "./Signature";

export interface Depart { tableau: TableauLu; source: Tache["source"]; depart: string }
export interface Fini { gardee: Gardee; resultats: Resultat[]; constat: Constat; message: string }
type Phase = "accueil" | "montre" | "compris" | "refait" | "fini";
interface Brouillon { tableau: TableauLu; rangees: Rangee[]; exemple: number; source: Tache["source"]; depart: string }
const ETATS: Record<EtatLigne, string> = { faite: "Faite", deja: "Déjà là", passee: "Passée", incomplete: "Incomplète", a_verifier: "À vérifier", echec: "Échec" };
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const pluriel = (n: number, un: string, des: string) => `${n} ${n > 1 ? des : un}`;

function dire(g: Geste): string {
  const nom = `« ${g.repere.libelle || "sans nom"} »`;
  switch (g.type) {
    case "ecrire": return `Écrire dans ${nom}`;
    case "choisir": return `Choisir dans ${nom}`;
    case "cocher": return `${g.valeur === "oui" ? "Cocher" : "Décocher"} ${nom}`;
    case "entree": return `Appuyer sur Entrée dans ${nom}`;
    case "secret": return `Vous laisser taper ${nom}`;
    default: return `Cliquer sur ${nom}`;
  }
}

/** Le carnet de Paraphe : il regarde une fois, dit ce qu'il a compris, puis refait. Le même ici et dans l'extension. */
export default function Carnet({ terrain, armoire, paraphe, accueil, enPhase, montrerPourMoi, surSigne, surFini, apres, heures, auto, visite }: {
  terrain: Terrain; armoire: Armoire; paraphe: readonly string[];
  accueil: (o: { commencer: (d: Depart) => Promise<void>; gardees: ReactNode; erreur: ReactNode }) => ReactNode;
  enPhase?: (p: Phase) => void; montrerPourMoi?: (r: Rangee) => Promise<void>; surSigne?: () => void; surFini?: (f: Fini) => void;
  apres?: (f: Fini, reprendre: (g: Gardee) => void) => ReactNode;
  /** L'extension sait se réveiller à une heure donnée ; une page web, non. */ heures?: boolean; /** Une tâche apprise à refaire tout de suite. */ auto?: string; /** La démonstration se joue seule, du premier geste jusqu'au bout. */ visite?: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("accueil");
  const [base, setBase] = useState<Brouillon | null>(null);
  const [gestes, setGestes] = useState<Geste[]>([]);
  const [tache, setTache] = useState<Tache | null>(null);
  const [seul, setSeul] = useState(false);
  const [sans, setSans] = useState<Set<number>>(new Set());
  const [aFaire, setAFaire] = useState<Rangee[]>([]);
  const [resultats, setResultats] = useState<Resultat[]>([]);
  const [ici, setIci] = useState<{ nom: string; etape: string } | null>(null);
  const [demande, setDemande] = useState<Demande | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [fini, setFini] = useState<Fini | null>(null);
  const [gardees, setGardees] = useState<Gardee[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const titre = useRef<HTMLHeadingElement>(null), liste = useRef<HTMLOListElement>(null);
  const cesser = useRef<(() => void) | null>(null);
  const avant = useRef<{ debut: string[]; clic: string[] | null }>({ debut: [], clic: null });
  const repondre = useRef<((r: Reponse) => void) | null>(null), taper = useRef<(() => void) | null>(null);
  const arret = useRef<AbortController | null>(null);
  const chrono = useRef({ debut: 0, vous: 0 });

  const aller = useCallback((p: Phase) => { setPhase(p); setErreur(null); enPhase?.(p); }, [enPhase]);
  const relire = useCallback(() => armoire.lire().then(setGardees, () => {}), [armoire]);
  useEffect(() => { void relire(); }, [relire]);
  useEffect(() => { titre.current?.focus({ preventScroll: true }); titre.current?.closest(".carnet-page")?.scrollTo({ top: 0 }); }, [phase]);
  useEffect(() => { liste.current?.lastElementChild?.scrollIntoView({ block: "nearest" }); }, [gestes]);
  useEffect(() => () => { cesser.current?.(); arret.current?.abort(); }, []);

  const observer = async (b: Brouillon) => {
    cesser.current?.();
    setGestes([]); avant.current = { debut: [], clic: null };
    await terrain.ouvrir(b.depart);
    avant.current.debut = await terrain.lignes();
    cesser.current = await terrain.ecouter((g, l) => {
      if (g.type === "cliquer" || g.type === "entree") avant.current.clic = l;
      setGestes((v) => ranger([...v, g]));
    });
    chrono.current.debut = Date.now();
  };
  const commencer = async (d: Depart) => {
    const rangees = enRangees(d.tableau);
    if (!rangees.length) { setErreur("Ce tableau n'a aucune ligne."); return; }
    // La ligne la plus remplie fait le meilleur exemple.
    const pleines = rangees.map((r) => Object.values(r).filter(Boolean).length);
    const b = { ...d, rangees, exemple: pleines.indexOf(Math.max(...pleines)) };
    setBase(b); setSans(new Set()); setTache(null);
    try { await observer(b); aller("montre"); } catch (e) { setErreur(message(e)); }
  };
  const essayer = async (f: () => Promise<unknown>) => { setErreur(null); setOccupe(true); try { await f(); } catch (e) { setErreur(message(e)); } finally { setOccupe(false); } };

  const clics = gestes.filter((g) => g.type === "cliquer" || g.type === "entree").length;
  const comprendre = () => essayer(async () => {
    chrono.current.vous = Date.now() - chrono.current.debut;
    const apresLui = await terrain.lignes();
    cesser.current?.(); cesser.current = null;
    const t = apprendre({ gestes, exemple: base!.rangees[base!.exemple]!, rangees: base!.rangees, depart: base!.depart, avant: avant.current.clic ?? avant.current.debut, apres: apresLui, source: base!.source, titre: base!.tableau.titre });
    const souci = verifierTache(t);
    setTache(t); aller("compris"); setErreur(souci);
  });

  const exemple = base?.rangees[base.exemple];
  const modifier = (i: number, e: Partial<Etape> | null) => {
    const t = { ...tache!, etapes: e ? tache!.etapes.map((x, k) => (k === i ? { ...x, ...e } : x)) : tache!.etapes.filter((_, k) => k !== i) };
    setTache(t); setErreur(verifierTache(t));
  };
  const lancer = async (g: Gardee, rangees: Rangee[]) => {
    const ac = new AbortController(), debut = new Date();
    arret.current = ac;
    setTache(g.tache); setAFaire(rangees); setResultats([]); setFini(null); aller("refait");
    const faites = new Set(g.faites);
    const calme = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const r = await refaire(g.tache, rangees, {
      poste: terrain, signal: ac.signal, rythme: () => (calme ? 40 : 190), seul: g.seul,
      demander: (d) => new Promise((ok) => { repondre.current = (x) => { repondre.current = null; setDemande(null); if (x === "signer" || x === "tout_signer") surSigne?.(); ok(x); }; setDemande(d); }),
      secret: (l) => new Promise((ok) => { taper.current = () => { taper.current = null; setSecret(null); ok(); }; setSecret(l); }),
      surLigne: (_, nom, etape) => setIci({ nom, etape }),
      surResultat: (x, cle) => { setResultats((v) => [...v, x]); if (["faite", "deja", "a_verifier"].includes(x.etat)) faites.add(cle); },
    });
    arret.current = null; setIci(null);
    const n = r.resultats.filter((x) => x.etat === "faite").length;
    const suite: Gardee = { ...g, faites: [...faites], dernier: { quand: new Date().toISOString(), faites: n, reste: r.resultats.length - n } };
    await armoire.ranger(suite).catch(() => {});
    void relire();
    const f: Fini = { gardee: suite, resultats: r.resultats, message: r.message ?? resumer(r.resultats), constat: {
      version: 1, titre: g.tache.titre, conditions: [], debut: debut.toISOString(), fin: new Date().toISOString(), paraphe: [...paraphe],
      lignes: r.resultats.map((x) => ({ nom: x.nom, etat: x.etat, detail: x.detail, accord: x.accord ?? null, contenu: Object.entries(x.contenu ?? {}).map(([libelle, valeur]) => ({ libelle, valeur })) })),
    } };
    setFini(f); aller("fini"); surFini?.(f);
  };
  const reprendre = (g: Gardee) => essayer(async () => {
    chrono.current.vous = 0;
    const r = await nouvelles(g, terrain);
    if (!r.length) { setErreur(`Rien de nouveau dans « ${g.tache.titre} » : tout est déjà fait.`); return; }
    await lancer(g, r);
  });
  const parti = useRef(false);
  useEffect(() => {
    if (!auto || parti.current) return;
    parti.current = true;
    void armoire.lire().then((l) => { const g = l.find((x) => x.id === auto); if (g) void reprendre(g); });
  });
  // La visite avance d'elle-même, avec le temps de lire à chaque étape.
  const guide = useRef(() => {});
  guide.current = () => {
    if (phase === "montre" && !gestes.length && exemple) void essayer(() => montrerPourMoi?.(exemple) ?? Promise.resolve());
    else if (phase === "montre" && clics) void comprendre();
    else if (phase === "compris" && !seul) setSeul(true);
    else if (phase === "compris" && choisies.length) partir();
  };
  useEffect(() => {
    if (!visite || !["montre", "compris"].includes(phase) || (phase === "montre" && gestes.length > 0 && !clics)) return;
    const t = setTimeout(() => guide.current(), phase === "compris" ? 2600 : 1300);
    return () => clearTimeout(t);
  }, [visite, phase, gestes.length === 0, clics > 0, seul]); // eslint-disable-line react-hooks/exhaustive-deps
  const stop = () => { arret.current?.abort(); repondre.current?.("arreter"); taper.current?.(); };
  const vers = (g: Gardee, plus: Partial<Gardee>) => essayer(async () => { await armoire.ranger({ ...g, ...plus }); await relire(); });

  const partir = () => { if (seul) surSigne?.(); void lancer({ id: crypto.randomUUID(), tache: tache!, faites: [cleDe(tache!, exemple!)], seul, heure: null, dernier: null }, choisies.map((x) => x.r)); };
  const autres = base ? base.rangees.map((r, i) => ({ r, i })).filter(({ i }) => i !== base.exemple) : [];
  const choisies = autres.filter(({ i }) => !sans.has(i));
  const souci = erreur && <p className="erreur-texte" role="alert">{insecable(erreur)}</p>;

  if (phase === "accueil") {
    return <div className="carnet-page">{accueil({ commencer, erreur: souci, gardees: gardees.length > 0 && (
      <section className="gardees" aria-label="Tâches apprises">
        <h3>Ce qu&apos;il sait déjà faire</h3>
        <ul>{gardees.map((g) => (
          <li key={g.id}>
            <strong>{g.tache.titre}</strong>
            <span>{g.dernier ? `Dernière fois le ${new Date(g.dernier.quand).toLocaleDateString("fr-FR")} : ${pluriel(g.dernier.faites, "ligne faite", "lignes faites")}.` : "Pas encore refaite."}</span>
            {heures && g.tache.source && (
              <label className="gardee-heure"><input type="checkbox" checked={!!g.heure} onChange={(e) => void vers(g, { heure: e.target.checked ? "08:30" : null })} />Tous les jours{g.heure && <> à <input type="time" aria-label="Heure" value={g.heure} onChange={(e) => e.target.value && void vers(g, { heure: e.target.value })} /></>}</label>
            )}
            <div className="actions">
              {g.tache.source && <button type="button" disabled={occupe} onClick={() => void reprendre(g)}>Faire les nouvelles lignes</button>}
              <button type="button" className="lien" disabled={occupe} onClick={() => void essayer(async () => { await armoire.enlever(g.id); await relire(); })}>Oublier</button>
            </div>
          </li>
        ))}</ul>
      </section>
    ) })}</div>;
  }

  return (
    <div className="carnet-page" data-phase={phase}>
      {phase === "montre" && exemple && <>
        <h2 ref={titre} tabIndex={-1}>À vous, une seule fois.</h2>
        <p className="carnet-aide">Faites cette ligne dans le site. Cliquez dans un champ, puis sur une valeur ici : elle s&apos;écrit toute seule. Terminez par le bouton qui enregistre.</p>
        <div className="valeurs" role="group" aria-label="Valeurs de la ligne">
          {Object.entries(exemple).map(([c, v]) => v && <button key={c} type="button" onPointerDown={(e) => e.preventDefault()}
            onClick={() => void terrain.poser(v).then((ok) => setErreur(ok ? null : "Cliquez d'abord dans un champ du site, puis sur la valeur."), (e) => setErreur(message(e)))}><span>{c}</span>{v}</button>)}
        </div>
        <section className="vu" aria-live="polite">
          <h3>{gestes.length ? "J'ai vu" : "Je regarde"}</h3>
          <ol ref={liste}>{gestes.map((g, i) => <li key={i} data-type={g.type}><span>{insecable(dire(g))}</span>{(g.type === "ecrire" || g.type === "choisir") && <strong>{g.valeur}</strong>}</li>)}</ol>
        </section>
        {souci}
        <div className="actions">
          <button type="button" className="encre" disabled={!clics || occupe} onClick={() => void comprendre()}>J&apos;ai fini</button>
          {gestes.length > 0 ? <button type="button" className="lien" disabled={occupe} onClick={() => void essayer(() => observer(base!))}>Recommencer</button>
            : montrerPourMoi && <button type="button" className="lien" disabled={occupe} onClick={() => void essayer(() => montrerPourMoi(exemple))}>Montrer à ma place</button>}
          <button type="button" className="lien" disabled={occupe} onClick={() => { cesser.current?.(); cesser.current = null; aller("accueil"); }}>Annuler</button>
        </div>
      </>}

      {phase === "compris" && tache && base && <>
        <h2 ref={titre} tabIndex={-1}>Voilà ce que j&apos;ai compris.</h2>
        <ol className="compris">
          {tache.etapes.map((e, i) => {
            const c = e.valeur.length === 1 && typeof e.valeur[0] !== "string" ? e.valeur[0]! : null, libre = e.geste.type === "ecrire" || e.geste.type === "choisir";
            return (
              <li key={i}>
                <span>{insecable(dire(e.geste))}{e.ligne.length > 0 && <> sur la ligne de <em>{colonnesDe(e.ligne)[0]}</em></>}</span>
                {libre && (colonnesDe(e.valeur).length > 0 && !c ? <p className="modele">{e.valeur.map((m, k) => (typeof m === "string" ? m : <em key={k}>{m.colonne}</em>))}</p> : (
                  <select aria-label={`Valeur de ${e.geste.repere.libelle}`} value={c ? c.colonne : ""} onChange={(x) => modifier(i, { valeur: x.target.value ? [{ colonne: x.target.value, forme: (e.geste.iso ? "iso" : "tel") satisfies Forme }] : [e.geste.valeur] })}>
                    <option value="">Toujours « {e.geste.valeur.slice(0, 40)} »</option>
                    {tache.colonnes.map((k) => <option key={k} value={k}>{k}</option>)}
                  </select>))}
                {e.accord && <strong className="accord">{seul ? "Couvert par votre signature" : "Je vous demande avant"}</strong>}
                <button type="button" className="croix" aria-label={`Enlever : ${dire(e.geste)}`} onClick={() => modifier(i, null)}><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg></button>
              </li>
            );
          })}
        </ol>
        <p className="carnet-aide">{tache.preuve.length ? <>Pour être sûr que c&apos;est fait, je chercherai sur la page : <em>{enClair(tache.preuve).replace(/\]\s*\[/g, ", ").replace(/[[\]]/g, "").slice(0, 90)}</em></> : "Je n'ai vu aucune confirmation sur la page : je m'arrêterai après deux lignes, pour que vous vérifiiez."}</p>
        <details className="lignes-choix"><summary>{pluriel(choisies.length, "ligne à faire", "lignes à faire")} sur {autres.length}</summary>
          <ul>{autres.map(({ r, i }) => <li key={i}><label><input type="checkbox" checked={!sans.has(i)} onChange={() => setSans((s) => { const n = new Set(s); if (!n.delete(i)) n.add(i); return n; })} /><span>{Object.values(r).filter(Boolean).slice(0, 4).join(", ")}</span></label></li>)}</ul>
        </details>
        <fieldset className="autonomie">
          <legend>Pour les autres lignes</legend>
          <label><input type="radio" name="seul" checked={!seul} onChange={() => setSeul(false)} /><span><strong>Je signe chaque ligne</strong>Il remplit, vous lisez, vous signez.</span></label>
          <label><input type="radio" name="seul" checked={seul} onChange={() => setSeul(true)} /><span><strong>Je signe une fois, il finit seul</strong>Il ne revient vers vous que si quelque chose change, ou pour payer, virer ou supprimer.</span></label>
        </fieldset>
        {souci}
        <div className="actions">
          <button type="button" className="encre" disabled={!!erreur || !choisies.length} onClick={partir}>
            {seul ? `Signer et lancer ${choisies.length > 1 ? `les ${choisies.length} lignes` : "la ligne"}` : `Refaire sur ${choisies.length > 1 ? `les ${choisies.length} autres lignes` : "l'autre ligne"}`}</button>
          <button type="button" className="lien" onClick={() => void essayer(async () => { await observer(base); aller("montre"); })}>Montrer de nouveau</button>
        </div>
      </>}

      {phase === "refait" && tache && <>
        <h2 ref={titre} tabIndex={-1}>{demande ? "Il attend votre signature." : secret ? "À vous de taper." : "Il refait tout seul."}</h2>
        {demande ? <Signature demande={{ ...demande, action: `cliquer sur « ${demande.bouton} »`, motif: demande.motif ?? undefined, contenu: demande.contenu.map((c) => ({ ...c, long: c.valeur.length > 80 })) }} trancher={(d) => repondre.current?.(d)} paraphe={paraphe} />
          : secret ? <div className="bon"><p>Tapez « {secret} » dans le site. Je ne lis pas les mots de passe et je n&apos;en garde aucun.</p><div className="bon-actions"><button type="button" className="encre" onClick={() => taper.current?.()}>C&apos;est tapé</button></div></div>
            : <p className="carnet-aide" role="status"><strong>{ici?.nom}</strong><br />{insecable(ici?.etape ?? "")}</p>}
        <ol className="avance">{aFaire.map((r, i) => <li key={i} data-etat={resultats[i]?.etat ?? (i === resultats.length ? "ici" : "")}><span>{nomDe(tache, r)}</span><em>{resultats[i] ? ETATS[resultats[i]!.etat] : i === resultats.length ? "En cours" : ""}</em></li>)}</ol>
        <div className="actions"><button type="button" className="stop" onClick={stop}>Arrêter</button></div>
      </>}

      {phase === "fini" && fini && <>
        <h2 ref={titre} tabIndex={-1}>{fini.resultats.every((r) => r.etat === "faite" || r.etat === "deja") ? "C'est fait." : "J'ai fini ce que je pouvais."}</h2>
        <p className="carnet-aide">{insecable(fini.message)}{!visite && chrono.current.vous > 1500 && ` Vous lui avez montré en ${Math.round(chrono.current.vous / 1000)} secondes.`}</p>
        <ol className="avance">{fini.resultats.map((r, i) => <li key={i} data-etat={r.etat}><span>{r.nom}{r.etat !== "faite" && <small>{insecable(r.detail)}</small>}</span><em>{ETATS[r.etat]}</em></li>)}</ol>
        {souci}
        {apres?.(fini, (g) => void reprendre(g))}
        <div className="actions"><button type="button" className="lien" onClick={() => aller("accueil")}>Retour aux tâches</button></div>
      </>}
    </div>
  );
}
