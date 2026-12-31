// Parcours complets dans un vrai Chromium. Avant : npm run build. Lance ses propres serveurs, puis les arrête.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { chromium } from "playwright";

const SANS = "http://localhost:3210";
const AVEC = "http://localhost:3211";
const captures = new URL("./captures/", import.meta.url).pathname;
mkdirSync(captures, { recursive: true });

// Faux serveur Claude : vérifie notre demande et renvoie la réponse voulue par chaque test.
let recu = null;
let simuler = () => ({});
const faux = createServer((req, res) => {
  let b = "";
  req.on("data", (d) => (b += d)).on("end", () => {
    recu = JSON.parse(b);
    const { statut = 200, texte = "", fin = "end_turn" } = simuler();
    res.writeHead(statut, { "content-type": "application/json" });
    res.end(JSON.stringify(statut === 200
      ? { id: "m", type: "message", role: "assistant", model: "x", content: texte ? [{ type: "text", text: texte }] : [], stop_reason: fin, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }
      : { type: "error", error: { type: "api_error", message: "panne" } }));
  });
}).listen(3212);

const next = (port, env) => spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", port],
  { env: { ...process.env, ANTHROPIC_API_KEY: "", ...env }, stdio: ["ignore", "ignore", "inherit"] });
const serveurs = [next("3210", { PARAPHE_SECRET: "secret-de-test-assez-long-pour-le-sceau" }), next("3211", { ANTHROPIC_API_KEY: "cle-factice", ANTHROPIC_BASE_URL: "http://localhost:3212", PARAPHE_MAX_PAR_JOUR: "6", NO_PROXY: "localhost" })];
const pret = async (u) => { for (let i = 0; i < 100; i++) { try { if ((await fetch(u)).ok) return; } catch { /* pas encore */ } await new Promise((r) => setTimeout(r, 100)); } throw new Error(`${u} ne répond pas`); };

// Un navigateur sans 3D pour presque tout, un autre avec la ville pour le parcours de l'accueil : sans carte graphique elle prendrait la machine à elle seule.
const nav = await chromium.launch({ args: ["--disable-3d-apis"] });
const nav3d = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const erreurs = [];
async function ouvrir(options = {}, chemin = "/atelier", avec = nav) {
  const ctx = await avec.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", ...options }); // sans carte graphique, les animations prennent tout le processeur
  const p = await ctx.newPage();
  p.setDefaultTimeout(20_000);
  p.on("console", (m) => m.type() === "error" && erreurs.push(m.text()));
  p.on("pageerror", (e) => erreurs.push(e.message));
  await p.goto(SANS + chemin);
  return p;
}
const site = (p) => p.frameLocator("iframe");
const lancer = async (p, metier) => {
  await p.getByLabel("Aller vite").check();
  await p.getByRole("button", { name: metier }).click();
  await p.getByRole("button", { name: "Lancer le plan" }).click();
};
const dessiner = async (p) => {
  const b = await p.locator(".signer-zone, .carnet .trace.vif").boundingBox();
  await p.mouse.move(b.x + b.width * 0.2, b.y + b.height * 0.7);
  await p.mouse.down();
  for (let i = 1; i <= 40; i++) await p.mouse.move(b.x + b.width * (0.2 + i * 0.015), b.y + b.height * (0.5 + 0.33 * Math.cos(i / 3)));
  await p.mouse.up();
};
const signer = (p) => p.getByRole("button", { name: "Signer", exact: true });
const etats = (p) => p.locator(".pv .pastille").allTextContents();
const vers = (p, vue) => p.locator(".vues").getByRole("button", { name: vue, exact: true }).click();
const fini = (p) => p.getByRole("button", { name: "Relancer le plan" }).waitFor();
const photo = (p, nom, o = {}) => p.screenshot({ path: `${captures}${nom}.png`, ...o });

const seul = process.argv[2]; // facultatif : un mot du nom du parcours à lancer seul
const tests = {
  async "mon tableau : lire, affiner, signer, repartir avec de vrais fichiers"() {
    const p = await ouvrir();
    const appels = [];
    p.on("request", (r) => r.method() === "POST" && appels.push({ url: r.url(), corps: r.postData() }));
    await p.getByRole("button", { name: /^Votre tableau/ }).click();
    await p.locator("#collage").fill("juste une phrase");
    await p.getByRole("button", { name: "Lire ce tableau" }).click();
    await p.locator(".erreur-texte").waitFor();
    await p.locator("input[type=file]").setInputFiles({ name: "clients.csv", mimeType: "text/csv", buffer: Buffer.from("Client;E-mail;Montant;\xc9tat\nZo\xe9;zoe@z.example;900,00;D\xfb\nL\xe9o;leo@l.example;100,00;D\xfb\nIda;ida-sans-adresse;800,00;D\xfb\n<b>Ugo</b>;ugo@u.example;700,00;R\xe9gl\xe9", "latin1") });
    await p.getByText("4 lignes et 4 colonnes lues").waitFor();
    await photo(p, "7-tableau");
    await p.getByRole("button", { name: "Préparer le plan" }).click();
    await p.getByLabel("Votre message").fill("seulement plus de 500 €");
    await p.getByRole("button", { name: "Envoyer", exact: true }).click();
    await p.getByText(/Plan modifié/).waitFor();
    assert.ok((await p.locator(".fil").textContent()).match(/non valable\s: Ida/));
    await p.getByLabel("Aller vite").check();
    await p.getByRole("button", { name: "Lancer le plan" }).click();
    await p.getByRole("button", { name: /Signer aussi/ }).click();
    await fini(p);
    assert.deepEqual(await etats(p), ["Faite", "Incomplète", "Faite"]);
    const prendre = async (nom) => { const [f] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: nom }).click()]); const c = `${captures}${f.suggestedFilename()}`; await f.saveAs(c); return c; };
    await vers(p, "À emporter");
    await photo(p, "9-emporter");
    const zip = await prendre("Télécharger les fichiers");
    const noms = execFileSync("python3", ["-I", "-c", "import sys,zipfile,email,email.policy\nz=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None\nfor n in z.namelist():\n m=email.message_from_bytes(z.read(n),policy=email.policy.default);print(m['to'],'|',m['subject'],'|',len(m.get_content())>40)", zip], { encoding: "utf8" });
    assert.equal(noms, "zoe@z.example | Votre dossier : Zoé | True\nugo@u.example | Votre dossier : <b>Ugo</b> | True\n");
    const w = JSON.parse(readFileSync(await prendre("Automatiser avec n8n"), "utf8"));
    assert.equal(w.nodes.length, 10);
    assert.ok(!JSON.stringify(w).includes("zoe@"), "aucune ligne du tableau dans le workflow");
    assert.ok(appels.every((x) => x.url.endsWith("/api/sceau") && /^\{"empreinte":"[0-9a-f]{64}"\}$/.test(x.corps)), "seule l'empreinte part au serveur");
    const preuve = await prendre("Télécharger la preuve");
    await vers(p, "Procès-verbal");
    await p.locator(".tampon").waitFor();
    await photo(p, "8-releve");
    await vers(p, "À emporter");
    await p.getByRole("link", { name: /Calculer ce que/ }).click();
    await p.getByRole("button", { name: "Utiliser ma mesure" }).click();
    await photo(p, "12-gains");
    await p.goto(`${SANS}/verifier`);
    await p.locator("input[type=file]").setInputFiles(preuve);
    await p.getByRole("heading", { name: "Intact" }).waitFor();
    await p.waitForTimeout(500);
    await photo(p, "10-intact", { fullPage: true });
    await p.setViewportSize({ width: 390, height: 844 });
    await photo(p, "11-preuve-mobile", { fullPage: true });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "le procès-verbal tient sur un téléphone");
    await p.pdf({ path: `${captures}pv.pdf`, format: "A4" });
    const papier = execFileSync("pdftotext", ["-l", "1", `${captures}pv.pdf`, "-"], { encoding: "utf8" });
    assert.ok(papier.includes("Procès-verbal") && papier.includes("zoe@z.example"), "la première page imprimée montre ce qui a été signé");
    await p.locator("input[type=file]").setInputFiles({ name: "faux.json", mimeType: "application/json", buffer: Buffer.from(readFileSync(preuve, "utf8").replace("900,00", "100,00")) });
    await p.getByRole("heading", { name: "Modifié", exact: true }).waitFor();
    await photo(p, "11-modifie-mobile");
    await p.locator("input[type=file]").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") });
    await p.getByText(/n'est pas un procès-verbal/).waitFor();
  },
  async "un vrai fichier Excel, avec dates et feuille cachée"() {
    const x = `${captures}rdv.xlsx`;
    execFileSync("python3", ["-I", "-c", `import sys,openpyxl,datetime as d
w=openpyxl.Workbook();w.active.title='cache';w.active['A1']='secret';w.active.sheet_state='hidden'
s=w.create_sheet('RDV');s.append(['Nom','Date','Heure','Montant']);s.append(['Zoé & fils',d.datetime(2027,1,12),d.time(9,30),1234.5]);s.append(['Léo',d.datetime(2027,1,13),None,10]);w.active=1;w.save(sys.argv[1])`, x]);
    const p = await ouvrir();
    await p.getByRole("button", { name: /^Votre tableau/ }).click();
    await p.locator("input[type=file]").setInputFiles(x);
    await p.getByText("2 lignes et 4 colonnes lues").waitFor();
    await p.getByLabel("Créer un rendez-vous par ligne").check();
    await p.getByRole("button", { name: "Préparer le plan" }).click();
    await p.getByText(/1 ligne a une information manquante\s: Léo/).waitFor();
    await site(p).getByRole("cell", { name: "Zoé & fils" }).waitFor();
    assert.deepEqual(await site(p).locator("tbody tr").first().locator("td").allTextContents(), ["Zoé & fils", "12/01/2027", "09:30", "1234,5"]);
    await p.getByLabel("Aller vite").check();
    await p.getByRole("button", { name: "Lancer le plan" }).click();
    await signer(p).click();
    await fini(p);
    assert.deepEqual(await etats(p), ["Faite", "Incomplète"]);
  },
  async "le chat repart d'un tableau à un dossier"() {
    const p = await ouvrir();
    const appels = [];
    p.on("request", (r) => r.method() === "POST" && appels.push({ corps: r.postData() }));
    await p.getByRole("button", { name: /^Votre tableau/ }).click();
    await p.getByRole("button", { name: "Essayer avec un exemple" }).click();
    await p.getByRole("button", { name: "Préparer le plan" }).click();
    await p.getByText(/J'ai votre tableau/).waitFor();
    await p.getByRole("button", { name: /^Comptabilité/ }).click();
    await p.getByText(/je prends les factures/).waitFor();
    assert.equal(appels.length, 1);
    assert.ok(!appels[0].corps.includes("votre tableau"), "l'ancien échange reste privé");
  },
  async "le dossier de projet"() {
    const p = await ouvrir();
    await p.getByRole("link", { name: "Projet", exact: true }).click();
    await p.getByRole("heading", { level: 1, name: /De la démonstration/ }).waitFor();
    await photo(p, "13-projet", { fullPage: true });
    await p.setViewportSize({ width: 390, height: 844 });
    for (const u of ["/dossier", "/verifier", "/gains", "/atelier", "/"]) {
      await p.goto(SANS + u);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `pas de débordement sur ${u}`);
    }
  },
  async "comptabilité, puis relance sans doublon"() {
    const p = await ouvrir({ reducedMotion: "no-preference", viewport: { width: 1100, height: 700 } }, "/", nav3d);
    await p.locator(".monde[data-pret]").waitFor({ state: "attached" });
    await p.waitForTimeout(600);
    await photo(p, "1-accueil");
    await p.evaluate(() => { const l = document.querySelector(".piste"); scrollTo({ top: 0.62 * (l.offsetHeight - innerHeight), behavior: "instant" }); });
    await p.waitForTimeout(300);
    await dessiner(p);
    await p.getByRole("button", { name: "C'est mon paraphe" }).click();
    await p.waitForTimeout(1500);
    await photo(p, "1-signe");
    const dessin = await p.evaluate(() => JSON.parse(sessionStorage.getItem("paraphe.trace"))[0]);
    await p.evaluate(() => { const l = document.querySelector(".piste"); scrollTo({ top: l.offsetHeight - innerHeight, behavior: "instant" }); });
    await p.getByRole("link", { name: "Lui confier un vrai dossier" }).click();
    await p.waitForURL("**/atelier");
    await lancer(p, "Comptabilité");
    await signer(p).waitFor();
    await photo(p, "2-signature");
    assert.equal(await site(p).locator("#tableau-ecritures tbody tr").count(), 0, "rien avant l'accord");
    await signer(p).click();
    await p.getByRole("button", { name: /Signer aussi/ }).click();
    await fini(p);
    assert.deepEqual(await etats(p), ["Faite", "Faite", "Incomplète", "Faite"]);
    assert.equal(await p.locator(".bon.signe .trace path").first().getAttribute("d"), dessin, "c'est le paraphe du visiteur");
    assert.equal(await site(p).locator("#tableau-ecritures tbody tr").count(), 3);
    await photo(p, "3-resultat");
    await vers(p, "Journal");
    const [f] = await Promise.all([p.waitForEvent("download"), p.getByRole("button", { name: "Télécharger le journal (CSV)" }).click()]);
    assert.equal(f.suggestedFilename(), "journal-paraphe.csv");
    await p.getByRole("button", { name: "Relancer le plan" }).click();
    await p.getByRole("button", { name: "Arrêter" }).waitFor();
    await fini(p);
    assert.deepEqual(await etats(p), ["Déjà présente", "Déjà présente", "Incomplète", "Déjà présente"]);
  },
  async "bâtiment après une refonte des sites"() {
    const p = await ouvrir();
    await p.getByLabel(/refonte/).check();
    await lancer(p, "Bâtiment");
    await signer(p).waitFor();
    await photo(p, "4-refonte");
    await p.getByRole("button", { name: /Signer aussi/ }).click();
    await fini(p);
    assert.deepEqual(await etats(p), ["Faite", "Faite", "Faite", "Incomplète"]);
    await vers(p, "Journal");
    assert.ok((await p.locator(".journal").textContent()).includes("s'appelle maintenant"));
  },
  async "les autres destinations après une refonte"() {
    for (const metier of ["Comptabilité", "Recrutement"]) {
      const q = await ouvrir();
      await q.getByLabel(/refonte/).check();
      await lancer(q, metier);
      await q.getByRole("button", { name: /Signer aussi/ }).click();
      await fini(q);
      assert.deepEqual(await etats(q), metier === "Recrutement" ? ["Faite", "Faite", "Faite", "Incomplète"] : ["Faite", "Faite", "Incomplète", "Faite"]);
    }
  },
  async "formulaire modifié pendant la lecture, puis arrêt"() {
    const p = await ouvrir();
    await lancer(p, "Recrutement");
    await signer(p).waitFor();
    await site(p).locator("#rdv-objet").fill("Objet changé à la main");
    await signer(p).click();
    await p.getByText(/a changé pendant/).waitFor();
    assert.ok((await p.locator(".bon dl").textContent()).includes("Objet changé à la main"));
    await p.getByRole("button", { name: "Arrêter" }).click();
    await fini(p);
    assert.equal(await site(p).locator("#tableau-rdv tbody tr").count(), 0);
  },
  async "chat : modifier, expliquer, refuser"() {
    const p = await ouvrir();
    const dire = async (t) => { await p.getByLabel("Votre message").fill(t); await p.getByRole("button", { name: "Envoyer", exact: true }).click(); await p.locator(".attente").waitFor({ state: "detached" }); };
    const dernier = async () => p.locator(".bulle.paraphe").last().textContent();
    await p.getByRole("button", { name: "Bâtiment" }).click();
    await p.getByRole("button", { name: "Lancer le plan" }).waitFor();
    await dire("seulement plus de 15 jours");
    assert.match(await dernier(), /Plan modifié.*«\s15\s»/s);
    await dire("explique l'étape 6");
    assert.match(await dernier(), /accord/);
    await dire("paie toutes les factures");
    assert.match(await dernier(), /ni supprimer ni payer/);
    await dire("<img src=x onerror=alert(1)>");
    assert.equal(await p.locator(".fil img").count(), 0);
  },
  async "mobile et clavier"() {
    const p = await ouvrir({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390);
    await photo(p, "5-mobile");
    await p.getByRole("button", { name: "Bâtiment" }).click();
    await p.getByRole("button", { name: "Lancer le plan" }).waitFor();
    await vers(p, "Site");
    await p.getByLabel("Aller vite").check();
    await vers(p, "Échange");
    await p.getByRole("button", { name: "Lancer le plan" }).click();
    await signer(p).waitFor();
    await p.waitForTimeout(700);
    await photo(p, "6-mobile-signature");
    assert.equal(await p.evaluate(() => document.activeElement?.id), "bon-titre");
    assert.ok((await p.locator(".bon dd.long").evaluate((e) => e.scrollHeight <= e.clientHeight + 1)), "tout le message est visible avant de signer");
    await p.keyboard.press("Tab");
    while (!(await p.evaluate(() => document.activeElement?.textContent === "Signer"))) await p.keyboard.press("Tab");
    await p.keyboard.press("Enter");
    await p.locator(".bon.signe").first().waitFor();
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390);
  },
  async "sans 3D : l'image fixe reste, on signe à plat"() {
    const p = await ouvrir({ viewport: { width: 390, height: 844 } }, "/");
    assert.ok((await p.request.get(SANS + (await p.locator(".monde").evaluate((e) => getComputedStyle(e).backgroundImage.match(/\/monde\/[^"]+/)[0])))).ok(), "l'image fixe existe");
    await p.locator(".etapes-film").getByRole("button", { name: "Signer" }).click();
    await p.locator(".signer-zone.plat").waitFor();
    await p.waitForTimeout(300);
    await dessiner(p);
    await photo(p, "10-sans-3d");
    await p.getByRole("button", { name: "C'est mon paraphe" }).click();
    await p.getByRole("button", { name: "Continuer" }).click();
    await p.getByRole("heading", { name: "Tout se prouve." }).waitFor();
  },
  async "API : contrôles et passage par Claude"() {
    const corps = { message: "Relance les devis", historique: [], recette: null, bilan: null };
    const poster = (u, c = corps, origine = u) => fetch(`${u}/api/assistant`, { method: "POST", headers: { origin: origine, "content-type": "application/json" }, body: typeof c === "string" ? c : JSON.stringify(c) });
    assert.equal((await poster(SANS, corps, "https://ailleurs.example")).status, 403);
    assert.equal((await poster(SANS, "{")).status, 400);
    assert.equal((await poster(SANS, { ...corps, message: "x".repeat(601) })).status, 400);
    assert.equal((await poster(SANS, "x".repeat(40_000))).status, 413);
    const local = await (await poster(SANS)).json();
    assert.equal(local.mode, "local");

    simuler = () => ({ texte: JSON.stringify({ reponse: "Plan prêt.", recette: local.recette }) });
    const ok = await (await poster(AVEC)).json();
    assert.deepEqual([ok.mode, ok.reponse], ["claude", "Plan prêt."]);
    assert.equal(recu.output_config.format.type, "json_schema");
    assert.ok(!JSON.stringify(recu).includes("tilleuls"), "les données des sites ne partent pas chez Claude");
    simuler = () => ({ texte: JSON.stringify({ reponse: "x", recette: { ...local.recette, champs: [] } }) });
    assert.equal((await (await poster(AVEC)).json()).raison, "reponse", "recette hors catalogue refusée");
    simuler = () => ({ fin: "refusal" });
    assert.equal((await (await poster(AVEC)).json()).raison, "reponse");
    simuler = () => ({ statut: 400 });
    assert.equal((await (await poster(AVEC)).json()).raison, "panne");
    let raison;
    for (let i = 0; i < 3; i++) raison = (await (await poster(AVEC)).json()).raison;
    assert.equal(raison, "quota");
  },
};

let rates = 0;
try {
  await Promise.all([pret(SANS), pret(AVEC)]);
  const file = Object.entries(tests).filter(([nom]) => !seul || nom.includes(seul));
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let x = file.shift(); x; x = file.shift()) {
      try { await x[1](); console.log(`ok     ${x[0]}`); } catch (e) { rates++; console.log(`ÉCHEC  ${x[0]}\n${e.stack}`); }
    }
  }));
  if (erreurs.length) { rates++; console.log("Erreurs dans la console :", [...new Set(erreurs)]); }
} finally {
  await Promise.all([nav.close(), nav3d.close()]);
  serveurs.forEach((s) => s.kill());
  faux.close();
}
process.exit(rates ? 1 : 0);
