import { type IdDestination, destination } from "./catalogue";
import { type Recette, decrireFiltre, sourceDe } from "./recette";

/**
 * Le même plan, sous forme de workflow n8n à importer : un formulaire reçoit le tableau, une page demande
 * l'accord pour chaque ligne, puis un brouillon ou une ligne est créé. Aucun identifiant n'est dans le fichier.
 */

/** Tourne dans n8n. Mêmes règles que recette.ts et fichier.ts : tests/n8n.test.ts compare les deux. */
export const CODE_LIGNES = String.raw`
const texte = String($input.first().json.data ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
const normaliser = (t) => String(t).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9@.]+/g, ' ').trim();
const nombre = (t) => {
  let s = String(t).replace(/[\s\u00a0\u202f€]/g, '').replace(/(ans?|jours?|j)$/i, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null;
};
let premiere = '', cite = false;
for (const c of texte) { if (c === '"') cite = !cite; else if (c === '\n' && !cite) break; else if (!cite) premiere += c; }
const sep = ['\t', ';', ','].sort((a, b) => premiere.split(b).length - premiere.split(a).length)[0];
const table = [];
let ligne = [], cellule = '', dedans = false;
for (let i = 0; i < texte.length; i++) {
  const c = texte[i];
  if (dedans) { if (c !== '"') cellule += c; else if (texte[i + 1] === '"') { cellule += '"'; i++; } else dedans = false; }
  else if (c === '"' && cellule === '') dedans = true;
  else if (c === sep) { ligne.push(cellule); cellule = ''; }
  else if (c === '\n') { ligne.push(cellule); table.push(ligne); ligne = []; cellule = ''; }
  else cellule += c;
}
if (dedans) throw new Error("Un guillemet n'est pas refermé dans ce tableau.");
if (cellule || ligne.length) { ligne.push(cellule); table.push(ligne); }
const [titres, ...corps] = table.map((l) => l.map((x) => x.replace(/\s+/g, ' ').trim())).filter((l) => l.some(Boolean));
const vus = {};
const noms = (titres ?? []).map((t, i) => { const b = t || 'Colonne ' + (i + 1); vus[b] = (vus[b] ?? 0) + 1; return vus[b] > 1 ? b + ' (' + vus[b] + ')' : b; });
const rang = {};
for (const c of PLAN.colonnes) {
  rang[c.id] = noms.indexOf(c.libelle);
  if (rang[c.id] < 0) throw new Error('Colonne introuvable : ' + c.libelle);
}
const garde = (l) => PLAN.filtres.every((f) => {
  const v = l[f.colonne], a = nombre(v), b = nombre(f.valeur);
  if (f.operateur === 'au_moins') return a !== null && b !== null && a >= b;
  if (f.operateur === 'au_plus') return a !== null && b !== null && a <= b;
  if (f.operateur === 'contient') return normaliser(v).includes(normaliser(f.valeur));
  const pareil = a !== null && b !== null ? a === b : normaliser(v) === normaliser(f.valeur);
  return f.operateur === 'egal' ? pareil : !pareil;
});
const deux = (n) => String(n).padStart(2, '0');
const date = (t) => {
  const m = /^(?:(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})|(\d{4})-(\d{2})-(\d{2}))$/.exec(t);
  if (!m) return null;
  const [a, mo, j] = m[4] ? [+m[4], +m[5], +m[6]] : [+m[3], +m[2], +m[1]];
  const d = new Date(Date.UTC(a, mo - 1, j));
  return d.getUTCMonth() === mo - 1 && d.getUTCDate() === j ? a + '-' + deux(mo) + '-' + deux(j) : null;
};
const heure = (t) => {
  const m = /^(\d{1,2})\s*(?:[:hH]\s*(\d{2})?)$/.exec(t.replace(/^(\d{1,2}:\d{2}):\d{2}$/, '$1'));
  return m && +m[1] < 24 && +(m[2] ?? 0) < 60 ? deux(+m[1]) + ':' + deux(+(m[2] ?? 0)) : null;
};
const email = (t) => t.length <= 254 && /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[^\s@<>,;:"()[\]\\.]{2,}$/.test(t);
const sur = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');

const faites = new Set($getWorkflowStaticData('global').faites ?? []);
const pretes = [], ecartees = [];
corps.forEach((cellules, i) => {
  const l = Object.fromEntries(PLAN.colonnes.map((c) => [c.id, cellules[rang[c.id]] ?? '']));
  if (!garde(l)) return;
  const nom = l[PLAN.nomLigne] || 'Ligne ' + (i + 1);
  const champs = {};
  let souci = null;
  for (const c of PLAN.champs) {
    champs[c.id] = c.valeur.replace(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g, (_, id) => { if (!l[id]) souci = 'information manquante'; return l[id] ?? ''; });
    const x = champs[c.id].trim();
    if (c.format === 'email' && !email(x)) souci = souci ?? 'adresse e-mail non valable';
    if (c.format === 'date' && !date(x)) souci = souci ?? 'date non valable';
    if (c.format === 'heure' && !heure(x)) souci = souci ?? 'heure non valable';
  }
  const cle = JSON.stringify(PLAN.cle.map((c) => (champs[c] ?? '').trim().toLowerCase()));
  if (!souci && faites.has(cle)) souci = 'déjà faite';
  if (!souci) faites.add(cle);
  if (souci) { ecartees.push(nom + ' (' + souci + ')'); return; }
  const plus = {};
  if (champs.date && champs.heure) {
    const debut = new Date(date(champs.date.trim()) + 'T' + heure(champs.heure.trim()) + ':00Z');
    plus.debut = debut.toISOString().slice(0, 19);
    plus.fin = new Date(debut.getTime() + 3600000).toISOString().slice(0, 19);
  }
  const apercu = PLAN.champs.map((c) => '<b>' + sur(c.libelle) + '</b><br>' + sur(champs[c.id])).join('<br><br>');
  pretes.push({ json: { nom, champs, cle, ...plus, apercu } });
});
const resume = ecartees.length ? 'Lignes mises de côté : ' + ecartees.join(', ') + '.' : 'Aucune ligne mise de côté.';
if (!pretes.length) throw new Error("Aucune ligne à traiter. " + resume);
return pretes.map((p, i) => ({ json: { ...p.json, rang: i + 1, total: pretes.length, resume } }));
`;

const SORTIES: Record<IdDestination, { type: string; typeVersion: number; name: string; parameters: object; regler: string }> = {
  messagerie: {
    name: "Créer le brouillon", type: "n8n-nodes-base.gmail", typeVersion: 2.2,
    regler: "Dans « Créer le brouillon », choisissez votre compte Gmail. Il crée des brouillons, il n'envoie rien.",
    parameters: { resource: "draft", operation: "create", subject: "={{ $('Une ligne à la fois').item.json.champs.objet }}", emailType: "text",
      message: "={{ $('Une ligne à la fois').item.json.champs.texte }}", options: { sendTo: "={{ $('Une ligne à la fois').item.json.champs.destinataire }}" } },
  },
  agenda: {
    name: "Créer le rendez-vous", type: "n8n-nodes-base.googleCalendar", typeVersion: 1.3,
    regler: "Dans « Créer le rendez-vous », choisissez votre compte et votre agenda. Vérifiez le fuseau horaire du workflow.",
    parameters: { resource: "event", operation: "create", calendar: { __rl: true, mode: "list", value: "" },
      start: "={{ $('Une ligne à la fois').item.json.debut }}", end: "={{ $('Une ligne à la fois').item.json.fin }}",
      additionalFields: { summary: "={{ $('Une ligne à la fois').item.json.champs.objet + ' (' + $('Une ligne à la fois').item.json.champs.personne + ')' }}" } },
  },
  compta: {
    name: "Ajouter l'écriture", type: "n8n-nodes-base.googleSheets", typeVersion: 4.7,
    regler: "Dans « Ajouter l'écriture », choisissez votre compte Google, le classeur et la feuille.",
    parameters: { resource: "sheet", operation: "append", documentId: { __rl: true, mode: "list", value: "" }, sheetName: { __rl: true, mode: "list", value: "" },
      columns: { mappingMode: "defineBelow", matchingColumns: [], schema: [], value: Object.fromEntries(destination("compta").champs.map((c) => [c.libelle, `={{ $('Une ligne à la fois').item.json.champs.${c.id} }}`])) },
      options: { cellFormat: "RAW" } },
  },
};

export function versN8n(r: Recette) {
  const src = sourceDe(r);
  const dst = destination(r.destination);
  const sortie = SORTIES[r.destination];
  const utiles = src.colonnes.filter((c) => c.id === src.nomLigne || r.filtres.some((f) => f.colonne === c.id)
    || r.champs.some((x) => new RegExp(`\\{\\{\\s*${c.id}\\s*\\}\\}`).test(x.valeur)));
  const plan = {
    cle: dst.cle,
    nomLigne: src.nomLigne, filtres: r.filtres, colonnes: utiles.map(({ id, libelle }) => ({ id, libelle })),
    champs: dst.champs.map((c) => ({ id: c.id, libelle: c.libelle, format: c.format, valeur: r.champs.find((x) => x.champ === c.id)?.valeur ?? "" })),
  };
  const noeud = (id: number, name: string, type: string, typeVersion: number, x: number, y: number, parameters: object, plus: object = {}) =>
    ({ id: `00000000-0000-4000-8000-${String(id).padStart(12, "0")}`, name, type, typeVersion, position: [x, y], parameters, ...plus });
  const vers = (node: string) => [{ node, type: "main", index: 0 }];
  return {
    name: `Paraphe : ${r.titre}`, active: false, settings: { executionOrder: "v1", timezone: "Europe/Paris" }, pinData: {},
    nodes: [
      noeud(1, "À régler", "n8n-nodes-base.stickyNote", 1, -40, -300, { width: 620, height: 250, content: [
        "## À régler avant de s'en servir", `1. ${sortie.regler}`,
        `2. Le tableau est un fichier CSV avec ces titres : ${utiles.map((c) => c.libelle).join(", ")}.`,
        `3. Conditions : ${r.filtres.length ? r.filtres.map((f) => decrireFiltre(f, src.colonnes)).join(", ") : "aucune, toutes les lignes"}.`,
        "4. Chaque ligne demande votre accord. Une ligne déjà faite n'est pas proposée une seconde fois (workflow activé seulement, pas en essai manuel).",
        "5. Protégez le formulaire par un mot de passe avant de l'activer.",
      ].join("\n") }),
      noeud(2, "Recevoir le tableau", "n8n-nodes-base.formTrigger", 2.3, 0, 0, {
        formTitle: r.titre, formDescription: "Ajoutez votre tableau au format CSV. Rien ne part sans votre accord.",
        formFields: { values: [{ fieldLabel: "Tableau", fieldType: "file", multipleFiles: false, acceptFileTypes: ".csv", requiredField: true }] },
        options: { appendAttribution: false } }, { webhookId: "a7c1d0e2-0000-4000-8000-000000000002" }),
      noeud(3, "Lire le fichier", "n8n-nodes-base.extractFromFile", 1.1, 220, 0, { operation: "text", binaryPropertyName: "Tableau", destinationKey: "data", options: {} }),
      noeud(4, "Trier et remplir", "n8n-nodes-base.code", 2, 440, 0, { jsCode: `const PLAN = ${JSON.stringify(plan, null, 2)};\n${CODE_LIGNES}` }),
      noeud(5, "Une ligne à la fois", "n8n-nodes-base.splitInBatches", 3, 660, 0, { options: {} }),
      noeud(6, "Demander l'accord", "n8n-nodes-base.form", 2.3, 900, 100, {
        operation: "page", defineForm: "fields",
        formFields: { values: [{ fieldLabel: "Decision", fieldType: "dropdown", requiredField: true, fieldOptions: { values: [{ option: "Signer" }, { option: "Passer" }] } }] },
        options: { formTitle: "={{ $json.nom + ', ligne ' + $json.rang + ' sur ' + $json.total }}", formDescription: "={{ $json.apercu }}", buttonLabel: "Valider" } },
      { webhookId: "a7c1d0e2-0000-4000-8000-000000000006" }),
      noeud(7, "Signé ?", "n8n-nodes-base.if", 2.3, 1120, 100, {
        conditions: { options: { caseSensitive: true, leftValue: "", typeValidation: "strict", version: 2 }, combinator: "and",
          conditions: [{ id: "accord", leftValue: "={{ $json.Decision }}", rightValue: "Signer", operator: { type: "string", operation: "equals" } }] }, options: {} }),
      noeud(8, sortie.name, sortie.type, sortie.typeVersion, 1340, 0, sortie.parameters),
      // Après la création seulement : si elle échoue, la ligne sera reproposée au prochain passage.
      noeud(10, "Noter comme fait", "n8n-nodes-base.code", 2, 1560, 0, { jsCode: [
        "const memoire = $getWorkflowStaticData('global');", "const cle = $('Une ligne à la fois').first().json.cle;",
        "memoire.faites = [...(memoire.faites ?? []).filter((c) => c !== cle), cle].slice(-5000);", "return [{ json: { cle } }];"].join("\n") }),
      noeud(9, "Terminé", "n8n-nodes-base.form", 2.3, 900, -120, {
        operation: "completion", respondWith: "text", completionTitle: "C'est fini",
        completionMessage: "={{ $('Trier et remplir').first().json.resume }}", options: {} }, { webhookId: "a7c1d0e2-0000-4000-8000-000000000009" }),
    ],
    connections: {
      "Recevoir le tableau": { main: [vers("Lire le fichier")] }, "Lire le fichier": { main: [vers("Trier et remplir")] },
      "Trier et remplir": { main: [vers("Une ligne à la fois")] },
      "Une ligne à la fois": { main: [vers("Terminé"), vers("Demander l'accord")] },
      "Demander l'accord": { main: [vers("Signé ?")] },
      "Signé ?": { main: [vers(sortie.name), vers("Une ligne à la fois")] },
      [sortie.name]: { main: [vers("Noter comme fait")] }, "Noter comme fait": { main: [vers("Une ligne à la fois")] },
    },
  };
}
