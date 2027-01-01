"use client";

import Link from "next/link";
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { estExcel, lireExcel } from "@/lib/excel";
import { decoder, lireFichier } from "@/lib/fichier";
import { ETATS, dire } from "@/lib/gestes/dire";
import type { Geste, TableauLu } from "@/lib/gestes/page";
import { type Rangee, colonnesDe } from "@/lib/gestes/tache";
import { lireParaphe } from "@/lib/memoire";
import { demander, voeu } from "@/lib/monde/etat";
import { type Flow, laisseTrace } from "@/lib/navigateur/flow";
import type { Etat, Passage } from "@/lib/navigateur/service";
import { insecable } from "@/lib/recette";
import { EXEMPLE_CHEMINS } from "@/lib/trace";
import Ecran from "./Ecran";
import Signature from "./Signature";

type Commander = (c: string, o?: object) => Promise<Record<string, unknown> | null>;
const ecrit = (g: Geste) => g.type === "ecrire" || g.type === "choisir";
const pluriel = (n: number, un: string, des: string) => `${n} ${n > 1 ? des : un}`;
const hote = (u: string) => { try { return new URL(u).host.replace(/^www\./, ""); } catch { return ""; } };
/** « site.com » suffit. */
const completer = (t: string) => { const u = t.trim(); return /^[a-z][a-z0-9+.-]*:\/\//i.test(u) ? u : `${/^(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(u) ? "http" : "https"}://${u}`; };

/** « ferme » : on sait déjà, à la mise en ligne, qu'aucun Chrome n'est disponible ici. */
export default function Navigateur({ ferme = false }: { ferme?: boolean }) {
  const image = useRef<HTMLImageElement>(null), derniere = useRef("");
  const [etat, setEtat] = useState<Etat | null>(null);
  const [lien, setLien] = useState<"attente" | "la" | "coupe" | "refuse">("attente");
  const [erreur, setErreur] = useState<string | null>(null);
  const [paraphe, setParaphe] = useState<readonly string[]>(EXEMPLE_CHEMINS);
  /** La réponse à « Enregistrer ce flow ? » vaut pour les étapes de ce moment-là. */
  const [plusTard, setPlusTard] = useState(-1), [formulaire, setFormulaire] = useState(-1);
  const [garde, setGarde] = useState<string | null>(null);

  useEffect(() => { setParaphe(lireParaphe() ?? EXEMPLE_CHEMINS); }, []);
  useEffect(() => {
    if (ferme) return;
    const s = new EventSource("/api/navigateur/flux");
    s.addEventListener("etat", (e) => { setEtat(JSON.parse((e as MessageEvent<string>).data) as Etat); setLien("la"); });
    s.addEventListener("image", (e) => { derniere.current = `data:image/jpeg;base64,${(e as MessageEvent<string>).data}`; if (image.current) image.current.src = derniere.current; });
    s.onerror = () => setLien(s.readyState === EventSource.CLOSED ? "refuse" : "coupe");
    return () => s.close();
  }, [ferme]);
  const poserImage = useCallback((el: HTMLImageElement | null) => { image.current = el; if (el && derniere.current) el.src = derniere.current; }, []);
  useEffect(() => { poserImage(image.current); });

  const commander = useCallback<Commander>(async (c, o = {}) => {
    try {
      const r = await fetch("/api/navigateur", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ c, ...o }) });
      const v = (await r.json()) as Record<string, unknown>;
      if (!r.ok) { setErreur(String(v.erreur ?? "Quelque chose n'a pas marché.")); return null; }
      if (c !== "entrer") setErreur(null);
      return v;
    } catch { setErreur("Paraphe ne répond plus. Vérifiez qu'il tourne toujours sur cet ordinateur."); return null; }
  }, []);
  const envoyer = useCallback((liste: unknown) => commander("entrer", { liste }), [commander]);

  if (ferme || lien === "refuse") return <Ferme />;
  const p = etat?.passage ?? null, travaille = !!p && !p.fini;
  const n = etat?.gestes.length ?? 0;
  return (
    <Cadre panneau={etat && (
      p ? <Passe p={p} paraphe={paraphe} commander={commander} erreur={erreur} />
        : formulaire === etat.revision && n ? <Formulaire etat={etat} commander={commander} erreur={erreur} retour={() => setFormulaire(-1)} fait={(nom) => { setFormulaire(-1); setGarde(nom); }} />
          : n ? <Etapes etat={etat} commander={commander} erreur={erreur} demande={plusTard !== etat.revision} oui={() => { setGarde(null); setFormulaire(etat.revision); }} non={() => setPlusTard(etat.revision)} />
            : <Accueil etat={etat} commander={commander} erreur={erreur} garde={garde} />
    )}>
      <Barre etat={etat} commander={commander} travaille={travaille} />
      {etat?.note && <p className="ecran-note" role="status">{etat.note}<button type="button" onClick={() => void commander("lireNote")}>Compris</button></p>}
      {lien === "coupe" && <p className="ecran-note" role="alert">Paraphe ne répond plus. Je réessaie…</p>}
      {etat?.ouvert ? <Ecran image={image} etat={etat} envoyer={envoyer} bloque={travaille && !p?.demande && !p?.secret} choisir={(rang) => void commander("choisir", { rang })} trancher={(oui, texte) => void commander("trancher", { oui, ...(texte !== undefined && { texte }) })} />
        : <Vide attente={!etat} ouvre={!!etat?.charge} commander={commander} />}
    </Cadre>
  );
}

/** En ligne, aucun Chrome à piloter : on montre ce que fait cette page, et comment l'avoir chez soi. */
function Ferme() {
  return (
    <main id="contenu" className="navigateur-ferme" data-heure="nuit">
      <div>
        <h1>Vos vrais sites, ouverts ici</h1>
        <p>Collez un lien et travaillez comme d&apos;habitude. Paraphe note chaque étape, puis refait la tâche avec d&apos;autres valeurs, avec un fichier Excel, ou chaque jour à l&apos;heure choisie.</p>
        <p>Cette page pilote le Chrome de votre ordinateur. En ligne, elle n&apos;y a pas accès : vos comptes restent chez vous.</p>
        <div className="actions"><Link className="bouton" href="/montrer">Essayer sur un site d&apos;entraînement</Link></div>
        <details><summary>L&apos;avoir sur mon ordinateur</summary><ol><li>Installez Node.js 22 et Google Chrome.</li><li>Dans le dossier de Paraphe, lancez <code>npm ci</code>, <code>npm run build</code>, puis <code>npm start</code>.</li><li>Ouvrez <code>http://localhost:3000/navigateur</code>.</li></ol></details>
      </div>
      <picture>
        <source media="(max-width:600px)" srcSet="/captures/navigateur-h.webp" width={780} height={1884} />
        <img src="/captures/navigateur.webp" width={2000} height={1164} decoding="async" alt="Un site de comptabilité ouvert dans Paraphe : il a rempli une facture et attend une signature avant d'enregistrer." />
      </picture>
    </main>
  );
}
function Cadre({ children, panneau }: { children: ReactNode; panneau?: ReactNode }) {
  return (
    <main id="contenu" className="naviguer" data-heure="nuit" data-seul={panneau === undefined || undefined}>
      <h1 className="lecteur">Ouvrir un site et enregistrer un flow</h1>
      <section className="plan" aria-label="Le site"><div className="toile"><div className="navigateur">{children}</div></div></section>
      {panneau !== undefined && <section className="carnet-colonne" aria-label="Le flow">{panneau || <p className="carnet-aide carnet-page">Je me prépare…</p>}</section>}
    </main>
  );
}

function Adresse({ valeur, commander, inactif, children }: { valeur: string; commander: Commander; inactif: boolean; children: (pret: boolean) => ReactNode }) {
  const [texte, setTexte] = useState(valeur), [tape, setTape] = useState(false);
  useEffect(() => { if (!tape) setTexte(valeur); }, [valeur, tape]);
  const partir = (e: FormEvent) => { e.preventDefault(); if (!texte.trim()) return; setTape(false); (document.activeElement as HTMLElement | null)?.blur(); void commander("ouvrir", { url: completer(texte) }); };
  return (
    <form className="adresse-champ" onSubmit={partir}>
      <input type="text" inputMode="url" aria-label="Adresse du site" placeholder="exemple.com" autoComplete="off" autoCapitalize="off" spellCheck={false} disabled={inactif} value={texte}
        onFocus={(e) => e.target.select()} onChange={(e) => { setTape(true); setTexte(e.target.value); }} onBlur={() => { if (!texte.trim()) setTape(false); }} />
      {children(!!texte.trim())}
    </form>
  );
}
function Barre({ etat, commander, travaille }: { etat: Etat | null; commander: Commander; travaille: boolean }) {
  if (!etat?.ouvert) return null;
  return (
    <div className="barre">
      <button type="button" className="icone" aria-label="Page précédente" title="Page précédente" disabled={travaille} onClick={() => void commander("naviguer", { sens: "arriere" })}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" /></svg></button>
      <button type="button" className="icone" aria-label="Recharger" title="Recharger" disabled={travaille} onClick={() => void commander("naviguer", { sens: "recharger" })}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16 10a6 6 0 1 1-1.8-4.3M16 3v3.4h-3.4" /></svg></button>
      <Adresse valeur={etat.url} commander={commander} inactif={travaille}>{() => <button type="submit" disabled={travaille}>Ouvrir</button>}</Adresse>
      {etat.fenetres > 1 && <button type="button" disabled={travaille} onClick={() => void commander("fermerFenetre")}>Fermer cette fenêtre</button>}
      {!travaille && <button type="button" className="icone" aria-label="Fermer le site" title="Fermer le site" onClick={() => { if (!etat.gestes.length || confirm("Fermer le site ? Les étapes non enregistrées seront perdues.")) void commander("fermer"); }}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg></button>}
    </div>
  );
}
function Vide({ attente, ouvre, commander }: { attente: boolean; ouvre: boolean; commander: Commander }) {
  return (
    <div className="ecran-vide">
      <h2>Quel site ouvrir ?</h2>
      <p>Il s&apos;ouvre ici, dans la page. Faites votre tâche comme d&apos;habitude : je note chaque étape, et je peux la refaire ensuite.</p>
      <Adresse valeur="" commander={commander} inactif={attente || ouvre}>{(pret) => <button type="submit" className="encre" disabled={attente || ouvre || !pret}>{ouvre ? "J'ouvre…" : "Ouvrir le site"}</button>}</Adresse>
    </div>
  );
}
const Souci = ({ erreur }: { erreur: string | null }) => erreur && <p className="erreur-texte" role="alert">{insecable(erreur)}</p>;

function Etapes({ etat, commander, erreur, demande, oui, non }: { etat: Etat; commander: Commander; erreur: string | null; demande: boolean; oui: () => void; non: () => void }) {
  const liste = useRef<HTMLOListElement>(null);
  useEffect(() => { const l = liste.current?.parentElement; l?.scrollTo({ top: l.scrollHeight }); }, [etat.gestes.length]);
  return (
    <div className="carnet-page etapes-flow">
      <h2>{pluriel(etat.gestes.length, "étape", "étapes")}</h2>
      <div className="vu"><ol ref={liste}>
        {etat.gestes.map((g, i) => <li key={`${i}-${g.type}-${g.repere.libelle}`}><span>{insecable(dire(g))}</span>{ecrit(g) && <strong>{g.valeur || "(vide)"}</strong>}
          <button type="button" className="croix" aria-label={`Enlever l'étape ${i + 1} : ${dire(g)}`} onClick={() => void commander("effacer", { rang: i, revision: etat.revision })}><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" /></svg></button></li>)}
      </ol></div>
      <Souci erreur={erreur} />
      <div className="demande-flow" role="status" data-petit={!demande || undefined}>
        {demande && <><h3>Enregistrer ce flow&nbsp;?</h3><p>Je pourrai refaire {etat.gestes.length > 1 ? "ces étapes" : "cette étape"} pour vous. Sinon, continuez, je note la suite.</p></>}
        <div className="actions">{demande ? <><button type="button" className="encre" onClick={oui}>Oui, l&apos;enregistrer</button><button type="button" onClick={non}>Pas encore</button></>
          : <><button type="button" onClick={oui}>Enregistrer le flow</button><button type="button" className="lien" onClick={() => void commander("recommencer")}>Tout effacer</button></>}</div>
      </div>
    </div>
  );
}

function Formulaire({ etat, commander, erreur, retour, fait }: { etat: Etat; commander: Commander; erreur: string | null; retour: () => void; fait: (nom: string) => void }) {
  const dernier = etat.gestes.findLast((g) => g.type === "cliquer")?.repere.libelle;
  const [nom, setNom] = useState(() => [hote(etat.url), dernier].filter(Boolean).join(" : ").slice(0, 80));
  const [noms, setNoms] = useState<Record<number, string>>({});
  const [preuves, setPreuves] = useState<string[] | null>(null), [preuve, setPreuve] = useState("");
  const [seul, setSeul] = useState(false), [occupe, setOccupe] = useState(false);
  const titre = useRef<HTMLHeadingElement>(null);
  useEffect(() => { titre.current?.focus({ preventScroll: true }); void commander("preuves").then((r) => { const l = (r?.preuves as string[] | undefined) ?? []; setPreuves(l); setPreuve(laisseTrace(etat.gestes) ? (l[0] ?? "") : ""); }); }, [commander]); // eslint-disable-line react-hooks/exhaustive-deps
  const valeurs = etat.gestes.flatMap((g, i) => (ecrit(g) ? [{ g, i }] : []));
  const nommer = (g: Geste, i: number) => { const base = g.repere.libelle.slice(0, 50) || "Valeur", pris = Object.entries(noms).filter(([k]) => Number(k) !== i).map(([, v]) => v); let x = base; for (let k = 2; pris.includes(x); k++) x = `${base} ${k}`; return x; };
  const garder = async (e: FormEvent) => { e.preventDefault(); setOccupe(true); const r = await commander("enregistrer", { nom, demandees: noms, preuve, seul, revision: etat.revision }); setOccupe(false); if (r) fait(nom.trim()); };
  return (
    <form className="carnet-page" onSubmit={(e) => void garder(e)}>
      <h2 ref={titre} tabIndex={-1}>Enregistrer le flow</h2>
      <label className="champ">Son nom<input type="text" required maxLength={80} value={nom} onChange={(e) => setNom(e.target.value)} /></label>
      {valeurs.length > 0 && <section><h3>Ce que vous avez écrit</h3>
        <ul className="valeurs-flow">{valeurs.map(({ g, i }) => { const v = noms[i]; return (
          <li key={i}><span>{g.repere.libelle || "Champ sans nom"}</span>
            <select aria-label={`Valeur de ${g.repere.libelle}`} value={v === undefined ? "fixe" : "demande"} onChange={(e) => setNoms((x) => { const y = { ...x }; if (e.target.value === "demande") y[i] = nommer(g, i); else delete y[i]; return y; })}>
              <option value="fixe">Toujours « {g.valeur.slice(0, 40)} »</option><option value="demande">Me la demander à chaque fois</option></select>
            {v !== undefined && <label>Nom de cette valeur<input type="text" required maxLength={60} value={v} onChange={(e) => setNoms((x) => ({ ...x, [i]: e.target.value }))} /></label>}
          </li>); })}</ul>
        <p className="carnet-aide">Une valeur demandée peut aussi venir d&apos;un fichier Excel, avec une ligne par passage.</p></section>}
      <label className="champ">Comment savoir que c&apos;est fait
        <select value={preuve} disabled={!preuves} onChange={(e) => setPreuve(e.target.value)}>{preuves?.map((x) => <option key={x} value={x}>La page affiche « {x.slice(0, 60)} »</option>)}<option value="">{preuves ? "Ne rien vérifier" : "Je regarde la page…"}</option></select></label>
      <fieldset className="autonomie"><legend>Avant d&apos;envoyer ou d&apos;enregistrer</legend>
        <label><input type="radio" name="seul" checked={!seul} onChange={() => setSeul(false)} /><span><strong>Il me demande</strong>Vous lisez, puis vous signez.</span></label>
        <label><input type="radio" name="seul" checked={seul} onChange={() => setSeul(true)} /><span><strong>Il finit seul</strong>Il revient vers vous si la page a changé, et toujours pour payer, commander ou supprimer.</span></label></fieldset>
      <Souci erreur={erreur} />
      <div className="actions"><button type="submit" className="encre" disabled={occupe || !preuves}>Enregistrer</button><button type="button" className="lien" onClick={retour}>Retour aux étapes</button></div>
    </form>
  );
}

function Accueil({ etat, commander, erreur, garde }: { etat: Etat; commander: Commander; erreur: string | null; garde: string | null }) {
  return (
    <div className="carnet-page">
      <h2>{garde ? "C'est enregistré." : etat.ouvert ? "À vous, je regarde." : "Vos flows"}</h2>
      {garde ? <p className="carnet-aide" role="status">« {garde} » est prêt. Lancez-le quand vous voulez.</p>
        : etat.ouvert ? <p className="carnet-aide">Cliquez et écrivez dans le site. Après chaque étape, je vous demande si je l&apos;enregistre. Je ne lis jamais vos mots de passe.</p>
          : !etat.flows.length && <p className="carnet-aide">Un flow, c&apos;est une tâche faite une fois dans un site, que Paraphe refait ensuite. Ouvrez un site pour créer le premier.</p>}
      <Souci erreur={erreur} />
      {etat.flows.length > 0 && <section aria-label="Flows enregistrés">{etat.ouvert && <h3>Vos flows</h3>}<ul className="flows">{etat.flows.map((f) => <UnFlow key={f.id} f={f} commander={commander} />)}</ul></section>}
    </div>
  );
}
function UnFlow({ f, commander }: { f: Flow; commander: Commander }) {
  const [valeurs, setValeurs] = useState<Rangee>(f.valeurs);
  const [souci, setSouci] = useState<string | null>(null), [tableau, setTableau] = useState<TableauLu | null>(null), [tout, setTout] = useState(false), [oubli, setOubli] = useState(false);
  const { colonnes, etapes, depart } = f.tache;
  const longue = (c: string) => etapes.some((e) => colonnesDe(e.valeur).includes(c) && e.geste.valeur.includes("\n"));
  const importer = async (x: File | undefined) => {
    if (!x) return;
    try {
      if (x.size > 2_000_000) throw new Error("Ce fichier dépasse 2 Mo. Gardez seulement les lignes utiles.");
      const o = await x.arrayBuffer(), t = lireFichier(estExcel(o) ? await lireExcel(o) : decoder(o));
      setTableau({ titre: x.name, colonnes: t.source.colonnes.map((c) => c.libelle), lignes: t.lignes.map((l) => t.source.colonnes.map((c) => l[c.id] ?? "")) });
      setSouci(t.coupees ? `Je garde les ${t.lignes.length} premières lignes.` : null);
    } catch (e) { setTableau(null); setSouci((e as Error).message); }
  };
  const lancer = (e: FormEvent) => { e.preventDefault(); void commander("lancer", { id: f.id, ...(tableau ? { tableau, tout } : { valeurs }) }); };
  return (
    <li><form onSubmit={lancer}>
      <strong>{f.tache.titre}</strong>
      <span>{hote(depart)}, {pluriel(etapes.length, "étape", "étapes")}{f.dernier && `. ${f.dernier.reste ? "À revoir" : "Fait"} le ${new Date(f.dernier.quand).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}`}</span>
      {colonnes.length > 0 && !tableau && colonnes.map((c) => <label key={c} className="champ">{c}{longue(c) ? <textarea rows={3} required value={valeurs[c] ?? ""} onChange={(e) => setValeurs((v) => ({ ...v, [c]: e.target.value }))} /> : <input type="text" required value={valeurs[c] ?? ""} onChange={(e) => setValeurs((v) => ({ ...v, [c]: e.target.value }))} />}</label>)}
      {tableau && <p className="lus"><strong>{tableau.titre}</strong>{pluriel(tableau.lignes.length, "ligne", "lignes")} <button type="button" className="lien" onClick={() => setTableau(null)}>Enlever</button></p>}
      {tableau && f.faites.length > 0 && <label className="gardee-heure"><input type="checkbox" checked={tout} onChange={(e) => setTout(e.target.checked)} />Refaire aussi les lignes déjà faites</label>}
      {souci && <p className="erreur-texte" role="alert">{souci}</p>}
      <div className="actions"><button type="submit" className="encre">{tableau ? `Lancer sur ${pluriel(tableau.lignes.length, "ligne", "lignes")}` : "Lancer"}</button>
        {colonnes.length > 0 && !tableau && <label className="apport-fichier">Depuis un Excel<input className="lecteur" type="file" accept=".xlsx,.csv,.txt,.tsv" onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ""; void importer(x); }} /></label>}</div>
      <details className="flow-reglages"><summary>Réglages</summary>
        <label className="gardee-heure"><input type="checkbox" checked={!!f.heure} onChange={(e) => void commander("regler", { id: f.id, heure: e.target.checked ? "08:30" : null })} />Tous les jours{f.heure && <> à <input type="time" aria-label="Heure" value={f.heure} onChange={(e) => e.target.value && void commander("regler", { id: f.id, heure: e.target.value })} /></>}</label>
        {f.heure && <p className="carnet-aide">{colonnes.length > 0 && "Avec les dernières valeurs utilisées. "}Paraphe doit tourner sur cet ordinateur à cette heure.{!f.seul && " Il vous attendra pour signer."}</p>}
        <label className="gardee-heure"><input type="checkbox" checked={f.seul} onChange={(e) => void commander("regler", { id: f.id, seul: e.target.checked })} />Il finit seul, sauf pour payer, commander ou supprimer</label>
        <ol className="flow-etapes">{etapes.map((e, i) => <li key={i}>{insecable(dire(e.geste))}</li>)}</ol>
        {oubli ? <div className="actions"><button type="button" className="danger" onClick={() => void commander("oublier", { id: f.id })}>Supprimer « {f.tache.titre} »</button><button type="button" className="lien" onClick={() => setOubli(false)}>Le garder</button></div>
          : <button type="button" className="lien" onClick={() => setOubli(true)}>Supprimer ce flow</button>}
      </details>
    </form></li>
  );
}

function Passe({ p, paraphe, commander, erreur }: { p: Passage; paraphe: readonly string[]; commander: Commander; erreur: string | null }) {
  const titre = useRef<HTMLHeadingElement>(null), bien = p.resultats.length === p.noms.length && p.resultats.every((r) => r.etat === "faite" || r.etat === "deja");
  useEffect(() => { titre.current?.focus({ preventScroll: true }); if (p.fini && bien) demander({ faites: voeu.faites + 1 }); }, [p.fini, bien]);
  return (
    <div className="carnet-page" data-phase={p.fini ? "fini" : "refait"}>
      <h2 ref={titre} tabIndex={-1}>{p.fini ? (bien ? "C'est fait." : "J'ai fini ce que je pouvais.") : p.demande ? "Il attend votre signature." : p.secret ? "À vous de taper." : "Il refait tout seul."}</h2>
      {p.fini ? <p className="carnet-aide" role="status">{insecable(p.message ?? "")}</p>
        : p.demande ? <Signature paraphe={paraphe} demande={{ ...p.demande, action: `cliquer sur « ${p.demande.bouton} »`, motif: p.demande.motif ?? undefined, contenu: p.demande.contenu.map((c) => ({ ...c, long: c.valeur.length > 80 })) }}
            trancher={(reponse) => { if (reponse === "signer" || reponse === "tout_signer") demander({ coups: voeu.coups + 1 }); void commander("repondre", { reponse }); }} />
          : p.secret ? <div className="bon"><p>Tapez « {p.secret} » dans le site. Je ne lis pas les mots de passe et je n&apos;en garde aucun.</p><div className="bon-actions"><button type="button" className="encre" onClick={() => void commander("tape")}>C&apos;est tapé</button></div></div>
            : <p className="carnet-aide" role="status"><strong>{p.ici?.nom ?? p.titre}</strong><br />{insecable(p.ici?.etape ?? "Je prépare le navigateur")}</p>}
      <ol className="avance">{p.noms.map((nom, i) => { const r = p.resultats[i], ici = !r && !p.fini && i === p.resultats.length; return <li key={i} data-etat={r?.etat ?? (ici ? "ici" : "")}><span>{nom}{r && r.etat !== "faite" && <small>{insecable(r.detail)}</small>}</span><em>{r ? ETATS[r.etat] : ici ? "En cours" : ""}</em></li>; })}</ol>
      <Souci erreur={erreur} />
      <div className="actions">{p.fini ? <button type="button" className="encre" onClick={() => void commander("ranger")}>Revenir aux flows</button> : <button type="button" className="stop" onClick={() => void commander("arreter")}>Arrêter</button>}</div>
    </div>
  );
}
