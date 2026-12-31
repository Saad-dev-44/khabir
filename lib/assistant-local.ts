import type { Contexte, Reponse } from "./assistant";
import { type IdDestination, type IdSource, type Source, SOURCES, destination } from "./catalogue";
import { type Filtre, type Recette, decrireFiltre, etapes, sourceDe, verifierRecette } from "./recette";
import { lireNombre, normaliser } from "./texte";

/**
 * Assistant sans IA : des règles écrites à la main. Il comprend moins de tournures que Claude, mais il répond
 * toujours, gratuitement, et de la même façon. Il dit ce qu'il a compris et n'invente pas le reste.
 */

const MOTS_SOURCE: [IdSource, RegExp][] = [
  ["factures", /\b(factures?|fournisseurs?)\b/],
  ["devis", /\b(devis|chantiers?|clients?)\b/],
  ["candidatures", /\b(candidat(e|s|es|ures?)?|cv|recrutements?)\b/],
];
const MOTS_DESTINATION: [IdDestination, RegExp][] = [
  ["agenda", /\b(agenda|rendez vous|rdv|entretiens?)\b/],
  ["messagerie", /\b(e ?mails?|mails?|messages?|courriels?|relances?|relancer?|ecris|ecrire|previens|prevenir)\b/],
  ["compta", /\b(compta|comptabilite|ecritures?|saisis|saisir|enregistre|enregistrer|reporte|recopie)\b/],
];
const PAR_DEFAUT: Record<IdSource, IdDestination> = { factures: "compta", devis: "messagerie", candidatures: "agenda" };

type Modele = { titre: string; champs: Recette["champs"]; filtres: Filtre[] };
const f = (colonne: string, operateur: Filtre["operateur"], valeur: string): Filtre => ({ colonne, operateur, valeur });
const c = (champ: string, valeur: string) => ({ champ, valeur });

const MODELES: Record<IdSource, Partial<Record<IdDestination, Modele>>> = {
  factures: {
    compta: {
      titre: "Saisir les factures en comptabilité", filtres: [f("statut", "egal", "À saisir")],
      champs: [c("numero", "{{numero}}"), c("tiers", "{{fournisseur}}"), c("montant", "{{montant}}"), c("echeance", "{{echeance}}")],
    },
    messagerie: {
      titre: "Écrire aux fournisseurs", filtres: [],
      champs: [c("destinataire", "{{email}}"), c("objet", "Votre facture {{numero}}"),
        c("texte", "Bonjour,\n\nNous avons bien reçu votre facture {{numero}} d'un montant de {{montant}}.\nElle est en cours de traitement.\n\nCordialement,\nLe service comptable")],
    },
  },
  devis: {
    messagerie: {
      titre: "Relancer les devis sans réponse", filtres: [f("statut", "egal", "Envoyé")],
      champs: [c("destinataire", "{{email}}"), c("objet", "Votre devis {{numero}} : {{chantier}}"),
        c("texte", "Bonjour,\n\nNous vous avons envoyé le devis {{numero}} ({{chantier}}, {{montant}} HT) il y a {{jours}} jours.\nAvez-vous pu le regarder ? Nous restons disponibles pour en parler ou l'ajuster.\n\nCordialement,\nL'équipe travaux")],
    },
  },
  candidatures: {
    agenda: {
      titre: "Planifier les entretiens", filtres: [f("statut", "egal", "Présélection")],
      champs: [c("personne", "{{candidat}}"), c("date", "{{date}}"), c("heure", "{{heure}}"), c("objet", "Entretien : {{poste}}")],
    },
    messagerie: {
      titre: "Écrire aux candidats", filtres: [f("statut", "egal", "Présélection")],
      champs: [c("destinataire", "{{email}}"), c("objet", "Votre candidature : {{poste}}"),
        c("texte", "Bonjour {{candidat}},\n\nVotre candidature au poste « {{poste}} » a retenu notre attention.\nNous vous proposons un entretien le {{date}} à {{heure}}.\nCe créneau vous convient-il ?\n\nCordialement,\nLe service recrutement")],
    },
  },
};

const mots = (t: string) => new Set(t.split(/\s+/));
/** Mots qui ne changent rien au plan. Tout autre mot non compris fait refuser : « tous les lundis », « par SMS »… */
const NEUTRES = mots(`a au aux avec c ce ces cette ceux celles d dans de des du elle en est et il ils elles j je l la le les leur leurs lui me mes moi
  nos notre nous on ont ou pour qu que qui dont s se ses son sont te toi toutes tous tout toute tu un une vos votre vous chaque
  bonjour merci svp stp plait peux peut pouvez pourrais veux voudrais aimerais faut dois
  seulement uniquement juste garde garder prends prendre dessus encore reste restes restent restant restants restantes recues recus recents
  fais faire faites mets mettre passe passer rentre rentrer cree creer ajoute ajouter prepare preparer
  planifie planifier organise organiser fixe fixer cale caler programme programmer prevois prevoir propose proposer
  comptabilise comptabiliser ligne lignes jour jours euro euros rendez entretien entretiens e`);
/** Mots importants, reconnus même avec une lettre de travers. */
const CLES = ["facture", "factures", "fournisseur", "fournisseurs", "devis", "client", "clients", "candidat", "candidats", "candidature", "candidatures",
  "relance", "relancer", "comptabilite", "agenda", "message", "saisis", "saisir", "enregistre", "enregistrer", "entretien", "entretiens"];
const NOMBRES = ["zero", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize"];

/** Vrai si une seule lettre manque, est en trop ou est différente. */
function uneLettre(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}
const connu = (m: string) => NEUTRES.has(m) || [...MOTS_SOURCE, ...MOTS_DESTINATION].some(([, re]) => re.test(m));

/** Phrase simplifiée : sans accents, nombres en chiffres, durées en jours, fautes d'une lettre corrigées. */
export function preparer(texte: string): string {
  let n = normaliser(texte.replace(/(\d)[\s\u00a0\u202f.](?=\d{3}(?!\d))/g, "$1").replace(/(\d),(\d)/g, "$1.$2").replace(/€/g, " euros ").replace(/\+\s*de\b/gi, " plus de ").replace(/([a-zà-ÿ])\.(?=\s|$)/gi, "$1 ").replace(/(\d)\.(?=\s|$)/g, "$1 "));
  n = n.replace(new RegExp(`\\b(une|${NOMBRES.join("|")}) (?=(?:semaines?|mois|jours?|ans?|annees?)\\b)`, "g"), (_, m: string) => `${m === "une" ? 1 : NOMBRES.indexOf(m)} `);
  n = n.replace(/\b(\d+) (semaines?|mois)\b/g, (_, x: string, u: string) => `${Number(x) * (u === "mois" ? 30 : 7)} jours`);
  n = n.replace(/\b(?:compris(?:es?)? )?entre (\d[\d.]*) ?(k|euros?|jours?|ans?)? et (\d[\d.]*) ?(k)? ?(euros?|jours?|ans?)?\b/g,
    (_, a: string, ua = "", b: string, k = "", u = "") => { const m = ua === "k" ? "k" : ""; const un = u || (ua === "k" ? "" : ua); return `au moins ${a}${m || (ua ? "" : k)} ${un} au plus ${b}${k} ${un}`; });
  return n.split(" ").map((m) => {
    if (m.length < 4 || connu(m) || /\d/.test(m)) return m;
    const proches = CLES.filter((c) => uneLettre(m, c));
    return proches[0] ?? m;
  }).join(" ").replace(/\s+/g, " ").trim();
}

/** Conditions lues dans la phrase. « reste » : les mots non compris ; s'il y en a, il ne faut rien préparer. */
export function analyser(texte: string, src: Source): { filtres: Filtre[]; reste: string[] } {
  const filtres: Filtre[] = [];
  const reste: string[] = [];
  const parValeurs = src.colonnes.filter((x) => x.valeurs);

  // « sauf Garage Mistral » : exclut un nom ; on garde l'écriture de l'utilisateur.
  let phrase = texte;
  for (const m of texte.matchAll(/(?:^|[\s,])(?:sauf|excepté|hormis|à part|mais pas)\s+([^,.;!?]+)/gi)) {
    const nom = m[1]!.trim().replace(/^(?:(?:ceux|celles|celui|celle)\s+)?(?:(?:pour|chez)\s+)?(?:de\s+la\s+|de\s+l['’]\s*|du\s+|des\s+|de\s+|les?\s+|la\s+|l['’]\s*)?/i, "");
    if (parValeurs.some((x) => x.valeurs!.some((v) => normaliser(nom).includes(normaliser(v).replace(/(ee|e)$/, ""))))) continue;
    phrase = phrase.replace(m[0], " ");
    if (!nom || /\d/.test(nom) || /\s(?:et|ou)\s/i.test(nom)) reste.push(m[0].trim());
    else filtres.push(f(src.id === "factures" ? "fournisseur" : src.nomLigne, "different", nom));
  }

  let n = preparer(phrase);
  const nombre = "(\\d+(?:\\.\\d+)?)\\s*(k)?\\s*(euros?|eur|jours?|j|ans?|annees?)?\\b(?! (?:devis|factures?|clients?|candidat\\w*|lignes?|premier\\w*))";
  const cherche = (termes: string, operateur: "au_moins" | "au_plus") => {
    n = n.replace(new RegExp(`\\b(?:${termes})\\s+(?:de\\s+|a\\s+)?${nombre}`, "g"), (tout, x: string, k: string | undefined, unite = "") => {
      const id = /^j/.test(unite) ? "jours" : /^an/.test(unite) ? "experience" : "montant";
      const libelles = { montant: /montant|total|prix|solde|ttc|ht\b/, jours: /jour|retard|delai/, experience: /experience|annee/ }[id]!;
      const col = src.colonnes.find((y) => y.id === id) ?? src.colonnes.find((y) => y.type === "nombre" && libelles.test(normaliser(y.libelle))) ?? (unite ? undefined : src.colonnes.find((y) => y.type === "nombre"));
      if (!col) return tout;
      filtres.push(f(col.id, operateur, String(Number(x) * (k ? 1000 : 1)).replace(".", ",")));
      return " ";
    });
  };
  cherche("(?:depuis )?(?:(?<!au )plus|au moins)|(?:au )?dessus|depuis|superieure?s?|a partir|minimum", "au_moins");
  cherche("(?:depuis )?(?:(?<!au )moins|au plus)|(?:au |en )?dessous|inferieure?s?|jusqu a|maximum", "au_plus");

  for (const { id, v } of parValeurs.flatMap((x) => x.valeurs!.map((w) => ({ id: x.id, v: w })))) {
    const racine = normaliser(v).replace(/\./g, "\\.").replace(/(ee|e)$/, "");
    const fin = v === "Présélection" ? "(?:ne\\w*)?" : "(?:e|es|s|ee|ees)?";
    n = n.replace(new RegExp(`\\b(pas |non |sauf |hors |mais pas )?((?:ceux |celles |deja |les |la |le |en |des )*)${racine}${fin}\\b`), (tout, contre: string | undefined, _a: string, i: number) => {
      if (i === 0 && !contre && !/^(?:a|en) /.test(normaliser(v))) return tout; // « Refuse les devis » est un ordre, pas un état
      if (v !== "Envoyé" || contre) filtres.push(f(id, contre ? "different" : "egal", v));
      return " ";
    });
  }
  n = n.replace(/\bpar (?:e )?(?:mails?|messages?|courriels?)\b/g, " mail ").replace(/\b(?:n ont pas (?:encore |deja )?repondu|sans (?:aucune )?(?:reponse|nouvelles?|retour))\b/g, " ");
  if (MOTS_DESTINATION[1]![1].test(n)) n = n.replace(/\b(?:envoie|envoyer|envoies)\b/g, " ");
  const libelles = new Set(src.colonnes.filter((x) => x.type === "nombre").flatMap((x) => normaliser(x.libelle).split(" ")));
  reste.push(...n.split(" ").filter((m) => m && !connu(m) && !libelles.has(m)));
  return { filtres, reste };
}
export const lireConditions = (texte: string, src: Source): Filtre[] => analyser(texte, src).filtres;

/** Une nouvelle condition remplace celle qui porte sur la même colonne, sauf les exclusions, qui s'ajoutent. */
export function fusionner(base: readonly Filtre[], ajouts: readonly Filtre[]): Filtre[] {
  const garde = base.filter((b) => !ajouts.some((a) => a.colonne === b.colonne && (a.operateur === b.operateur
    || (a.colonne === "statut"))) || (b.operateur === "different" && b.colonne !== "statut"));
  const tous = [...garde, ...ajouts];
  return tous.filter((x, i) => tous.findIndex((y) => JSON.stringify(y) === JSON.stringify(x)) === i);
}

const AIDE = "Je lis les factures, les devis ou les candidatures, puis je remplis la comptabilité, la messagerie ou l'agenda. "
  + "Par exemple : « Relance par mail les devis sans réponse depuis plus de 10 jours ».";

function presenter(r: Recette): string {
  const s = sourceDe(r);
  const cond = r.filtres.map((x) => decrireFiltre(x, s.colonnes));
  return `Voici ce que j'ai compris : je prends ${s.nom}${cond.length ? `, et je garde une ligne si ${cond.join(" et si ")}` : ", toutes sans exception"}. `
    + `Pour chacune, je remplis ${destination(r.destination).nom} et j'attends votre accord. Si c'est bon, lancez le plan.`;
}

export function repondreLocalement(message: string, ctx: Contexte): Reponse {
  const n = preparer(message).replace(/^est ce que (?=tu (?:peux|pourrais)|vous (?:pouvez|pourriez))/, "");
  const dire = (reponse: string): Reponse => ({ reponse, recette: null });
  if (!n) return dire(AIDE);

  if (/\b(supprime|supprimer|efface|effacer|paie|payer|paye|virements?|vire)\b/.test(n)) {
    return dire(`Je ne sais ni supprimer ni payer, et c'est voulu : ce sont des gestes que vous gardez. ${AIDE}`);
  }

  const idSource = MOTS_SOURCE.find(([, re]) => re.test(n))?.[0];
  const destinations = MOTS_DESTINATION.filter(([, re]) => re.test(n)).map(([id]) => id);
  const idDestination = destinations[0];
  const question = /^(pourquoi|comment|combien|qu |que |quoi|c est quoi|explique|est ce|a quoi|quel|quelle|aide|qui |(?:peux tu |tu peux )?m expliquer)/.test(n);

  if (question) {
    const num = n.match(/\betape (\d)\b/)?.[1];
    if (ctx.recette && num) {
      const e = etapes(ctx.recette)[Number(num) - 1];
      return dire(e ? `Étape ${num}, ${e.titre} : ${e.explication}` : "Le plan compte 8 étapes. Donnez-moi un numéro entre 1 et 8.");
    }
    const ligne = ctx.bilan?.resultats.find((r) => n.includes(normaliser(r.nom)));
    if (ligne) return dire(`${ligne.nom} : ${ligne.detail}`);
    if (ctx.bilan && /\b(incomplete?s?|ignore|pas ete|manque|echec|bloque|probleme|resultat|bilan|combien|passe)\b/.test(n)) {
      const autres = ctx.bilan.resultats.filter((r) => r.etat !== "faite").map((r) => `${r.nom} : ${r.detail}`);
      return dire(`${ctx.bilan.message}${autres.length ? ` ${autres.join(" ")}` : ""}`);
    }
    if (/\b(securite|sur|danger|erreur|trompe|signe|signature|accord)\b/.test(n)) {
      return dire("Avant chaque enregistrement ou envoi, je m'arrête et je vous montre ce qui est écrit dans la page. Rien ne part sans votre signature. Si une information manque, je mets la ligne de côté.");
    }
    if (/\b(gain|gagne|economi|temps|rapporte|argent|roi)\w*\b/.test(n)) {
      return dire("Le calcul est plus bas, dans « Ce que ça rapporte ». Mettez-y vos propres chiffres : les valeurs de départ sont des exemples.");
    }
    if (ctx.recette && !idSource) {
      return dire(`Le plan « ${ctx.recette.titre} » se fait en 8 étapes : ${etapes(ctx.recette).map((e, i) => `${i + 1}. ${e.titre}`).join(" ; ")}. Demandez-moi « explique l'étape 6 » pour le détail.`);
    }
    return dire(AIDE);
  }

  const incompris = (reste: string[]) => dire(`Je n'ai pas compris « ${[...new Set(reste)].join(" ")} ». Je préfère ne rien préparer plutôt que de deviner. Reformulez, ou dites-le autrement. ${AIDE}`);
  if (destinations.includes("messagerie") && destinations.length > 1) {
    return dire("Je fais une seule action par plan. Dites-moi laquelle vous voulez d'abord : écrire, ou remplir l'autre outil.");
  }
  if (/\bfactures?\b/.test(n) && /\b(devis|candidat\w*)\b/.test(n)) return dire(`Je lis un seul tableau à la fois. ${AIDE}`);

  // Modification du plan affiché : une condition, sans parler d'une autre source.
  if (ctx.recette && (ctx.recette.source === "fichier" || ((!idSource || idSource === ctx.recette.source) && (!idDestination || idDestination === ctx.recette.destination)))) {
    const { filtres: ajouts, reste } = analyser(message, sourceDe(ctx.recette));
    if (ajouts.length && reste.length) return incompris(reste);
    if (ajouts.length) {
      const recette = { ...ctx.recette, filtres: fusionner(ctx.recette.filtres, ajouts) };
      if (!verifierRecette(recette).length) return { reponse: `Plan modifié. ${presenter(recette)}`, recette };
    }
    if (ctx.recette.source === "fichier") {
      return dire("Sur votre tableau, je sais ajouter une condition : « seulement plus de 100 € », « sauf » suivi d'un nom, ou une valeur d'une colonne. Pour changer le message, rouvrez « Votre tableau ».");
    }
    if (!idSource) return dire(`Je n'ai pas compris ce changement. Essayez « seulement plus de 1 000 € » ou « sauf » suivi d'un nom. ${AIDE}`);
  }

  if (/\b(tous les (jours|matins|soirs|mois|lundis|mardis|mercredis|jeudis|vendredis)|toutes les (semaines|heures)|chaque (jour|matin|soir|semaine|mois|lundi|mardi|mercredi|jeudi|vendredi)|automatiquement|tout seul)\b/.test(n)) {
    return dire("Ici, un plan se lance à la main. Pour une tâche qui revient, montrez-la-moi une fois dans « Montrer », ou signez vos limites dans « Routines » : je m'en occupe ensuite chaque jour.");
  }
  if (!idSource) return dire(`Je n'ai pas reconnu quoi lire. ${AIDE}`);
  const cible = idDestination ?? PAR_DEFAUT[idSource];
  const modele = MODELES[idSource][cible];
  if (!modele) return dire(`Je ne sais pas encore relier ${SOURCES[idSource].nom} à ${destination(cible).nom}. ${AIDE}`);
  const { filtres: lus, reste } = analyser(message.replace(/^\s*est[- ]ce que\s+/i, ""), SOURCES[idSource]);
  if (reste.length) return incompris(reste);
  const recette: Recette = {
    titre: modele.titre, source: idSource, destination: cible, champs: modele.champs,
    filtres: fusionner(modele.filtres, lus),
  };
  const erreurs = verifierRecette(recette);
  if (erreurs.length) return dire(`Je n'ai pas pu préparer ce plan. ${erreurs.join(" ")}`);
  return { reponse: presenter(recette), recette };
}
