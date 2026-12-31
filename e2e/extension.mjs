// L'extension dans un vrai Chromium, sur un autre site que le nôtre. Avant : node scripts/extension.mjs.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { build } from "rolldown";

const ici = new URL(".", import.meta.url).pathname, dossier = mkdtempSync(join(tmpdir(), "paraphe-"));
mkdirSync(join(ici, "captures"), { recursive: true });
await build({ input: join(ici, "site/formulaire.tsx"), platform: "browser", logLevel: "warn", transform: { define: { "process.env.NODE_ENV": '"production"' }, jsx: "react-jsx" }, output: { file: join(dossier, "f.js"), format: "iife" } });
// Chrome demande l'accès au site dans une fenêtre qu'un test ne peut pas cliquer : ici, il est déjà donné, pour cet ordinateur seulement.
cpSync(join(ici, "../extension/dist"), join(dossier, "ext"), { recursive: true });
const m = JSON.parse(readFileSync(join(dossier, "ext/manifest.json"), "utf8"));
assert.deepEqual(m.permissions, ["sidePanel", "scripting", "storage", "alarms", "activeTab"], "pas de permission en trop");
writeFileSync(join(dossier, "ext/manifest.json"), JSON.stringify({ ...m, host_permissions: ["http://127.0.0.1/*"] }));

const clients = [["Garage Mistral", "1 250,50 €", "14/02/2027", "Service"], ["Hôtel du Phare", "80,00 €", "15/02/2027", "Matériel"], ["École Bleue", "430,00 €", "", "Service"], ["Ferme Ozanne", "99,90 €", "17/02/2027", "Matériel"]];
const fiches = [];
const page = (titre, corps) => `<!doctype html><html lang="fr"><title>${titre}</title><body style="font:16px sans-serif"><nav><a href="/clients">Clients</a> <a href="/fiches">Fiches</a></nav><h1>${titre}</h1>${corps}</body></html>`;
const site = createServer((q, r) => {
  const rendre = (t, c) => { r.writeHead(200, { "content-type": "text/html; charset=utf-8", "content-security-policy": "default-src 'self'; style-src 'unsafe-inline'" }); r.end(page(t, c)); };
  if (q.url === "/f.js") { r.writeHead(200, { "content-type": "text/javascript" }); r.end(readFileSync(join(dossier, "f.js"))); return; }
  if (q.url === "/compte") { rendre("Compte", '<form action="/fiches"><input type="password" aria-label="Mot de passe" name="p"><input autocomplete="cc-number" aria-label="Carte"></form>'); return; }
  if (q.method === "POST") { let b = ""; q.on("data", (d) => (b += d)).on("end", () => { fiches.push(Object.fromEntries(new URLSearchParams(b))); r.writeHead(303, { location: "/fiches" }); r.end(); }); return; }
  if (q.url === "/clients") rendre("Clients", `<table><thead><tr><th>Client</th><th>Total</th><th>Échéance</th><th>Genre</th></tr></thead><tbody>${clients.map((l) => `<tr>${l.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
  else if (q.url === "/nouveau") rendre("Nouvelle fiche", '<div id="app"></div><script src="/f.js"></script>');
  else rendre("Fiches", `<a href="/nouveau" target="_blank">Nouvelle fiche</a><ul>${fiches.map((f, i) => `<li>Fiche ${1000 + i * 37} : ${f.client}, ${f.montant}</li>`).join("")}</ul>`);
}).listen(0, "127.0.0.1");
await new Promise((ok) => site.on("listening", ok));
const U = `http://127.0.0.1:${site.address().port}`;

const nav = await chromium.launchPersistentContext(join(dossier, "profil"), { channel: "chromium", args: [`--disable-extensions-except=${dossier}/ext`, `--load-extension=${dossier}/ext`, "--disable-3d-apis"], viewport: { width: 1100, height: 800 }, reducedMotion: "reduce" });
const erreurs = [];
try {
  const fond = nav.serviceWorkers()[0] ?? await nav.waitForEvent("serviceworker");
  const id = new URL(fond.url()).host;
  const s = nav.pages()[0], p = await nav.newPage();
  for (const x of [s, p]) { x.setDefaultTimeout(15_000); x.on("pageerror", (e) => erreurs.push(e.message)); }
  await p.setViewportSize({ width: 400, height: 800 });
  await p.goto(`chrome-extension://${id}/panneau.html`);
  const photo = (n) => p.screenshot({ path: join(ici, `captures/ext-${n}.png`) });

  await s.goto(`${U}/clients`); await s.bringToFront();
  await p.getByRole("button", { name: "Lire le tableau de cette page" }).click();
  await p.getByText("4 lignes, avec Client, Total, Échéance, Genre").waitFor();
  await s.goto(`${U}/fiches`); await s.bringToFront();
  await p.waitForFunction(() => document.querySelector("input[type=url]").value.endsWith("/fiches"));
  await photo("1-depart");
  await p.getByRole("button", { name: "Commencer" }).click();
  await p.getByRole("heading", { name: /À vous/ }).waitFor();

  // La démonstration, à la main : deux pages, un lien vers un nouvel onglet, des champs React.
  await s.getByRole("link", { name: "Nouvelle fiche" }).click();
  await s.getByPlaceholder("Nom du client").click();
  assert.equal(nav.pages().length, 2, "le lien s'ouvre dans le même onglet");
  await p.getByText("Cliquer sur « Nouvelle fiche »").waitFor();
  await new Promise((r) => setTimeout(r, 300));
  await s.getByPlaceholder("Nom du client").click();
  await p.locator(".valeurs button", { hasText: "Garage Mistral" }).click();
  await s.getByLabel("Montant").fill("1250.50");
  // Au clavier, pour de vrais gestes : le carnet ignore ce qu'un script fait à la place de la personne.
  await s.getByLabel("Payable le").focus(); await s.keyboard.type("02142027");
  await s.getByLabel("Type").focus(); await s.keyboard.type("Service"); await s.keyboard.press("Enter");
  await s.getByRole("button", { name: "Créer la fiche" }).click();
  await s.getByText("Garage Mistral, 1250.50").waitFor();
  await p.locator(".vu li").nth(5).waitFor();
  await photo("2-vu");
  await p.getByRole("button", { name: "J'ai fini" }).click();
  await p.getByRole("heading", { name: /compris/ }).waitFor();
  assert.deepEqual(await p.locator(".compris select").evaluateAll((l) => l.map((x) => x.value)), ["Client", "Total", "Échéance", "Genre"], "chaque valeur a retrouvé sa colonne");
  await photo("3-compris");

  await p.getByText("Je signe une fois").click();
  await p.getByRole("button", { name: /Signer et lancer/ }).click();
  await p.getByRole("heading", { name: /fini ce que je pouvais/ }).waitFor({ timeout: 40_000 });
  await photo("4-fini");
  assert.deepEqual(await p.locator(".avance em").allTextContents(), ["Faite", "Incomplète", "Faite"]);
  assert.deepEqual(fiches.map((f) => Object.values(f).join("|")), ["Garage Mistral|1250.50|2027-02-14|s", "Hôtel du Phare|80.00|2027-02-15|m", "Ferme Ozanne|99.90|2027-02-17|m"]);

  // Un mot de passe et une carte ne laissent aucune trace.
  await p.getByRole("button", { name: "Retour aux tâches" }).click();
  await s.goto(`${U}/clients`); await s.bringToFront();
  await p.getByRole("button", { name: "Lire le tableau de cette page" }).click();
  await p.getByText("4 lignes, avec").waitFor();
  await s.goto(`${U}/compte`); await s.bringToFront();
  await p.waitForFunction(() => document.querySelector("input[type=url]").value.endsWith("/compte"));
  await p.getByRole("button", { name: "Commencer" }).click();
  await p.getByRole("heading", { name: /À vous/ }).waitFor();
  await s.getByLabel("Carte").fill("4111111111111111"); await s.getByLabel("Mot de passe").fill("tres-secret"); await s.keyboard.press("Enter");
  await p.locator(".vu li").nth(2).waitFor();
  assert.deepEqual(await p.locator(".vu li").allTextContents(), ["Vous laisser taper «\u00a0Carte\u00a0»", "Vous laisser taper «\u00a0Mot de passe\u00a0»", "Appuyer sur Entrée dans «\u00a0Mot de passe\u00a0»"]);
  await p.getByRole("button", { name: "Annuler" }).click();

  // Tous les jours : le réveil est posé, et le lendemain il ne fait que les nouvelles lignes.
  await p.getByLabel("Tous les jours").click();
  await p.getByLabel("Heure").waitFor();
  for (let i = 0; ; i++) { const a = await fond.evaluate(() => chrome.alarms.getAll()); if (a.length === 1 && a[0].scheduledTime > Date.now()) break; assert.ok(i < 40, "le réveil n'est pas posé"); await new Promise((r) => setTimeout(r, 50)); }
  await photo("5-taches");
  clients.push(["Moulin Vert", "12,00 €", "20/02/2027", "Service"]); clients[2][2] = "18/02/2027";
  const tache = await p.evaluate(async () => (await chrome.storage.local.get("taches")).taches[0].id);
  const [jour] = await Promise.all([nav.waitForEvent("page"), fond.evaluate((n) => chrome.alarms.create(n, { when: Date.now() + 50 }), tache)]);
  await jour.getByRole("heading", { name: "C'est fait." }).waitFor({ timeout: 40_000 });
  assert.deepEqual(await jour.locator(".avance li").allTextContents(), ["École BleueFaite", "Moulin VertFaite"]);
  assert.equal(fiches.length, 5, "aucun doublon");
  assert.deepEqual(erreurs, []);
  console.log("ok  l'extension : montrer une fois sur un vrai site, refaire seul, recommencer le lendemain");
} catch (e) {
  for (const [i, x] of nav.pages().entries()) await x.screenshot({ path: join(ici, `captures/ext-err-${i}.png`) }).catch(() => {});
  console.log(await nav.pages().at(-1).locator("body").innerText().catch(() => ""), erreurs);
  throw e;
} finally { await nav.close(); site.close(); rmSync(dossier, { recursive: true, force: true }); }
