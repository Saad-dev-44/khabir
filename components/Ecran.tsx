"use client";

import { type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import type { Entree } from "@/lib/navigateur/chrome";
import type { Etat } from "@/lib/navigateur/service";

const L = 1280, H = 800;
const SPECIALES = new Set(["Enter", "Tab", "Backspace", "Delete", "Escape", "Home", "End", "PageUp", "PageDown", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
const borne = (v: number, max: number) => Math.min(max, Math.max(0, v));

/** Le site, en direct. Souris, doigt et clavier lui sont transmis ; les listes et les questions du site s'affichent par-dessus. */
export default function Ecran({ image, etat, envoyer, choisir, trancher, bloque }: {
  image: RefObject<HTMLImageElement | null>; etat: Etat; envoyer: (l: Entree[]) => Promise<unknown>;
  choisir: (rang: number | null) => void; trancher: (oui: boolean, texte?: string) => void; bloque: boolean;
}) {
  const zone = useRef<HTMLTextAreaElement>(null);
  const file = useRef<Entree[]>([]), occupe = useRef(false), sortir = useRef(false), souris = useRef(false);
  const doigt = useRef<{ x: number; y: number; bouge: boolean } | null>(null);
  const [aide, setAide] = useState(false);

  const donner = useCallback((e: Entree) => {
    if (bloque) return;
    const f = file.current, d = f.at(-1);
    // Pendant qu'un envoi est en route, seule la dernière position compte.
    if (d && d.t === "bouge" && e.t === "bouge") f[f.length - 1] = e;
    else if (d && d.t === "roue" && e.t === "roue") f[f.length - 1] = { ...e, dx: borne(d.dx + e.dx + 5000, 10_000) - 5000, dy: borne(d.dy + e.dy + 5000, 10_000) - 5000 };
    else f.push(e);
    if (occupe.current) return;
    occupe.current = true;
    void (async () => { try { while (file.current.length) await envoyer(file.current.splice(0, 200)); } finally { occupe.current = false; } })();
  }, [bloque, envoyer]);
  const ou = useCallback((e: { clientX: number; clientY: number }) => { const b = zone.current!.getBoundingClientRect(); return { x: borne(((e.clientX - b.left) / b.width) * L, L), y: borne(((e.clientY - b.top) / b.height) * H, H) }; }, []);

  useEffect(() => {
    const el = zone.current!;
    const roue = (e: WheelEvent) => { if (e.ctrlKey) return; e.preventDefault(); const k = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? H : 1; donner({ t: "roue", ...ou(e), dx: borne(e.deltaX * k + 5000, 10_000) - 5000, dy: borne(e.deltaY * k + 5000, 10_000) - 5000 }); };
    el.addEventListener("wheel", roue, { passive: false });
    return () => el.removeEventListener("wheel", roue);
  }, [donner, ou]);

  /** Au doigt ou à la souris, pas besoin d'expliquer comment sortir au clavier. */
  const viser = () => { souris.current = true; zone.current!.focus({ preventScroll: true }); souris.current = false; };
  const bas = (e: MouseEvent) => {
    if (e.button === 1) return;
    e.preventDefault(); viser();
    const n = Math.min(3, Math.max(1, e.detail)), droit = e.button === 2 || undefined;
    donner({ t: "bas", ...ou(e), n, droit });
    // Le bouton peut être lâché hors de l'écran.
    const bouge = (m: globalThis.MouseEvent) => donner({ t: "bouge", ...ou(m) });
    const haut = (m: globalThis.MouseEvent) => { removeEventListener("mousemove", bouge); removeEventListener("mouseup", haut); donner({ t: "haut", ...ou(m), n, droit }); };
    addEventListener("mousemove", bouge); addEventListener("mouseup", haut);
  };
  const toucher = (e: PointerEvent) => { if (e.pointerType === "mouse") return; e.preventDefault(); doigt.current = { x: e.clientX, y: e.clientY, bouge: false }; e.currentTarget.setPointerCapture(e.pointerId); };
  const glisser = (e: PointerEvent) => {
    const d = doigt.current;
    if (!d || (!d.bouge && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8)) return;
    const k = L / zone.current!.getBoundingClientRect().width;
    donner({ t: "roue", ...ou(e), dx: (d.x - e.clientX) * k, dy: (d.y - e.clientY) * k });
    doigt.current = { x: e.clientX, y: e.clientY, bouge: true };
  };
  const lever = (e: PointerEvent) => { const d = doigt.current; doigt.current = null; if (!d || d.bouge) return; viser(); donner({ t: "bas", ...ou(e), n: 1 }); donner({ t: "haut", ...ou(e), n: 1 }); };

  const touche = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || bloque) return;
    if (e.key === "Tab" && sortir.current) { sortir.current = false; return; } // Échap puis Tab : on quitte le site
    sortir.current = e.key === "Escape";
    const cmd = e.ctrlKey || e.metaKey;
    if (SPECIALES.has(e.key)) { e.preventDefault(); donner({ t: "touche", k: `${cmd ? "ControlOrMeta+" : ""}${e.shiftKey ? "Shift+" : ""}${e.altKey ? "Alt+" : ""}${e.key}` }); return; }
    if (cmd && !e.altKey) { if (/^[azbiu]$/i.test(e.key)) { e.preventDefault(); donner({ t: "touche", k: `ControlOrMeta+${e.shiftKey ? "Shift+" : ""}${e.key.toLowerCase()}` }); } return; }
    if ([...e.key].length === 1) { e.preventDefault(); donner({ t: "touche", k: e.key }); }
  };
  const { liste, dialogue } = etat;
  return (
    <div className="ecran">
      <div className="ecran-cadre" data-clavier={aide || undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={image} alt="" draggable={false} />
        <textarea ref={zone} className="ecran-zone" aria-label={`Site ouvert : ${etat.titre || etat.url}. Échap puis Tab pour en sortir.`} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-bloque={bloque || undefined}
          onMouseDown={bas} onMouseMove={(e) => { if (!e.buttons) donner({ t: "bouge", ...ou(e) }); }} onContextMenu={(e) => e.preventDefault()}
          onPointerDown={toucher} onPointerMove={glisser} onPointerUp={lever} onPointerCancel={() => { doigt.current = null; }}
          onFocus={() => setAide(!souris.current)} onBlur={() => { setAide(false); sortir.current = false; }} onKeyDown={touche}
          onPaste={(e) => { e.preventDefault(); const v = e.clipboardData.getData("text/plain"); if (v) donner({ t: "texte", v }); }}
          onInput={(e) => { if ((e.nativeEvent as InputEvent).isComposing) return; const v = e.currentTarget.value; e.currentTarget.value = ""; if (v) donner({ t: "texte", v }); }}
          onCompositionEnd={(e) => { const v = e.currentTarget.value; e.currentTarget.value = ""; if (v) donner({ t: "texte", v }); }} />
        {aide && !etat.passage && <p className="ecran-aide" aria-hidden="true">Échap puis Tab pour sortir du site</p>}
        {etat.charge && <p className="ecran-charge" role="status">J&apos;ouvre la page…</p>}
        {liste && <Choix key={`${liste.x},${liste.y}`} liste={liste} choisir={(r) => { choisir(r); viser(); }} />}
        {dialogue && <Question key={dialogue.message} d={dialogue} trancher={(o, t) => { trancher(o, t); viser(); }} />}
      </div>
    </div>
  );
}

function Choix({ liste: l, choisir }: { liste: NonNullable<Etat["liste"]>; choisir: (rang: number | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const b = ref.current!; (b.querySelector<HTMLElement>("[aria-selected=true]:not(:disabled)") ?? b.querySelector<HTMLElement>("button:not(:disabled)"))?.focus(); }, []);
  const touche = (e: KeyboardEvent) => {
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); choisir(null); return; }
    const pas = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    const b = [...ref.current!.querySelectorAll<HTMLElement>("button:not(:disabled)")], i = b.indexOf(document.activeElement as HTMLElement);
    if (pas) { e.preventDefault(); b[i + pas]?.focus(); } else if (e.key.length === 1 && e.key !== " ") b.find((x, k) => k > i && x.textContent!.trim().toLowerCase().startsWith(e.key.toLowerCase()))?.focus();
  };
  const dessous = l.y < H * 0.6;
  return (
    <div ref={ref} className="ecran-liste" role="listbox" aria-label={l.libelle} onKeyDown={touche}
      style={{ left: `${Math.min(l.x / L, 0.7) * 100}%`, minWidth: `${(l.largeur / L) * 100}%`, ...(dessous ? { top: `${(l.y / H) * 100}%`, maxHeight: `${(1 - l.y / H) * 96}%` } : { bottom: `${(1 - l.y / H) * 100 + 5}%`, maxHeight: `${(l.y / H) * 88}%` }) }}>
      {l.options.map((o, i) => <button key={i} type="button" role="option" aria-selected={i === l.rang} disabled={o.bloque} onClick={() => choisir(i)}>{o.texte || "(vide)"}</button>)}
    </div>
  );
}

function Question({ d, trancher }: { d: NonNullable<Etat["dialogue"]>; trancher: (oui: boolean, texte?: string) => void }) {
  const [texte, setTexte] = useState(d.defaut), ref = useRef<HTMLFormElement>(null);
  useEffect(() => { ref.current?.querySelector<HTMLElement>("input,button")?.focus(); }, []);
  const alerte = d.genre === "alert";
  return (
    <div className="ecran-voile">
      <form ref={ref} className="ecran-question" role="alertdialog" aria-modal="true" aria-label="Le site demande" onKeyDown={(e) => { if (e.key === "Escape") trancher(alerte); }} onSubmit={(e) => { e.preventDefault(); trancher(true, texte); }}>
        <h3>{alerte ? "Le site dit" : "Le site demande"}</h3>
        <p>{d.message}</p>
        {d.genre === "prompt" && <input aria-label="Votre réponse" value={texte} onChange={(e) => setTexte(e.target.value)} />}
        <div className="actions"><button type="submit" className="encre">{alerte ? "Fermer" : "Accepter"}</button>{!alerte && <button type="button" onClick={() => trancher(false)}>Refuser</button>}</div>
      </form>
    </div>
  );
}
