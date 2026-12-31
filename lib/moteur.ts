import { type Champ, type Cible, type Destination, type Source, destination } from "./catalogue";
import { type IdEtape, type Ligne, type Recette, defaut, garder, remplir, sourceDe, verifierRecette } from "./recette";
import { normaliser, plusRessemblant } from "./texte";

/** Accès au navigateur. Le moteur ne connaît que cette interface : on peut la brancher sur un autre navigateur. */
export interface Pilote {
  ouvrir(app: string): Promise<void>;
  lireTableau(s: Pick<Source, "tableau" | "colonnes">): Promise<{ lignes: Ligne[]; retrouves: Retrouve[] }>;
  lireListe(selecteur: string): Promise<Ligne[]>;
  saisir(c: Champ, valeur: string): Promise<Retrouve | null>;
  lireChamp(c: Champ): Promise<string>;
  viserBouton(c: Cible): Promise<{ libelle: string; retrouve: Retrouve | null }>;
  cliquer(c: Cible, libelleAttendu: string): Promise<void>;
}

/** Un élément que le site a renommé, et que le pilote a reconnu à son libellé. */
export interface Retrouve { attendu: string; trouve: string }

export type EtatLigne = "faite" | "deja" | "passee" | "incomplete" | "a_verifier" | "echec";
export interface Resultat { nom: string; etat: EtatLigne; detail: string; /** Ce qui a été signé, pour les lignes faites. */ contenu?: Ligne;
  /** Accord donné : heure, et s'il portait sur cette ligne ou sur toutes les suivantes. */ accord?: { heure: string; lot: boolean } }

export interface DemandeSignature {
  nom: string; rang: number; total: number; action: string; bouton: string;
  contenu: { libelle: string; valeur: string; long: boolean }[];
  /** Renseigné si la demande revient alors que « tout signer » était actif, ou si la page a changé. */
  motif?: string;
}
export type Decision = "signer" | "tout_signer" | "passer" | "arreter";

export type Evenement =
  | { type: "etape"; etape: IdEtape; rang?: number; total?: number; nom?: string }
  | { type: "journal"; niveau: "info" | "ok" | "attention" | "erreur"; texte: string }
  | { type: "lignes"; lues: number; gardees: number }
  | { type: "resultat"; resultat: Resultat };

export interface Bilan { etat: "termine" | "arrete" | "echec"; message: string; resultats: Resultat[]; retrouves: Retrouve[];
  /** Mesuré : temps passé par la personne à relire et décider, en ms, et nombre de décisions. */ lecture: { ms: number; decisions: number } }

export class Arret extends Error {}

export interface Options {
  pilote: Pilote;
  signer(d: DemandeSignature): Promise<Decision>;
  emettre(e: Evenement): void;
  signal?: AbortSignal;
  /** Temps laissé au site pour afficher le résultat, en ms. */
  attenteResultat?: number;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function executer(recette: Recette, o: Options): Promise<Bilan> {
  const resultats: Resultat[] = [];
  const retrouves: Retrouve[] = [];
  const lecture = { ms: 0, decisions: 0 };
  const bilan = (etat: Bilan["etat"], texte: string): Bilan => ({ etat, message: texte, resultats, retrouves, lecture });

  const erreurs = verifierRecette(recette);
  if (erreurs.length) return bilan("echec", erreurs.join(" "));

  const src = sourceDe(recette);
  const dst = destination(recette.destination);
  const p = o.pilote;
  const stop = () => { if (o.signal?.aborted) throw new Arret(); };
  const noter = (r: Retrouve | null) => {
    if (!r || retrouves.some((x) => x.attendu === r.attendu)) return;
    retrouves.push(r);
    o.emettre({ type: "journal", niveau: "attention", texte: `Le site a changé : « ${r.attendu} » s'appelle maintenant « ${r.trouve} ». Je l'ai reconnu.` });
  };
  const ajouter = (r: Resultat) => {
    resultats.push(r);
    const niveau = r.etat === "faite" ? "ok" : r.etat === "echec" || r.etat === "a_verifier" ? "erreur" : "attention";
    o.emettre({ type: "resultat", resultat: r });
    o.emettre({ type: "journal", niveau, texte: `${r.nom} : ${r.detail}` });
  };

  try {
    stop();
    o.emettre({ type: "etape", etape: "ouvrir" });
    await p.ouvrir(src.app);
    stop();
    o.emettre({ type: "etape", etape: "lire" });
    const lu = await p.lireTableau(src);
    lu.retrouves.forEach(noter);
    stop();
    o.emettre({ type: "etape", etape: "trier" });
    const lignes = lu.lignes.filter((l) => garder(l, recette.filtres));
    o.emettre({ type: "lignes", lues: lu.lignes.length, gardees: lignes.length });
    o.emettre({ type: "journal", niveau: "info", texte: `${lu.lignes.length} lignes lues, ${lignes.length} gardées.` });
    if (!lignes.length) return bilan("termine", "Aucune ligne ne correspond à vos conditions. Rien n'a été fait.");

    // Une exclusion qui ne correspond à personne est sans doute une faute de frappe : l'ignorer enverrait trop de lignes.
    for (const f of recette.filtres) {
      if (f.operateur !== "different" || src.colonnes.find((c) => c.id === f.colonne)?.valeurs) continue;
      const noms = [...new Set(lu.lignes.map((l) => l[f.colonne] ?? ""))];
      if (noms.some((x) => normaliser(x) === normaliser(f.valeur))) continue;
      const i = plusRessemblant(f.valeur, noms);
      return bilan("echec", `Vous voulez exclure « ${f.valeur} », mais je ne trouve pas ce nom. ${i >= 0 ? `Vouliez-vous dire « ${noms[i]} » ? ` : ""}Rien n'a été fait.`);
    }

    let toutSigner: string | null = null; // libellé du bouton pour lequel l'accord global a été donné

    for (const [i, ligne] of lignes.entries()) {
      stop();
      const nom = ligne[src.nomLigne] || `Ligne ${i + 1}`;
      const ou = { rang: i + 1, total: lignes.length, nom };

      const valeurs = recette.champs.map((c) => ({ champ: dst.champs.find((x) => x.id === c.champ)!, ...remplir(c.valeur, ligne) }));
      const manquants = [...new Set(valeurs.flatMap((v) => v.manquants))];
      if (manquants.length) {
        const noms = manquants.map((m) => src.colonnes.find((c) => c.id === m)?.libelle ?? m).join(", ");
        ajouter({ nom, etat: "incomplete", detail: `information manquante (${noms}). Rien n'a été envoyé.` });
        continue;
      }

      const faux = valeurs.map((v) => ({ v, d: defaut(v.champ, v.texte.trim()) })).find((x) => x.d);
      if (faux) {
        ajouter({ nom, etat: "incomplete", detail: `${faux.d} (« ${faux.v.texte.slice(0, 80)} »). Rien n'a été envoyé.` });
        continue;
      }

      let clique = false;
      try {
        o.emettre({ type: "etape", etape: "aller", ...ou });
        await p.ouvrir(dst.app);
        if (await dejaPresente(p, dst, valeurs)) {
          ajouter({ nom, etat: "deja", detail: `déjà présente dans ${dst.nom}, pas de doublon.` });
          continue;
        }

        o.emettre({ type: "etape", etape: "remplir", ...ou });
        for (const v of valeurs) { stop(); noter(await p.saisir(v.champ, v.texte)); }
        const bouton = await p.viserBouton(dst.bouton);
        noter(bouton.retrouve);

        // On signe ce qui est réellement écrit dans la page, relu juste avant et juste après l'accord.
        let motif: string | undefined;
        let decision: Decision;
        for (;;) {
          stop();
          const vu = await relire(p, valeurs);
          const fidele = vu.every((x, k) => x === valeurs[k]!.texte);
          if (toutSigner === bouton.libelle && fidele && !motif) { decision = "signer"; break; }
          o.emettre({ type: "etape", etape: "signer", ...ou });
          const debut = Date.now();
          decision = await o.signer({
            nom, rang: ou.rang, total: ou.total, action: dst.action, bouton: bouton.libelle,
            contenu: valeurs.map((v, k) => ({ libelle: v.champ.libelle, valeur: vu[k]!, long: !!v.champ.long })),
            motif: motif ?? (fidele ? undefined : "Le formulaire ne contient pas exactement ce que j'avais écrit. Relisez avant de signer."),
          });
          lecture.ms += Date.now() - debut; lecture.decisions++;
          if (decision !== "signer" && decision !== "tout_signer") break;
          const apres = await relire(p, valeurs);
          if (apres.every((x, k) => x === vu[k])) break;
          motif = "Le formulaire a changé pendant que vous le lisiez. Votre accord porte sur ce nouveau contenu.";
        }
        stop();
        if (decision === "arreter") throw new Arret();
        if (decision === "passer") { ajouter({ nom, etat: "passee", detail: "vous avez choisi de passer cette ligne." }); continue; }
        if (decision === "tout_signer") toutSigner = bouton.libelle;

        const accord = { heure: new Date().toISOString(), lot: decision === "tout_signer" || toutSigner !== null };
        const signees = await relire(p, valeurs);
        o.emettre({ type: "etape", etape: "valider", ...ou });
        clique = true;
        await p.cliquer(dst.bouton, bouton.libelle);

        o.emettre({ type: "etape", etape: "verifier", ...ou });
        const attendues = valeurs.map((v, k) => ({ ...v, texte: signees[k]! }));
        const fin = Date.now() + (o.attenteResultat ?? 3000);
        let vue = await dejaPresente(p, dst, attendues);
        while (!vue && Date.now() < fin) { await pause(100); vue = await dejaPresente(p, dst, attendues); }
        ajouter(vue
          ? { nom, etat: "faite", detail: `fait et retrouvé dans ${dst.nom}.`, accord, contenu: Object.fromEntries(attendues.map((v) => [v.champ.id, v.texte])) }
          : { nom, etat: "a_verifier", detail: `j'ai cliqué, mais je ne retrouve pas la ligne dans ${dst.nom}. À vérifier avant de recommencer.`, accord });
      } catch (e) {
        if (e instanceof Arret && !clique) throw e;
        ajouter(clique
          ? { nom, etat: "a_verifier", detail: `j'ai cliqué, puis un problème est survenu (${message(e)}). À vérifier avant de recommencer.` }
          : { nom, etat: "echec", detail: `${message(e)} Rien n'a été envoyé.` });
      }
    }
  } catch (e) {
    if (e instanceof Arret) {
      o.emettre({ type: "journal", niveau: "attention", texte: "Arrêté à votre demande." });
      return bilan("arrete", `Arrêté à votre demande. ${resumer(resultats)}`);
    }
    o.emettre({ type: "journal", niveau: "erreur", texte: message(e) });
    return bilan("echec", message(e));
  }
  return bilan("termine", resumer(resultats));
}

const relire = (p: Pilote, valeurs: { champ: Champ }[]) => Promise.all(valeurs.map((v) => p.lireChamp(v.champ)));

async function dejaPresente(p: Pilote, dst: Destination, valeurs: { champ: Champ; texte: string }[]): Promise<boolean> {
  const cles = valeurs.filter((v) => dst.cle.includes(v.champ.id));
  return (await p.lireListe(dst.tableau)).some((l) => cles.every((c) => l[c.champ.id] === c.texte));
}

export function resumer(resultats: Resultat[]): string {
  const mots: [EtatLigne, string, string][] = [
    ["faite", "faite", "faites"], ["deja", "déjà présente", "déjà présentes"], ["passee", "passée", "passées"],
    ["incomplete", "incomplète", "incomplètes"], ["a_verifier", "à vérifier", "à vérifier"], ["echec", "en échec", "en échec"],
  ];
  const parts = mots.flatMap(([etat, un, plusieurs]) => {
    const n = resultats.filter((r) => r.etat === etat).length;
    return n ? [`${n} ${n > 1 ? plusieurs : un}`] : [];
  });
  return parts.length ? `${parts.join(", ")}.` : "Aucune ligne traitée.";
}
