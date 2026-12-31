import type { Delegation } from "./moteur";
import { NOYAU } from "./noyau.texte";

/**
 * La même délégation, à faire tourner jour et nuit dans n8n. Les règles sont le même code que dans la page.
 * Le workflow arrive éteint et sans aucun identifiant.
 */
const LIRE = String.raw`
const sortie = [];
for (const [i, item] of $input.all().entries()) {
  const j = item.json, premier = j.from?.value?.[0] ?? {};
  const de = { nom: premier.name || premier.address || '', email: premier.address || '' };
  let facture = null, souci = null;
  for (const [cle, piece] of Object.entries(item.binary ?? {})) {
    if (!/xml/i.test((piece.mimeType ?? '') + ' ' + (piece.fileName ?? ''))) continue;
    facture = lireXml((await this.helpers.getBinaryDataBuffer(i, cle)).toString('utf8'));
    if (facture) break;
  }
  facture = facture ?? lireTexte((j.subject ?? '') + '\n' + (j.text ?? ''), de);
  if (!facture) souci = 'Facture illisible : ouvrez la pièce jointe.';
  sortie.push({ json: { id: j.id, objet: j.subject ?? '', de, facture, souci }, pairedItem: { item: i } });
}
return sortie;
`;
const DECIDER = String.raw`
const connus = $input.all().map((i) => i.json).filter((l) => l['Nom']).map((l) => ({ nom: String(l['Nom']), email: String(l['E-mail'] ?? ''), iban: String(l['IBAN'] ?? '') }));
const memoire = $getWorkflowStaticData('global');
const saisies = [...(memoire.saisies ?? [])];
const sortie = [];
for (const { json: m } of $('Lire la facture').all()) {
  const f = m.facture ? { ...m.facture, email: m.de.email || m.facture.email } : null;
  const v = f ? controler(f, { fournisseurs: connus, commandes: [], saisies }, LIMITES) : { suite: 'demande', raison: m.souci, controles: [] };
  if (v.suite === 'ecarte') continue;
  const complet = !!f && !!f.numero && !!f.tiers && f.ttc !== null && !!f.echeance;
  if (complet && v.suite === 'seul') saisies.push({ numero: f.numero, tiers: f.tiers });
  sortie.push({ json: { objet: m.objet, seul: complet && v.suite === 'seul', complet, raison: v.raison, numero: f?.numero ?? '', tiers: f?.tiers ?? m.de.nom, email: f?.email ?? m.de.email,
    montant: f && f.ttc !== null ? euros(f.ttc) : '', echeance: f?.echeance ?? '', detail: v.controles.map((c) => (c.etat === 'ok' ? 'Bon : ' : 'À voir : ') + c.nom + '. ' + c.detail).join('\n') } });
}
return sortie;
`;
const NOTER = `const l = $('Une facture à la fois').first().json, memoire = $getWorkflowStaticData('global');
memoire.saisies = [...(memoire.saisies ?? []), { numero: l.numero, tiers: l.tiers }].slice(-5000);
return [{ json: { numero: l.numero } }];`;

export function routineN8n(d: Delegation) {
  const noeud = (id: number, name: string, type: string, typeVersion: number, x: number, y: number, parameters: object, plus: object = {}) =>
    ({ id: `00000000-0000-4000-8000-1${String(id).padStart(11, "0")}`, name, type: `n8n-nodes-base.${type}`, typeVersion, position: [x, y], parameters, ...plus });
  const vers = (node: string) => [{ node, type: "main", index: 0 }];
  const feuille = { documentId: { __rl: true, mode: "list", value: "" }, sheetName: { __rl: true, mode: "list", value: "" } };
  const si = (gauche: string) => ({ conditions: { options: { caseSensitive: true, leftValue: "", typeValidation: "strict", version: 2 }, combinator: "and",
    conditions: [{ id: "oui", leftValue: gauche, rightValue: "", operator: { type: "boolean", operation: "true", singleValue: true } }] }, options: {} });
  const L = "$('Une facture à la fois').item.json";
  return {
    name: "Paraphe : factures reçues", active: false, settings: { executionOrder: "v1", timezone: "Europe/Paris" }, pinData: {},
    nodes: [
      noeud(1, "À régler", "stickyNote", 1, -40, -360, { width: 700, height: 310, content: [
        "## À régler avant de l'allumer",
        "1. Reliez votre compte Gmail dans « Une facture arrive », « Vous demander » et « Prévenir le fournisseur ».",
        "2. Reliez Google Sheets : une feuille « Fournisseurs » (titres : Nom, E-mail, IBAN) et une feuille « Écritures » (titres : Numéro, Fournisseur, Montant TTC, Échéance).",
        "3. Mettez votre adresse dans « Vous demander ».",
        `4. Votre délégation : seul jusqu'à ${d.plafond} €${d.toujours.trim() ? `, sauf ${d.toujours.trim()}` : ""}. Elle se change dans « Contrôler ».`,
        "5. Ce workflow lit le texte du mail et les factures XML. Pour un PDF, il vous demande.",
        "6. Il ne paie jamais. Essayez d'abord avec une adresse de test.",
      ].join("\n") }),
      noeud(2, "Une facture arrive", "gmailTrigger", 1.3, 0, 0, { pollTimes: { item: [{ mode: "everyMinute" }] }, simple: false, filters: { q: "subject:facture", readStatus: "unread" }, options: { downloadAttachments: true } }),
      noeud(3, "Lire la facture", "code", 2, 220, 0, { jsCode: `${NOYAU}\n${LIRE}` }),
      noeud(4, "Vos fournisseurs", "googleSheets", 4.7, 440, 0, { resource: "sheet", operation: "read", ...feuille, options: {} }, { executeOnce: true, alwaysOutputData: true }),
      noeud(5, "Contrôler", "code", 2, 660, 0, { jsCode: `const LIMITES = ${JSON.stringify({ plafond: d.plafond, toujours: d.toujours })};\n${NOYAU}\n${DECIDER}` }),
      noeud(6, "Une facture à la fois", "splitInBatches", 3, 880, 0, { options: {} }),
      noeud(7, "Dans la délégation ?", "if", 2.3, 1100, 100, si("={{ $json.seul }}")),
      noeud(8, "Vous demander", "gmail", 2.2, 1320, 260, { resource: "message", operation: "sendAndWait", sendTo: "", subject: "={{ 'À signer : ' + ($json.numero || $json.objet) + ', ' + $json.tiers }}",
        message: "={{ $json.raison + '\\n\\n' + $json.montant + ' ' + $json.echeance + '\\n\\n' + $json.detail }}", responseType: "approval",
        approvalOptions: { values: { approvalType: "double", approveLabel: "Signer", disapproveLabel: "Refuser" } }, options: { appendAttribution: false } }, { webhookId: "a7c1d0e2-0000-4000-8000-000000000108" }),
      noeud(9, "Signée et complète ?", "if", 2.3, 1540, 260, si(`={{ $json.data.approved === true && ${L}.complet }}`)),
      noeud(10, "Saisir l'écriture", "googleSheets", 4.7, 1760, 0, { resource: "sheet", operation: "append", ...feuille, columns: { mappingMode: "defineBelow", matchingColumns: [], schema: [],
        value: { Numéro: `={{ ${L}.numero }}`, Fournisseur: `={{ ${L}.tiers }}`, "Montant TTC": `={{ ${L}.montant }}`, Échéance: `={{ ${L}.echeance }}` } }, options: { cellFormat: "RAW" } }),
      noeud(11, "Noter comme saisie", "code", 2, 1980, 0, { jsCode: NOTER }),
      ...(d.prevenir ? [noeud(12, "Prévenir le fournisseur", "gmail", 2.2, 2200, 0, { resource: "message", operation: "send", sendTo: `={{ ${L}.email }}`, subject: `={{ 'Votre facture ' + ${L}.numero }}`, emailType: "text",
        message: `={{ 'Bonjour,\\n\\nNous avons bien reçu votre facture ' + ${L}.numero + ' de ' + ${L}.montant + '.\\nElle est enregistrée, avec une échéance au ' + ${L}.echeance + '.\\n\\nCordialement,\\nLe service comptable' }}`, options: { appendAttribution: false } },
      { webhookId: "a7c1d0e2-0000-4000-8000-000000000112" })] : []),
    ],
    connections: {
      "Une facture arrive": { main: [vers("Lire la facture")] }, "Lire la facture": { main: [vers("Vos fournisseurs")] }, "Vos fournisseurs": { main: [vers("Contrôler")] },
      "Contrôler": { main: [vers("Une facture à la fois")] }, "Une facture à la fois": { main: [[], vers("Dans la délégation ?")] },
      "Dans la délégation ?": { main: [vers("Saisir l'écriture"), vers("Vous demander")] }, "Vous demander": { main: [vers("Signée et complète ?")] },
      "Signée et complète ?": { main: [vers("Saisir l'écriture"), vers("Une facture à la fois")] }, "Saisir l'écriture": { main: [vers("Noter comme saisie")] },
      ...(d.prevenir ? { "Noter comme saisie": { main: [vers("Prévenir le fournisseur")] }, "Prévenir le fournisseur": { main: [vers("Une facture à la fois")] } } : { "Noter comme saisie": { main: [vers("Une facture à la fois")] } }),
    },
  };
}
