// Les vraies captures de l'outil montrées sur l'accueil, et l'image de partage.
// Après `npm run build` : node scripts/captures.mjs <dossier de sortie> ; les PNG sont ensuite convertis (WebP dans public/captures, JPEG pour app/opengraph-image).
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const sortie = process.argv[2] ?? ".", port = "3234", site = `http://localhost:${port}`;
const serveur = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", port], { stdio: "ignore" });
const nav = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  await new Promise((r) => setTimeout(r, 1500));
  const outil = async (nom, width, height, cible) => {
    const p = await nav.newPage({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: "reduce" });
    await p.goto(`${site}/montrer?demo`);
    await p.locator(".demain").waitFor({ timeout: 60_000 });
    if (width < 900) await p.addStyleTag({ content: ".montrer{height:auto!important;min-height:0!important}.demain,.suites{display:none!important}" });
    await p.addStyleTag({ content: ".visite,.monde{display:none!important}body{background:#dfe3f3!important}.carnet-page{overflow:hidden!important}.carnet-page>.actions{display:none!important}" });
    await p.locator(cible).screenshot({ path: `${sortie}/${nom}.png` });
    await p.close();
  };
  await Promise.all([
    outil("montrer", 1240, 860, ".montrer"), outil("montrer-h", 390, 844, ".carnet-colonne"),
    (async () => {
      const p = await nav.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: "reduce" });
      await p.goto(site);
      await p.locator(".monde[data-pret]").waitFor({ state: "attached", timeout: 60_000 });
      await p.addStyleTag({ content: ".entete,.etapes-film,.m0 .actions{display:none!important}.m0{bottom:44px!important}.m0 h1{font-size:92px!important}.m0 p{font-size:26px!important}" });
      await p.waitForTimeout(1000);
      await p.screenshot({ path: `${sortie}/partage.png` });
    })(),
  ]);
} finally { await nav.close(); serveur.kill(); }
