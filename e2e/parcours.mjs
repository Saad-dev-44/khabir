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
  p.on("console", (m) => m.type() === "error" && !m.location().url.endsWith("/rien") && erreurs.push(m.text())); // « /rien » : la page introuvable, visitée exprès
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
const VILLE = "comptabilité, puis relance sans doublon";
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
  async "la démonstration se joue seule, et rend la main"() {
    const p = await ouvrir({}, "/montrer?demo");
    await p.getByText("Démonstration en cours").waitFor();
    await p.getByText("6 faites, 1 incomplète.").waitFor({ timeout: 40_000 });
    await p.getByText("3 faites, 1 incomplète.").waitFor({ timeout: 40_000 });
    await p.getByText("Démonstration en cours").waitFor({ state: "detached" });
    assert.ok(p.url().endsWith("/montrer"), "recharger la page ne relance pas la démonstration");
    await p.goto(`${SANS}/montrer?demo`);
    await p.getByRole("button", { name: "Reprendre la main" }).click();
    await p.waitForTimeout(3500);
    assert.equal(await p.getByRole("button", { name: "Arrêter" }).count(), 0, "plus rien n'avance sans le visiteur");
  },
  async "falsifier l'exemple d'un procès-verbal"() {
    const p = await ouvrir({}, "/verifier");
    await p.getByRole("button", { name: "Essayer avec un exemple" }).click();
    await p.getByRole("heading", { name: "Intact" }).waitFor();
    await p.getByRole("button", { name: "Falsifier un montant" }).click();
    await p.getByRole("heading", { name: "Modifié", exact: true }).waitFor();
    assert.ok((await p.locator(".pv").textContent()).includes("7 890,00 €"), "le montant falsifié est celui que l'on juge");
    await p.getByRole("button", { name: "Remettre le vrai montant" }).click();
    await p.getByRole("heading", { name: "Intact" }).waitFor();
  },
  async "calculer avec une virgule, demander d'un clic, se tromper d'adresse"() {
    const p = await ouvrir({}, "/gains");
    await p.getByLabel(/pour relire et signer/).fill("1,5");
    await p.getByText(/^15 h$/).waitFor();
    await p.goto(`${SANS}/atelier`);
    await p.getByRole("button", { name: /^Relance les devis/ }).click();
    await p.getByRole("button", { name: "Lancer le plan" }).waitFor();
    assert.equal((await p.goto(`${SANS}/rien`)).status(), 404);
    await p.getByRole("link", { name: "Revenir à l'accueil" }).click();
    await p.getByRole("heading", { level: 1, name: /Il fait le travail/ }).waitFor();
  },
  async "le dossier de projet"() {
    const p = await ouvrir();
    await p.getByRole("link", { name: "Projet", exact: true }).click();
    await p.getByRole("heading", { level: 1, name: /De la démonstration/ }).waitFor();
    await photo(p, "13-projet", { fullPage: true });
    // Du plus petit téléphone au très grand écran, debout et couché : rien ne sort de la page.
    await Promise.all(["/montrer", "/routines", "/dossier", "/verifier", "/gains", "/atelier", "/", "/rien"].map(async (u) => {
      const q = await p.context().newPage();
      await q.goto(SANS + u);
      for (const [width, height] of [[320, 568], [360, 740], [390, 844], [667, 375], [768, 1024], [844, 390], [1024, 768], [1180, 820], [1366, 768], [2560, 1440]]) {
        await q.setViewportSize({ width, height });
        const large = await q.evaluate(() => document.documentElement.scrollWidth);
        assert.ok(large <= width, `${u} déborde à ${width} px : ${large}`);
      }
      await q.close();
    }));
  },
  async "le menu d'un téléphone"() {
    const p = await ouvrir({ viewport: { width: 360, height: 740 } }, "/");
    const menu = p.getByRole("button", { name: "Menu" });
    assert.equal(await p.getByRole("link", { name: /^Gains/ }).count(), 0, "replié, le menu ne se lit pas");
    await menu.click();
    await p.keyboard.press("Escape");
    await menu.waitFor();
    await menu.click();
    await p.getByRole("link", { name: /^Gains/ }).click();
    await p.waitForURL("**/gains");
    await menu.waitFor();
    await p.getByRole("heading", { name: "Complétez avec vos chiffres." }).waitFor();
  },
  async [VILLE]() {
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
    await p.getByRole("link", { name: "Lui montrer une tâche" }).last().click();
    await p.waitForURL("**/montrer");
    await p.getByRole("link", { name: "Atelier", exact: true }).click();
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
  async "montrer une fois, puis il refait seul, même demain et même si le site change"() {
    const p = await ouvrir({}, "/montrer");
    const lignes = () => p.locator(".avance em").allTextContents();
    await p.getByRole("button", { name: /^Saisir des factures/ }).click();
    await p.getByRole("heading", { name: /À vous/ }).waitFor();
    assert.ok(await p.getByRole("button", { name: "J'ai fini" }).isDisabled(), "pas de fin sans geste");
    await p.locator(".valeurs button", { hasText: "F-2041" }).click();
    await p.getByText(/Cliquez d'abord dans un champ/).waitFor();
    const coller = async (champ, valeur) => { await site(p).getByLabel(champ).click(); await p.locator(".valeurs button", { hasText: valeur }).click(); };
    await coller("Numéro de facture", "F-2041");
    await site(p).getByLabel("Nom du fournisseur").fill("papeterie noroît");
    await coller("Montant TTC", "248,40");
    await coller("Date d'échéance", "12/01/2027");
    await site(p).getByRole("button", { name: "Enregistrer l'écriture" }).click();
    await p.getByRole("button", { name: "J'ai fini" }).click();
    await p.getByRole("heading", { name: /compris/ }).waitFor();
    assert.deepEqual(await p.locator(".compris select").evaluateAll((l) => l.map((x) => x.value)), ["Numéro", "Fournisseur", "Montant TTC", "Échéance"]);
    await photo(p, "14-compris");
    await p.getByText("7 lignes à faire").click();
    await p.locator(".lignes-choix label", { hasText: "F-2045" }).click();
    await p.getByText("Je signe une fois").click();
    await p.getByRole("button", { name: "Signer et lancer les 6 lignes" }).click();
    await p.getByRole("heading", { name: /fini ce que/ }).waitFor();
    assert.deepEqual(await lignes(), ["Faite", "Faite", "Faite", "Incomplète", "Faite", "Faite"]);
    assert.equal(await p.locator(".bon").count(), 0, "aucune signature en plus");
    await photo(p, "15-refait");
    await p.getByRole("button", { name: "Voir le procès-verbal" }).click();
    await p.locator(".tampon").waitFor();
    await p.getByRole("button", { name: "Revenir au site" }).click();
    // Le lendemain, avec un site refait : autres noms, autres identifiants, autre ordre.
    await p.getByRole("button", { name: "Retour aux tâches" }).click();
    await p.evaluate(() => sessionStorage.setItem("paraphe.demain", "true"));
    await p.getByLabel(/Changer l'apparence/).check();
    await p.getByRole("button", { name: "Faire les nouvelles lignes" }).click();
    await p.getByText(/s'appelle maintenant/).waitFor();
    await photo(p, "16-change");
    await signer(p).click();
    await p.getByRole("heading", { name: /fini ce que/ }).waitFor();
    assert.deepEqual(await lignes(), ["Faite", "Incomplète", "Faite", "Faite", "Faite"], "la ligne laissée hier et les trois nouvelles, avec une seule signature");
    const compta = await p.evaluate(() => JSON.parse(sessionStorage.getItem("paraphe.bac.compta")).map((l) => l.numero));
    assert.equal(compta.length, new Set(compta).size, "aucun doublon");
    assert.equal(compta.length, 10);
  },
  async "montrer à ma place : un mail avec un texte composé"() {
    const p = await ouvrir({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, "/montrer");
    await p.getByRole("button", { name: /^Relancer des devis/ }).click();
    await p.getByRole("button", { name: "Montrer à ma place" }).click();
    await p.locator(".vu li[data-type=cliquer]").waitFor();
    await photo(p, "17-montrer-mobile");
    await p.getByRole("button", { name: "J'ai fini" }).click();
    await p.locator(".modele").nth(1).waitFor();
    assert.deepEqual(await p.locator(".modele").last().locator("em").allTextContents(), ["Devis", "Client"]);
    await p.getByRole("button", { name: /Refaire sur les 6 autres/ }).click();
    await signer(p).waitFor();
    await photo(p, "18-montrer-signature");
    await p.getByRole("button", { name: /Signer aussi/ }).click();
    await p.getByRole("button", { name: "Passer à demain matin" }).click();
    await p.waitForFunction(() => /2 faites/.test(document.querySelector(".carnet-aide")?.textContent ?? ""));
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390);
  },
  async "routines : une journée sous délégation"() {
    const p = await ouvrir({}, "/routines");
    await p.getByLabel("Première relance, en jours").fill("20");
    await p.getByText(/doivent s'espacer/).waitFor();
    await p.getByLabel("Première relance, en jours").fill("7");
    await p.getByRole("button", { name: "Signer et lancer la journée" }).click();
    await p.locator(".attente .bon").first().waitFor(); // l'horloge avance seule jusqu'à la première exception
    await p.getByRole("button", { name: "Aller au soir" }).click();
    await p.getByText("La journée est finie").waitFor();
    assert.match(await p.locator(".cadran p").textContent(), /10 réglés sans vous, 6 qui attendent/);
    const bon = (nom) => p.locator(".attente .bon", { hasText: nom });
    assert.match(await bon("Outillage Misaine").textContent(), /n'est pas celle de Outillage Misaine/);
    await bon("Outillage Misaine").getByRole("button", { name: "Refuser" }).click();
    await bon("Énergie Suroît").getByRole("textbox").fill("bientôt");
    await bon("Énergie Suroît").getByRole("button", { name: "Signer" }).click();
    await p.getByText(/Écrivez l'échéance/).waitFor();
    await bon("Énergie Suroît").getByRole("textbox").fill("12/02/2027");
    await bon("Énergie Suroît").getByRole("button", { name: "Signer" }).click();
    await bon("384,00").getByRole("button", { name: "Signer" }).click();
    await bon("144,00").waitFor({ state: "detached" }); // même fournisseur, accepté : la suivante part seule
    await photo(p, "19-routines");
    await p.locator("#facture").fill("Facture n° ZED-9\nTotal HT : 100,00 €\nTVA : 20,00 €\nTotal TTC : 120,00 €\nÉchéance : 01/03/2027");
    await p.getByRole("button", { name: "Lui donner" }).click();
    await p.locator(".arrivees li", { hasText: "120,00" }).first().waitFor();
    const [f] = await Promise.all([p.waitForEvent("download"), p.locator("li", { hasText: "Comptabilité," }).getByRole("button", { name: "Télécharger" }).click()]);
    assert.match(readFileSync(await f.path(), "utf8"), /SUR-661/);
    await p.getByRole("button", { name: "Dresser le procès-verbal" }).click();
    await p.locator(".tampon").waitFor();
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
  const passer = async ([nom, jouer]) => { try { await jouer(); console.log(`ok     ${nom}`); } catch (e) { rates++; console.log(`ÉCHEC  ${nom}\n${e.stack}`); } };
  // La ville en 3D passe seule : sans carte graphique, elle et les autres parcours se voleraient le processeur.
  const ville = file.findIndex(([nom]) => nom === VILLE);
  if (ville >= 0) await passer(file.splice(ville, 1)[0]);
  await Promise.all(Array.from({ length: 4 }, async () => { for (let x = file.shift(); x; x = file.shift()) await passer(x); }));
  if (erreurs.length) { rates++; console.log("Erreurs dans la console :", [...new Set(erreurs)]); }
} finally {
  await Promise.all([nav.close(), nav3d.close()]);
  serveurs.forEach((s) => s.kill());
  faux.close();
}
process.exit(rates ? 1 : 0);
