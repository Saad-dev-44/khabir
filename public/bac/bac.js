"use strict";
// Six petits sites d'entraînement. « Relooké » : autres identifiants, autres libellés, autre ordre, comme après une refonte.
(() => {
  const params = new URLSearchParams(location.search);
  const lire = (cle, defaut) => { try { return JSON.parse(sessionStorage.getItem(cle)) ?? defaut; } catch { return defaut; } };
  const relooke = lire("paraphe.relooke", false) === true;
  if (lire("paraphe.demain", false) === true) for (const [k, v] of Object.entries(DONNEES.demain)) DONNEES[k].push(...v);
  const L = (normal, change) => (relooke ? change : normal);

  const LISTES = {
    fournisseurs: { site: "Portail fournisseurs", titre: L("Factures reçues", "Vos factures"), id: "tableau-factures", lignes: DONNEES.factures,
      colonnes: [["Numéro", "Numéro pièce"], ["Fournisseur", "Nom fournisseur"], ["E-mail", "Adresse e-mail"], ["Montant TTC", "Montant total TTC"], ["Échéance", "Échéance le"], ["Statut", "Statut actuel"]] },
    devis: { site: "Suivi des devis", titre: L("Devis envoyés", "Vos devis"), id: "tableau-devis", lignes: DONNEES.devis,
      colonnes: [["Devis", "N° devis"], ["Client", "Nom client"], ["E-mail", "E-mail contact"], ["Chantier", "Chantier prévu"], ["Montant HT", "Montant total HT"], ["Jours sans réponse", "Jours sans retour"], ["Statut", "Statut actuel"]] },
    candidatures: { site: "Recrutement", titre: L("Candidatures", "Vos candidatures"), id: "tableau-candidatures", lignes: DONNEES.candidatures,
      colonnes: [["Candidat", "Nom candidat"], ["Poste", "Poste visé"], ["E-mail", "Adresse e-mail"], ["Années d'expérience", "Années expérience"], ["Date proposée", "Date de RDV proposée"], ["Heure proposée", "Heure de RDV proposée"], ["Statut", "Statut actuel"]] },
  };
  // Le tableau apporté par l'utilisateur : gardé dans cet onglet, jamais envoyé.
  const perso = lire("paraphe.fichier", null);
  if (perso) LISTES.fichier = { site: "Votre tableau", titre: "Votre tableau", id: "tableau-fichier", lignes: perso.lignes, colonnes: perso.colonnes.map((c) => [c, c]) };
  const FORMULAIRES = {
    compta: { site: "Comptabilité", titre: L("Nouvelle écriture", "Saisir une pièce"), id: "tableau-ecritures", liste: "Écritures enregistrées", vide: "Aucune écriture pour l'instant.",
      bouton: ["ecriture-enregistrer", "Enregistrer l'écriture", "Enregistrer la nouvelle écriture"], autre: "Garder en brouillon", ok: "Écriture enregistrée.",
      champs: [["numero", "ecriture-numero", "Numéro de facture", "Numéro facture"], ["tiers", "ecriture-tiers", "Nom du fournisseur", "Fournisseur (nom)"], ["montant", "ecriture-montant", "Montant TTC", "Montant total TTC"], ["echeance", "ecriture-echeance", "Date d'échéance", "Échéance (date)"]] },
    messagerie: { site: "Messagerie", titre: "Nouveau message", id: "tableau-messages", liste: "Messages envoyés", vide: "Aucun message envoyé.",
      bouton: ["message-envoyer", "Envoyer le message", "Envoyer ce message"], autre: "Garder en brouillon", ok: "Message envoyé.",
      champs: [["destinataire", "message-destinataire", "Destinataire", "Destinataires"], ["objet", "message-objet", "Objet du message", "Objet message"], ["texte", "message-texte", "Texte du message", "Texte à envoyer du message"]] },
    agenda: { site: "Agenda", titre: "Nouveau rendez-vous", id: "tableau-rdv", liste: "Rendez-vous créés", vide: "Aucun rendez-vous pour l'instant.",
      bouton: ["rdv-creer", "Créer le rendez-vous", "Créer ce rendez-vous"], autre: "Garder en brouillon", ok: "Rendez-vous créé.",
      champs: [["personne", "rdv-personne", "Personne reçue", "Personne à recevoir"], ["date", "rdv-date", "Date du rendez-vous", "Date rendez-vous"], ["heure", "rdv-heure", "Heure de début", "Heure début"], ["objet", "rdv-objet", "Objet du rendez-vous", "Objet rendez-vous"]] },
  };

  const app = Object.hasOwn(LISTES, params.get("app")) || Object.hasOwn(FORMULAIRES, params.get("app")) ? params.get("app") : "fournisseurs";
  const el = (balise, attrs = {}, ...enfants) => {
    const n = document.createElement(balise);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    n.append(...enfants); // toujours du texte ou des nœuds, jamais du HTML
    return n;
  };
  const page = document.getElementById("page");
  const tout = { ...LISTES, ...FORMULAIRES };
  document.getElementById("site").textContent = tout[app].site;
  document.title = tout[app].site;
  document.body.classList.toggle("relooke", relooke);
  for (const [id, a] of Object.entries(tout)) {
    document.getElementById("nav").append(el("a", { href: `?app=${id}`, ...(id === app ? { "aria-current": "page" } : {}) }, a.site));
  }

  if (LISTES[app]) {
    const d = LISTES[app];
    const ordre = d.colonnes.map((_, i) => i);
    if (relooke) ordre.push(ordre.shift()); // la première colonne passe à la fin
    page.append(el("h1", {}, d.titre), el("div", { class: "defile" }, el("table", { id: L(d.id, "t-7f3a") },
      el("thead", {}, el("tr", {}, ...ordre.map((i) => el("th", { scope: "col" }, L(...d.colonnes[i]))))),
      el("tbody", {}, ...d.lignes.map((l) => el("tr", {}, ...ordre.map((i) => el("td", {}, l[i]))))))));
  } else {
    const d = FORMULAIRES[app];
    const cle = `paraphe.bac.${app}`;
    const champs = relooke ? [...d.champs].reverse() : d.champs;
    const form = el("form", { novalidate: "" });
    const entrees = {};
    champs.forEach(([nom, id, normal, change], i) => {
      const ident = L(id, `z-${i}-9c`);
      const n = nom === "texte" ? el("textarea", { id: ident, rows: "6" }) : el("input", { id: ident, type: "text", autocomplete: "off" });
      entrees[nom] = n;
      form.append(el("div", { class: nom === "texte" ? "champ large" : "champ" }, el("label", { for: ident }, L(normal, change)), n));
    });
    const valider = el("button", { type: "submit", class: "principal", id: L(d.bouton[0], "z-b1") }, L(d.bouton[1], d.bouton[2]));
    const brouillon = el("button", { type: "button", id: L("brouillon", "z-b2") }, d.autre);
    form.append(el("div", { class: "actions" }, ...(relooke ? [brouillon, valider] : [valider, brouillon])));
    const info = el("p", { role: "status", class: "info" });
    const corps = el("tbody");
    const affiche = () => {
      const lignes = lire(cle, []);
      corps.replaceChildren(...lignes.map((l) => el("tr", {}, ...d.champs.map(([nom]) => el("td", { "data-champ": nom }, l[nom] ?? "")))));
      vide.hidden = lignes.length > 0;
    };
    const vide = el("p", { class: "vide" }, d.vide);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const ligne = Object.fromEntries(Object.entries(entrees).map(([k, n]) => [k, n.value.trim()]));
      if (Object.values(ligne).some((v) => !v)) { info.textContent = "Remplissez tous les champs."; return; }
      sessionStorage.setItem(cle, JSON.stringify([...lire(cle, []), ligne]));
      form.reset();
      info.textContent = d.ok;
      affiche();
    });
    brouillon.addEventListener("click", () => { info.textContent = "Brouillon gardé. Rien n'est parti."; });
    page.append(el("h1", {}, d.titre), form, info, el("h2", {}, d.liste), vide,
      el("div", { class: "defile" }, el("table", { id: L(d.id, "t-2b8e") },
        el("thead", {}, el("tr", {}, ...d.champs.map((c) => el("th", { scope: "col" }, L(c[2], c[3]))))), corps)));
    affiche();
  }
  document.body.dataset.pret = app;
})();
