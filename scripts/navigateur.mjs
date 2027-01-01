// Rassemble lib/navigateur/page.ts en un seul texte, injecté dans les sites ouverts. Un test vérifie que la copie est à jour.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { rolldown } from "rolldown";

const dossier = new URL("../lib/navigateur/", import.meta.url);
export async function enTexte() {
  const b = await rolldown({ input: fileURLToPath(new URL("page.ts", dossier)), platform: "browser" });
  const { output } = await b.generate({ format: "iife", minify: true });
  await b.close();
  return output[0].code;
}
if (process.argv[1]?.endsWith("navigateur.mjs") && import.meta.url === new URL(`file://${process.argv[1]}`).href)
  writeFileSync(new URL("page.texte.ts", dossier), `/** Fait par « node scripts/navigateur.mjs » à partir de page.ts. Ne pas modifier à la main. */\nexport const PAGE: string = ${JSON.stringify(await enTexte())};\n`);
