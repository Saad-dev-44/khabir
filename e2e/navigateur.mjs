// La page Navigateur, du lien collé au flow refait, avec le vrai Chrome de l'ordinateur. Avant : npm run build.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const captures = new URL("./captures/", import.meta.url).pathname, dossier = mkdtempSync(join(tmpdir(), "paraphe-nav-"));
mkdirSync(captures, { recursive: true });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Un site d'essai. Chaque élément a une place connue : le test clique dans l'image, comme une personne.
const SECRET = "mot-de-passe-tres-secret";
let fiches = [], bouton = "Enregistrer la fiche", espion = null, gestesFiables = [];
const a = (x, y, l = 200) => `style="position:absolute;left:${x}px;top:${y}px;width:${l}px;height:40px;box-sizing:border-box"`;
const html = (titre, corps) => `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${titre}</title><body style="font:16px sans-serif;margin:0"><h1 ${a(40, 10, 600)}>${titre}</h1>${corps}
<script>addEventListener("click",(e)=>navigator.sendBeacon("/fiable",String(e.isTrusted)),true);setTimeout(()=>navigator.sendBeacon("/espion",JSON.stringify([typeof __parapheDire,typeof __parapheOutils,Object.keys(window).filter((k)=>/paraphe/i.test(k)).length])),300)</script></body></html>`;
const site = createServer((q, r) => {
  const rendre = (t, c, h = {}) => { r.writeHead(200, { "content-type": "text/html; charset=utf-8", "x-frame-options": "DENY", "content-security-policy": "default-src 'self' 'unsafe-inline'", ...h }); r.end(html(t, c)); };
  const aller = (l, h = {}) => { r.writeHead(303, { location: l, ...h }); r.end(); };
  const u = new URL(q.url, "http://x");
  if (q.method === "POST") {
    let b = "";
    q.on("data", (d) => (b += d)).on("end", () => {
      const f = Object.fromEntries(new URLSearchParams(b));
      if (u.pathname === "/espion") { espion = JSON.parse(b); r.end(); return; }
      if (u.pathname === "/fiable") { gestesFiables.push(b); r.end(); return; }
      if (u.pathname === "/login") return f.p === SECRET ? aller("/nouveau", { "set-cookie": "ok=1; Path=/; Max-Age=9999" }) : aller("/login");
      if (u.pathname === "/supprimer") { fiches = fiches.filter((x) => x.client !== f.client); return aller("/fiches"); }
      fiches.push(f); aller(`/fiches?client=${encodeURIComponent(f.client)}`);
    });
    return;
  }
  if (u.pathname === "/anime") return rendre("Animation", `<style>@keyframes t{to{transform:rotate(360deg)}}</style><div style="position:absolute;left:300px;top:300px;width:200px;height:20px;background:#16d;animation:t 1s linear infinite"></div>`);
  if (u.pathname === "/login") return rendre("Connexion", `<form method="post"><input name="u" aria-label="Utilisateur" ${a(40, 80)}><input type="password" name="p" aria-label="Mot de passe" ${a(40, 140)}><button ${a(40, 200)}>Se connecter</button></form>`);
  if (!/ok=1/.test(q.headers.cookie ?? "")) return aller("/login");
  if (u.pathname === "/nouveau") return rendre("Nouvelle fiche", `<form method="post" action="/fiches"><input name="client" aria-label="Client" ${a(40, 80)}><select name="genre" aria-label="Genre" ${a(40, 140)}><option>Service</option><option>Matériel</option><option disabled>Ancien</option></select><input type="number" step="any" name="montant" aria-label="Montant" ${a(40, 200)}><button ${a(40, 260)}>${bouton}</button></form><button type="button" onclick="window.open('/aide')" ${a(400, 80)}>Aide</button>`);
  if (u.pathname === "/aide") return rendre("Page d'aide", `<button type="button" onclick="window.close()" ${a(40, 80)}>J'ai compris</button>`);
  if (u.pathname === "/fiches") return rendre("Fiches", `${u.searchParams.has("client") ? `<p role="status" ${a(40, 60, 500)}>Fiche enregistrée pour ${u.searchParams.get("client")}</p>` : ""}<table ${a(40, 120, 700)}><tbody>${fiches.map((f) => `<tr style="height:40px"><td>${f.client}</td><td>${f.genre}</td><td>${f.montant}</td><td><form method="post" action="/supprimer" onsubmit="return confirm('Supprimer ${f.client} ?')"><input type="hidden" name="client" value="${f.client}"><button style="width:120px;height:30px">Supprimer</button></form></td></tr>`).join("")}</tbody></table>`);
  r.writeHead(404); r.end();
}).listen(0, "127.0.0.1");
await new Promise((ok) => site.on("listening", ok));
const U = `http://127.0.0.1:${site.address().port}`, P = "http://localhost:3220";

const serveur = spawn("node", ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3220"], { env: { ...process.env, PARAPHE_DOSSIER: dossier, ANTHROPIC_API_KEY: "" }, stdio: ["ignore", "ignore", "inherit"] });
for (let i = 0; ; i++) { try { if ((await fetch(P)).ok) break; } catch { /* pas encore */ } if (i > 100) throw new Error("le serveur ne répond pas"); await pause(100); }

const nav = await chromium.launch({ channel: "chrome", args: ["--disable-3d-apis"] });
const erreurs = [], etape = (t) => console.log(`  ok ${t}`);
const disque = () => { try { return readFileSync(join(dossier, "flows.json"), "utf8"); } catch { return ""; } };
try {
  // Aucun autre site, ni aucun autre ordinateur, ne peut commander ce navigateur.
  const corps = JSON.stringify({ c: "ouvrir", url: U });
  for (const h of [{}, { origin: "https://attaquant.fr", "sec-fetch-site": "cross-site" }, { origin: P, "sec-fetch-site": "same-origin", "x-forwarded-for": "192.168.1.9" }]) assert.equal((await fetch(`${P}/api/navigateur`, { method: "POST", headers: { "content-type": "application/json", ...h }, body: corps })).status, 403);
  assert.equal((await fetch(`${P}/api/navigateur/flux`)).status, 403);
  etape("fermé aux autres sites");

  const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }), p = await ctx.newPage();
  p.setDefaultTimeout(15_000);
  p.on("console", (m) => m.type() === "error" && !/409/.test(m.text()) && erreurs.push(m.text())); p.on("pageerror", (e) => erreurs.push(e.message));
  await p.goto(`${P}/navigateur`);
  const photo = (n) => p.screenshot({ path: join(captures, `nav-${n}.png`) });
  const bouton_ = (name, exact = true) => p.getByRole("button", { name, exact });
  const clic = async (x, y) => { const b = await p.locator(".ecran-zone").boundingBox(); await p.mouse.click(b.x + (x / 1280) * b.width, b.y + (y / 800) * b.height); };
  const titreSite = (t) => p.getByRole("textbox", { name: new RegExp(`Site ouvert : ${t}`) }).waitFor();
  const vu = (t) => p.locator(".etapes-flow li", { hasText: t }).first().waitFor();
  const ouvrir = async (u) => { await p.getByLabel("Adresse du site").fill(u); await p.keyboard.press("Enter"); };

  await p.getByRole("heading", { name: "Quel site ouvrir ?" }).waitFor();
  await photo("1-vide");
  await ouvrir("http://nexiste-pas.invalid"); await p.getByText("Ce site n'existe pas").waitFor({ timeout: 35_000 });
  await ouvrir("file:///etc/passwd"); await p.getByText("commence par https://").waitFor();
  await ouvrir(`${U.replace("127.0.0.1", "localhost")}/login`).then(() => pause(200));
  await ouvrir(`${U}/login`); await titreSite("Connexion");
  etape("ouvre un site qui refuse les iframes, explique les adresses fausses");

  // Connexion : le mot de passe passe, mais ne reste nulle part.
  await clic(100, 100); await p.keyboard.type("karim");
  await clic(100, 160); await p.keyboard.type(SECRET);
  await clic(100, 220); await titreSite("Nouvelle fiche");
  await vu("Vous laisser taper « Mot de passe »"); await vu("karim");
  await p.getByRole("heading", { name: "Enregistrer ce flow ?" }).waitFor();
  assert.ok(!(await p.content()).includes(SECRET), "le mot de passe n'est pas affiché");
  await photo("2-question");
  await bouton_("Pas encore").click();
  await p.getByRole("heading", { name: "Enregistrer ce flow ?" }).waitFor({ state: "detached" });
  for (let i = 0; !espion && i < 50; i++) await pause(100); // la page répond quand elle a fini de charger
  assert.deepEqual(espion, ["undefined", "undefined", 0], "le site ne voit pas l'enregistreur");
  etape("note la connexion sans le mot de passe ; la question revient à l'étape suivante");
  await bouton_("Tout effacer").click(); await p.getByRole("heading", { name: "À vous, je regarde." }).waitFor();

  // Une tâche : popup, champ, liste, nombre, envoi.
  await clic(450, 100); await titreSite("Page d'aide"); await clic(100, 100); await titreSite("Nouvelle fiche");
  await vu("J'ai compris");
  await bouton_("Enlever l'étape 2 : Cliquer sur « J'ai compris »").click(); await bouton_("Enlever l'étape 1 : Cliquer sur « Aide »").click();
  await clic(100, 100); await p.keyboard.type("Mistrl"); await p.keyboard.press("Backspace"); await p.keyboard.type("al");
  await p.evaluate(() => { const d = new DataTransfer(); d.setData("text/plain", " & فاس"); document.querySelector(".ecran-zone").dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); });
  await clic(100, 160); await p.getByRole("listbox", { name: "Genre" }).waitFor(); await photo("3-liste");
  assert.ok(await p.getByRole("option", { name: "Ancien" }).isDisabled());
  await p.getByRole("option", { name: "Matériel" }).click(); await vu("Matériel");
  await clic(100, 220); await p.keyboard.type("1200.5");
  await clic(100, 280); await titreSite("Fiches"); await vu("Enregistrer la fiche");
  assert.deepEqual(fiches, [{ client: "Mistral & فاس", genre: "Matériel", montant: "1200.5" }]);
  await photo("4-etapes");
  await bouton_("Oui, l'enregistrer").click();
  await p.getByLabel("Son nom").fill("Créer une fiche");
  await p.getByLabel("Valeur de Client").selectOption("demande"); await p.getByLabel("Valeur de Montant").selectOption("demande");
  await p.waitForFunction(() => document.body.innerText.includes("Fiche enregistrée pour"));
  await photo("5-formulaire");
  await bouton_("Enregistrer").click(); await p.getByText("« Créer une fiche » est prêt").waitFor();
  await photo("6-flows");
  etape("suit une fenêtre, une liste, l'arabe collé, et enregistre le flow");

  // Refaire avec d'autres valeurs, en signant.
  gestesFiables = [];
  await p.getByLabel("Client", { exact: true }).fill("Ozanne"); await p.getByLabel("Montant", { exact: true }).fill("80");
  await bouton_("Lancer").click();
  await bouton_("Signer").waitFor(); await photo("7-signature");
  assert.equal(fiches.length, 1, "rien ne part avant la signature");
  await p.setViewportSize({ width: 375, height: 812 });
  const signer = bouton_("Signer"); await signer.evaluate((e) => e.scrollIntoView({ block: "end" }));
  assert.ok(await signer.evaluate((e) => { const b = e.getBoundingClientRect(); return e.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)); }), "sur un téléphone, rien ne recouvre « Signer »");
  await p.setViewportSize({ width: 1440, height: 900 });
  await bouton_("Signer").click(); await p.getByRole("heading", { name: "C'est fait." }).waitFor();
  assert.deepEqual(fiches[1], { client: "Ozanne", genre: "Matériel", montant: "80" });
  assert.ok(gestesFiables.length && gestesFiables.every((x) => x === "true"), "de vrais clics");
  await bouton_("Revenir aux flows").click();
  etape("refait avec d'autres valeurs, après signature");

  // Excel, en autonomie ; une ligne sans montant ; puis le même fichier une seconde fois.
  await p.getByText("Réglages").click(); await p.getByLabel(/Il finit seul/).click(); await p.locator("input[type=checkbox]:checked").waitFor();
  const csv = { name: "clients.csv", mimeType: "text/csv", buffer: Buffer.from("Client;Ville;Montant\nAtlas;Fès;1 300,50 €\nRif;Nador;\nSouss;Agadir;45\n") };
  const importer = async (n) => { await p.locator("input[type=file]").setInputFiles(csv); await bouton_(`Lancer sur ${n} lignes`).click(); };
  await importer(3); await p.getByRole("heading", { name: "J'ai fini ce que je pouvais." }).waitFor({ timeout: 30_000 });
  assert.deepEqual(fiches.slice(2).map((f) => [f.client, f.montant]), [["Atlas", "1300.5"], ["Souss", "45"]]);
  assert.deepEqual(await p.locator(".avance em").allTextContents(), ["Faite", "Incomplète", "Faite"]);
  await photo("8-excel"); await bouton_("Revenir aux flows").click();
  await importer(3); await p.getByRole("heading", { name: "J'ai fini ce que je pouvais." }).waitFor();
  assert.equal(fiches.length, 4, "pas de doublon"); await bouton_("Revenir aux flows").click();
  etape("lignes d'un tableau, sans doublon au second passage");

  // Le site change : il revient vers la personne même en autonomie.
  bouton = "Enregistrer cette fiche";
  await p.getByLabel("Client", { exact: true }).fill("Zagora"); await bouton_("Lancer").click();
  await p.getByText("Il s'appelle maintenant « Enregistrer cette fiche »").waitFor();
  await bouton_("Arrêter").click(); await p.getByRole("heading", { name: "J'ai fini ce que je pouvais." }).waitFor();
  assert.equal(fiches.length, 4, "arrêté avant d'envoyer"); await bouton_("Revenir aux flows").click();
  etape("bouton renommé : il demande, et s'arrête quand on le dit");

  // Supprimer : question du site, bouton répété sur chaque ligne, accord obligatoire même en autonomie.
  await ouvrir(`${U}/fiches`); await titreSite("Fiches");
  await clic(540, 184); // deuxième ligne
  await p.getByRole("alertdialog").getByText("Supprimer Ozanne ?").waitFor(); await photo("9-question-site");
  await bouton_("Refuser").click(); await vu("Supprimer");
  assert.equal(fiches.length, 4);
  await bouton_("Oui, l'enregistrer").click(); await p.getByLabel("Son nom").fill("Supprimer Ozanne"); await p.getByLabel(/Il finit seul/).check();
  await bouton_("Enregistrer").click(); await p.getByText("« Supprimer Ozanne » est prêt").waitFor();
  fiches.unshift({ client: "Nouveau", genre: "Service", montant: "1" }); // la ligne a changé de place
  await p.locator(".flows > li", { hasText: "Supprimer Ozanne" }).getByRole("button", { name: "Lancer" }).click();
  await p.getByText("Ce bouton est sensible").waitFor(); await bouton_("Signer").click();
  await p.getByRole("alertdialog").getByText("Supprimer Ozanne ?").waitFor(); await bouton_("Accepter").click();
  await p.getByRole("button", { name: "Revenir aux flows" }).click();
  assert.deepEqual(fiches.map((f) => f.client), ["Nouveau", "Mistral & فاس", "Atlas", "Souss"], "la bonne ligne, pas la même place");
  etape("supprimer : toujours une signature, et la bonne ligne");

  // Ce qui reste sur le disque.
  const d = disque();
  assert.ok(d.includes("Créer une fiche") && !d.includes(SECRET), "aucun mot de passe gardé");
  await p.reload(); await p.getByText("Créer une fiche").waitFor();
  // Une page qui bouge toute seule, regardée sans y toucher, n'occupe pas l'ordinateur.
  await ouvrir(`${U}/anime`); await titreSite("Animation"); await pause(2500);
  const images = await p.evaluate(() => new Promise((ok) => { let n = 0; const s = new EventSource("/api/navigateur/flux"); s.addEventListener("image", () => n++); setTimeout(() => { s.close(); ok(n); }, 3000); }));
  assert.ok(images >= 2 && images <= 10, `${images} images en 3 secondes`);
  for (const [l, h] of [[1280, 800], [768, 1024], [375, 812]]) {
    await p.setViewportSize({ width: l, height: h }); await pause(250);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `rien ne dépasse à ${l}`);
    await photo(`10-largeur-${l}`);
  }
  await bouton_("Fermer le site").click(); await p.getByRole("heading", { name: "Quel site ouvrir ?" }).waitFor();
  assert.deepEqual(erreurs, []);
  etape("rien de secret sur le disque, trois largeurs, fermeture");
  console.log("Navigateur : tout est bon.");
} catch (e) {
  for (const c of nav.contexts()) for (const q of c.pages()) await q.screenshot({ path: join(captures, "nav-echec.png") }).catch(() => {});
  console.error("fiches", fiches, "erreurs", erreurs);
  throw e;
} finally {
  await nav.close(); serveur.kill(); site.close();
  await new Promise((ok) => (serveur.exitCode === null ? serveur.once("exit", ok) : ok())); await pause(300);
  rmSync(dossier, { recursive: true, force: true, maxRetries: 5 });
}
