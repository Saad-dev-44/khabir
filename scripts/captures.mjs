// Les vraies captures de l'outil montrées sur l'accueil, et l'image de partage.
// Après `npm run build` : node scripts/captures.mjs <dossier de sortie> ; les PNG sont ensuite convertis (WebP dans public/captures, JPEG pour app/opengraph-image).
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const sortie = process.argv[2] ?? ".", port = "3234", site = `http://localhost:${port}`;
const dossier = mkdtempSync(join(tmpdir(), "paraphe-captures-"));
const serveur = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", port], { stdio: "ignore", env: { ...process.env, PARAPHE_DOSSIER: dossier } });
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
  // Le Navigateur, ouvert sur un site d'entraînement : une facture montrée, la suivante qui attend la signature. Demande Google Chrome.
  const navigateur = async () => {
    const bac = `${site}/bac/index.html?app=compta`, t = await nav.newPage({ viewport: { width: 1280, height: 800 } });
    await t.goto(bac);
    const place = async (x) => { const b = await x.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    const champs = await Promise.all([0, 1, 2, 3].map((i) => place(t.locator("form input").nth(i)))), bouton = await place(t.getByRole("button", { name: "Enregistrer l'écriture" }));
    const p = await nav.newPage({ viewport: { width: 1240, height: 806 }, deviceScaleFactor: 2, reducedMotion: "reduce" });
    await p.goto(`${site}/navigateur`);
    await p.getByLabel("Adresse du site").fill(bac); await p.keyboard.press("Enter");
    await p.getByRole("textbox", { name: /^Site ouvert : .*Comptabilité/ }).waitFor();
    const clic = async ([x, y]) => { const b = await p.locator(".ecran-zone").boundingBox(); await p.mouse.click(b.x + (x / 1280) * b.width, b.y + (y / 800) * b.height); };
    for (const [i, v] of ["F-2041", "Papeterie Noroît", "248,40 €", "12/01/2027"].entries()) { await clic(champs[i]); await p.keyboard.type(v); }
    await clic(bouton);
    await p.locator(".etapes-flow li", { hasText: "Enregistrer l'écriture" }).waitFor();
    await p.getByRole("button", { name: "Oui, l'enregistrer" }).click();
    await p.getByLabel("Son nom").fill("Saisir une facture");
    for (const s of await p.getByLabel(/^Valeur de/).all()) await s.selectOption("demande");
    await p.getByRole("button", { name: "Enregistrer", exact: true }).click();
    const noms = p.locator(".flows .champ input");
    for (const [i, v] of ["F-2042", "Maison Verrières", "1 890,00 €", "15/01/2027"].entries()) await noms.nth(i).fill(v);
    await p.getByRole("button", { name: "Lancer", exact: true }).click();
    await p.getByRole("button", { name: "Signer", exact: true }).waitFor();
    await p.waitForTimeout(700);
    await p.addStyleTag({ content: ".monde,.entete{display:none!important}body{background:#dfe3f3!important}.naviguer{padding:10px!important}" });
    await p.locator(".naviguer").screenshot({ path: `${sortie}/navigateur.png` });
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(500);
    await p.addStyleTag({ content: ".naviguer{min-height:0!important}.avance,.naviguer .carnet-page>.actions{display:none!important}" });
    await p.locator(".naviguer").screenshot({ path: `${sortie}/navigateur-h.png` });
  };
  await Promise.all([
    navigateur(),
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
} finally { await nav.close(); serveur.kill(); await new Promise((r) => setTimeout(r, 500)); rmSync(dossier, { recursive: true, force: true, maxRetries: 5 }); }
