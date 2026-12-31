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

/** Conditions lues dans la phrase. « restes » : ce qui ressemble à une condition mais n'a pas été compris. */
export function lireConditions(texte: string, src: Source): Filtre[] {
  const n = normaliser(texte.replace(/(\d)[\s\u00a0\u202f.](?=\d{3}(?!\d))/g, "$1").replace(/(\d),(\d)/g, "$1.$2").replace(/€/g, " euros "));
  const filtres: Filtre[] = [];
  const nombre = "(\\d+(?:\\.\\d+)?)\\s*(k)?\\s*(euros?|eur|jours?|j|ans?|annees?)?\\b";
  const cherche = (mots: string, operateur: "au_moins" | "au_plus") => {
    for (const m of n.matchAll(new RegExp(`\\b(?:${mots})\\s+(?:de\\s+|a\\s+)?${nombre}`, "g"))) {
      const unite = m[3] ?? "";
      const id = /^j/.test(unite) ? "jours" : /^an/.test(unite) ? "experience" : "montant";
      const libelles = { montant: /montant|total|prix|solde|ttc|ht\b/, jours: /jour|retard|delai/, experience: /experience|annee/ }[id]!;
      const col = src.colonnes.find((x) => x.id === id) ?? src.colonnes.find((x) => x.type === "nombre" && libelles.test(normaliser(x.libelle))) ?? (unite ? undefined : src.colonnes.find((x) => x.type === "nombre"));
      if (col) filtres.push(f(col.id, operateur, String(Number(m[1]) * (m[2] ? 1000 : 1)).replace(".", ",")));
    }
  };
  cherche("plus|au moins|depuis(?! plus| au moins)|superieure?s? a|a partir|des|minimum", "au_moins");
  cherche("moins(?<!au moins)|au plus|inferieure?s? a|jusqu a|maximum", "au_plus");

  const parValeurs = src.colonnes.filter((x) => x.valeurs);
  for (const { id, v } of parValeurs.flatMap((x) => x.valeurs!.map((v) => ({ id: x.id, v })))) {
    const racine = normaliser(v).replace(/\./g, "\\.").replace(/(ee|e)$/, "");
    const motif = new RegExp(`\\b(pas |non |sauf |hors )?(?:les |la |le |en |des )*${racine}(?:e|es|s|ee|ees)?\\b`);
    const m = n.match(motif);
    if (!m || (v === "Envoyé" && !m[1])) continue;
    filtres.push(f(id, m[1] ? "different" : "egal", v));
  }
  // « sauf Garage Mistral » : exclut un nom ; on garde l'écriture de l'utilisateur.
  const exclu = texte.match(/\b(?:sauf|excepté|hormis|à part)\s+(?:les?\s+|la\s+|l')?([^,.;!?]+)/i)?.[1]?.trim();
  if (exclu && !parValeurs.some((x) => x.valeurs!.some((v) => normaliser(exclu).includes(normaliser(v)))) && lireNombre(exclu) === null) {
    filtres.push(f(src.nomLigne === "numero" ? "fournisseur" : src.nomLigne, "different", exclu));
  }
  return filtres;
}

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
  const n = normaliser(message);
  const dire = (reponse: string): Reponse => ({ reponse, recette: null });
  if (!n) return dire(AIDE);

  if (/\b(supprime|supprimer|efface|effacer|paie|payer|paye|virements?|vire)\b/.test(n)) {
    return dire(`Je ne sais ni supprimer ni payer, et c'est voulu : ce sont des gestes que vous gardez. ${AIDE}`);
  }

  const idSource = MOTS_SOURCE.find(([, re]) => re.test(n))?.[0];
  const idDestination = MOTS_DESTINATION.find(([, re]) => re.test(n))?.[0];
  const question = /^(pourquoi|comment|combien|qu |que |quoi|c est quoi|explique|est ce|a quoi|quel|quelle|aide|qui |peux tu m expliquer)/.test(n);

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
    if (!idSource) return dire(AIDE);
  }

  // Modification du plan affiché : une condition, sans parler d'une autre source.
  if (ctx.recette && (ctx.recette.source === "fichier" || ((!idSource || idSource === ctx.recette.source) && (!idDestination || idDestination === ctx.recette.destination)))) {
    const ajouts = lireConditions(message, sourceDe(ctx.recette));
    if (ajouts.length) {
      const recette = { ...ctx.recette, filtres: fusionner(ctx.recette.filtres, ajouts) };
      if (!verifierRecette(recette).length) return { reponse: `Plan modifié. ${presenter(recette)}`, recette };
    }
    if (ctx.recette.source === "fichier") {
      return dire("Sur votre tableau, je sais ajouter une condition : « seulement plus de 100 € », « sauf » suivi d'un nom, ou une valeur d'une colonne. Pour changer le message, rouvrez « Votre tableau ».");
    }
    if (!idSource) return dire(`Je n'ai pas compris ce changement. Essayez « seulement plus de 1 000 € » ou « sauf » suivi d'un nom. ${AIDE}`);
  }

  if (!idSource) return dire(`Je n'ai pas reconnu quoi lire. ${AIDE}`);
  const cible = idDestination ?? PAR_DEFAUT[idSource];
  const modele = MODELES[idSource][cible];
  if (!modele) return dire(`Je ne sais pas encore relier ${SOURCES[idSource].nom} à ${destination(cible).nom}. ${AIDE}`);
  const recette: Recette = {
    titre: modele.titre, source: idSource, destination: cible, champs: modele.champs,
    filtres: fusionner(modele.filtres, lireConditions(message, SOURCES[idSource])),
  };
  const erreurs = verifierRecette(recette);
  if (erreurs.length) return dire(`Je n'ai pas pu préparer ce plan. ${erreurs.join(" ")}`);
  return { reponse: presenter(recette), recette };
}
