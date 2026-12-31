// Note l'assistant qui tourne : npm run examen -- http://localhost:3000. Avec une clé, c'est Claude qui répond, et cela coûte.
import { compter, noter } from "./noter.ts";
import { EXAMEN } from "./phrases.ts";

const base = new URL(process.argv[2] ?? "http://localhost:3000").origin;
const notes = [];
let mode = "";
for (const p of EXAMEN) {
  const res = await fetch(`${base}/api/assistant`, { method: "POST", headers: { "Content-Type": "application/json", Origin: base },
    body: JSON.stringify({ message: p.demande, historique: [], recette: null, bilan: null }) });
  if (!res.ok) throw new Error(`Le serveur répond ${res.status}.`);
  const r = await res.json() as { recette: Parameters<typeof noter>[1]; mode: string; raison: string | null };
  if (r.raison) throw new Error(`Claude n'a pas répondu (${r.raison}) : la note mélangerait deux assistants.`);
  mode = r.mode;
  notes.push(noter(p, r.recette));
  if (mode === "claude") await new Promise((ok) => setTimeout(ok, 8000)); // 8 demandes par minute
}
console.log(`Assistant : ${mode}`, compter(notes));
for (const n of notes) if (n.verdict !== "juste") console.log(`${n.verdict} | ${n.demande} | ${n.obtenu}`);
