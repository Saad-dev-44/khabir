"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { type Constat, type ProcesVerbal, type Verification, sceller, verifier } from "@/lib/proces-verbal";
import { lireParaphe } from "@/lib/memoire";
import { demander, ecrire } from "@/lib/monde/etat";
import { EXEMPLE_CHEMINS } from "@/lib/trace";
import FeuilleProcesVerbal from "./ProcesVerbal";

const court = z.string().max(3000);
const date = z.iso.datetime();
/** « strict » : un champ ajouté au fichier serait invisible à l'écran, on le refuse. */
const schema = z.strictObject({
  constat: z.strictObject({
    version: z.literal(1), titre: court, conditions: z.array(court).max(20), debut: date, fin: date,
    paraphe: z.array(z.string().max(20_000).regex(/^[MLQCZmlqcz0-9 .,-]*$/)).max(60),
    lignes: z.array(z.strictObject({
      nom: court, detail: court, etat: z.enum(["faite", "deja", "passee", "incomplete", "a_verifier", "echec"]),
      accord: z.strictObject({ heure: date, lot: z.boolean() }).nullable(), contenu: z.array(z.strictObject({ libelle: court, valeur: court })).max(20),
    })).max(500),
  }),
  sceau: z.strictObject({ empreinte: z.string().regex(/^[0-9a-f]{64}$/), heure: date, cachet: z.string().regex(/^[0-9a-f]{64}$/) }).nullable(),
});
/** Un procès-verbal d'essai, scellé pour de vrai : le visiteur peut y changer un montant et voir le verdict basculer. */
const essai = (): Constat => {
  const t = Date.now(), quand = (s: number) => new Date(t - s * 1000).toISOString();
  const ligne = (nom: string, montant: string, s: number) => ({ nom, etat: "faite" as const, detail: "saisie, et retrouvée dans la destination.", accord: { heure: quand(s), lot: false }, contenu: [{ libelle: "Fournisseur", valeur: nom }, { libelle: "Montant TTC", valeur: montant }] });
  return { version: 1, titre: "Factures à saisir", conditions: [], debut: quand(60), fin: quand(5), paraphe: [...(lireParaphe() ?? EXEMPLE_CHEMINS)], lignes: [ligne("Maison Verrières", "1 890,00 €", 40), ligne("Atelier Brisant", "3 420,00 €", 20)] };
};
const falsifier = (pv: ProcesVerbal): ProcesVerbal => ({ ...pv, constat: { ...pv.constat, lignes: pv.constat.lignes.map((l, i) => (i ? l : { ...l, contenu: l.contenu.map((c) => (c.libelle === "Montant TTC" ? { ...c, valeur: "7 890,00 €" } : c)) })) } });

const VERDICTS: Record<Verification, [string, string]> = {
  intact: ["Intact", "Rien n'a changé depuis le sceau."],
  modifie: ["Modifié", "Le contenu ou le sceau ne correspond plus à l'original. Ne vous fiez pas à ce document."],
  sans_sceau: ["Sans sceau", "Ce procès-verbal n'a jamais été scellé. On ne peut rien en dire."],
  impossible: ["Vérification impossible", "Le serveur ne répond pas, ou le sceau n'y est pas activé. Réessayez plus tard."],
};

export default function Verifier() {
  const [vu, setVu] = useState<{ pv: ProcesVerbal; verdict: Verification } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => { demander({ verdict: vu?.verdict === "intact" || vu?.verdict === "modifie" ? vu.verdict : null }); }, [vu]);
  useEffect(() => { ecrire(lireParaphe() ?? EXEMPLE_CHEMINS, false); }, []);
  // Le verdict doit se voir : sur un téléphone, la page peut être descendue plus bas que lui.
  const verdict = useRef<HTMLDivElement>(null);
  useEffect(() => { if (vu || erreur) verdict.current?.scrollIntoView({ block: "nearest" }); }, [vu, erreur]);
  const [survol, setSurvol] = useState(false);
  const [original, setOriginal] = useState<ProcesVerbal | null>(null);
  const juger = async (pv: ProcesVerbal) => setVu({ pv, verdict: await verifier(pv) });
  const essayer = async () => { const constat = essai(), pv = { constat, sceau: await sceller(constat) }; setErreur(null); setOriginal(pv); await juger(pv); };
  const ouvrir = async (f: File | undefined) => {
    setVu(null); setErreur(null); setOriginal(null);
    if (!f) return;
    try {
      if (f.size > 3_000_000) throw new Error();
      const pv = schema.parse(JSON.parse(await f.text()));
      setVu({ pv, verdict: await verifier(pv) });
    } catch { setErreur("Ce fichier n'est pas un procès-verbal Paraphe. Choisissez le fichier .json téléchargé après un passage."); }
  };
  return (
    <>
      <div className="controle" data-heure={vu?.verdict === "intact" ? "jour" : "nuit"}>
        <div className={`oculus ${survol ? "survol" : ""} ${vu?.verdict ?? ""}`} onDragOver={(e) => { e.preventDefault(); setSurvol(true); }} onDragLeave={() => setSurvol(false)}
          onDrop={(e) => { e.preventDefault(); setSurvol(false); void ouvrir(e.dataTransfer.files[0]); }}>
          {(vu || erreur) && <div role="status" ref={verdict}>{vu ? <><h2>{VERDICTS[vu.verdict][0]}</h2><p>{VERDICTS[vu.verdict][1]}</p></> : <p className="erreur-texte">{erreur}</p>}</div>}
          <label className={vu || erreur ? "apport-fichier" : "depot"}>
            {vu || erreur ? "En vérifier un autre" : <><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4v16M9.5 14l6.5 6.5 6.5-6.5M5 22v6h22v-6" /></svg><strong>Déposez le procès-verbal ici</strong><span>ou cliquez pour choisir le fichier .json</span></>}
            <input className="lecteur" type="file" accept=".json,application/json" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void ouvrir(f); }} />
          </label>
          {!vu && !erreur && <div className="essai"><p>Pas de fichier sous la main ?</p><button type="button" onClick={() => void essayer()}>Essayer avec un exemple</button></div>}
          {vu && original && (vu.verdict === "intact"
            ? <div className="essai"><p>Remplacez 1 890 € par 7 890 €, un seul chiffre, et regardez.</p><button type="button" className="encre" onClick={() => void juger(falsifier(original))}>Falsifier un montant</button></div>
            : vu.verdict === "modifie" && <div className="essai"><p>Un seul chiffre a suffi.</p><button type="button" onClick={() => void juger(original)}>Remettre le vrai montant</button></div>)}
        </div>
        <div className="controle-texte">
          <h1>Un caractère a changé&nbsp;? Ça se voit.</h1>
          <p>Vérifiez un procès-verbal reçu d&apos;un collègue ou d&apos;un client. Son contenu reste dans votre navigateur : seule son empreinte est comparée au sceau du serveur.</p>
        </div>
      </div>
      {vu && <FeuilleProcesVerbal pv={vu.pv} />}
    </>
  );
}
