// Fabrique l'extension Chrome (extension/dist) et l'archive que le site propose à télécharger. Lancé avant chaque build.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateRawSync } from "node:zlib";
import { build } from "rolldown";

const racine = fileURLToPath(new URL("..", import.meta.url)), src = join(racine, "extension"), dist = join(src, "dist");
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
await Promise.all([["page.ts"], ["fond.ts"], ["panneau.tsx"]].map(([f]) => build({
  input: join(src, f), platform: "browser", resolve: { alias: { "@": racine } }, logLevel: "warn",
  transform: { define: { "process.env.NODE_ENV": '"production"' }, jsx: "react-jsx" },
  // « use client » ne sert qu'à Next.
  onLog: (n, l, d) => { if (l.code !== "MODULE_LEVEL_DIRECTIVE") d(n, l); },
  output: { file: join(dist, f.replace(/\.tsx?$/, ".js")), format: "iife", minify: f === "panneau.tsx" },
})));
for (const f of ["manifest.json", "panneau.html", "icones"]) cpSync(join(src, f), join(dist, f), { recursive: true });
cpSync(join(racine, "node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-opsz-normal.woff2"), join(dist, "police.woff2"));
writeFileSync(join(dist, "panneau.css"), ["app/globals.css", "app/styles/atelier.css", "app/styles/carnet.css", "extension/panneau.css"].map((f) => readFileSync(join(racine, f), "utf8")).join("\n"));

/** Une archive zip toute simple, toujours identique pour un même contenu. */
const noms = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(dist.length + 1)).sort();
const locaux = [], centraux = [];
let place = 0;
for (const n of noms) {
  const brut = readFileSync(join(dist, n)), serre = deflateRawSync(brut, { level: 9 }), nom = Buffer.from(`paraphe-extension/${n}`);
  const c = Buffer.alloc(26);
  c.writeUInt16LE(20, 0); c.writeUInt16LE(0x800, 2); c.writeUInt16LE(8, 4); c.writeUInt16LE(0, 6); c.writeUInt16LE(0x5c21, 8);
  c.writeUInt32LE(crc32(brut), 10); c.writeUInt32LE(serre.length, 14); c.writeUInt32LE(brut.length, 18); c.writeUInt16LE(nom.length, 22);
  const local = Buffer.concat([Buffer.from("PK\x03\x04"), c, nom, serre]), fin = Buffer.alloc(14);
  fin.writeUInt32LE(place, 10);
  centraux.push(Buffer.concat([Buffer.from("PK\x01\x02"), Buffer.from([20, 0]), c, fin, nom]));
  locaux.push(local); place += local.length;
}
const table = Buffer.concat(centraux), bout = Buffer.alloc(18);
bout.writeUInt16LE(noms.length, 4); bout.writeUInt16LE(noms.length, 6); bout.writeUInt32LE(table.length, 8); bout.writeUInt32LE(place, 12);
mkdirSync(join(racine, "public/extension"), { recursive: true });
writeFileSync(join(racine, "public/extension/paraphe-extension.zip"), Buffer.concat([...locaux, table, Buffer.from("PK\x05\x06"), bout]));
console.log(`Extension prête : ${noms.length} fichiers, ${Math.round((place + table.length) / 1024)} Ko.`);
