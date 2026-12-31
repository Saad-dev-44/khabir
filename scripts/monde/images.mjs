// Les images fixes de la ville : vues pendant le chargement, et partout où la 3D ne peut pas tourner.
// Après `npm run build` : node scripts/monde/images.mjs <dossier de sortie> ; les PNG sont ensuite convertis en WebP dans public/monde/.
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const seulement = process.argv[3]; // facultatif : une seule vue
const sortie = process.argv[2] ?? ".", port = "3233";
const serveur = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", port], { stdio: "ignore" });
const nav = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  await new Promise((r) => setTimeout(r, 1500));
  for (const [suffixe, width, height] of [["", 1600, 1000], ["-h", 640, 1386]]) {
    await Promise.all(Object.entries({ film: "/", atelier: "/atelier", gains: "/gains", verifier: "/verifier", projet: "/dossier", routines: "/routines" }).filter(([n]) => !seulement || n === seulement).map(async ([nom, chemin]) => {
      const p = await nav.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
      await p.goto(`http://localhost:${port}${chemin}`);
      await p.locator(".monde[data-pret]").waitFor({ state: "attached", timeout: 60_000 });
      await p.addStyleTag({ content: "body>:not(.monde){visibility:hidden!important}.scene::before{opacity:0!important}" });
      await p.waitForTimeout(1200);
      await p.screenshot({ path: `${sortie}/vue-${nom}${suffixe}.png` });
      await p.close();
    }));
  }
} finally { await nav.close(); serveur.kill(); }
