// Copie lib/routines/noyau.ts en texte JavaScript, pour l'export n8n. Un test vérifie que la copie est à jour.
import { readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";

export function enTexte(source) {
  return ts.transpileModule(source, { compilerOptions: { target: "ES2022", module: "ESNext", removeComments: true } }).outputText.replace(/^export (?=const|function)/gm, "").replace(/^export \{\};?\n?/m, "");
}
const dossier = new URL("../lib/routines/", import.meta.url);
if (process.argv[1]?.endsWith("noyau.mjs")) {
  const js = enTexte(readFileSync(new URL("noyau.ts", dossier), "utf8"));
  writeFileSync(new URL("noyau.texte.ts", dossier), `/** Fait par « node scripts/noyau.mjs » à partir de noyau.ts. Ne pas modifier à la main. */\nexport const NOYAU = ${JSON.stringify(js)};\n`);
}
