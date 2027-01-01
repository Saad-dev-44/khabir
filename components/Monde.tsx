"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { type Plan, demander, voeu } from "@/lib/monde/etat";

const PLANS: Record<string, Plan> = { "/": "film", "/atelier": "atelier", "/montrer": "atelier", "/navigateur": "atelier", "/routines": "routines", "/gains": "gains", "/verifier": "verifier", "/dossier": "projet" };

/** La ville de papier, derrière toutes les pages. Elle n'est construite qu'une fois ; en attendant, ou sans carte graphique, une image fixe la remplace. */
export default function Monde() {
  const plan = PLANS[usePathname()] ?? "projet";
  const toile = useRef<HTMLCanvasElement>(null);
  const [pret, setPret] = useState(false);
  useEffect(() => { if (voeu.plan !== plan) demander({ plan, verdict: null }); }, [plan]);
  useEffect(() => {
    let fini = false, ranger = () => {};
    const el = toile.current!;
    const lever = async () => {
      try {
        const m = await import("@/lib/monde/monde");
        if (fini) return;
        const r = await m.lever(el, matchMedia("(prefers-reduced-motion: reduce)").matches, () => setPret(true));
        if (fini) r(); else ranger = r;
      } catch { /* l'image fixe reste, et tout le reste de la page marche */ }
    };
    const perdu = (e: Event) => { e.preventDefault(); ranger(); setPret(false); };
    const revenu = () => { void lever(); };
    el.addEventListener("webglcontextlost", perdu); el.addEventListener("webglcontextrestored", revenu);
    void lever();
    return () => { fini = true; ranger(); el.removeEventListener("webglcontextlost", perdu); el.removeEventListener("webglcontextrestored", revenu); };
  }, []);
  return <div className="monde" data-plan={plan} data-pret={pret || undefined} aria-hidden="true"><canvas ref={toile} /></div>;
}
