"use client";

import { useState } from "react";

export interface Reponse { demande: string; verdict: "juste" | "refus" | "faux"; obtenu: string }
const VERDICTS = { juste: "Bonne réponse", refus: "Refus de trop", faux: "Mauvais plan" };

/** Trente trous de parapheur, un par demande. On en ouvre un pour lire ce qui a été demandé. */
export default function Examen({ notes }: { notes: Reponse[] }) {
  const [ouvert, setOuvert] = useState(() => Math.max(0, notes.findIndex((n) => n.verdict !== "juste")));
  const n = notes[ouvert]!;
  return (
    <div className="examen">
      <div className="trous" role="group" aria-label="Demandes de l'examen">
        {notes.map((x, i) => <button key={x.demande} type="button" className={x.verdict} aria-pressed={i === ouvert} aria-label={`${VERDICTS[x.verdict]} : ${x.demande}`} onClick={() => setOuvert(i)} onMouseEnter={() => setOuvert(i)} />)}
      </div>
      <div className="examen-detail" aria-live="polite"><p>«&nbsp;{n.demande}&nbsp;»</p><p>{VERDICTS[n.verdict]}{n.verdict === "juste" && n.obtenu === "aucun plan" ? " : il a refusé, et il le fallait." : "."}</p></div>
    </div>
  );
}
