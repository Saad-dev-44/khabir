import { join } from "node:path";
import type { Dialog } from "playwright";
import { prochain } from "../gestes/gardee";
import type { Geste, TableauLu } from "../gestes/page";
import { type Demande, type Rangee, type Reponse, cleDe, nomDe, refaire } from "../gestes/tache";
import { type Resultat, resumer } from "../moteur";
import { type ArmoireFlows, creerArmoire } from "./armoire";
import { type Entree, Pilote } from "./chrome";
import { type Flow, composer, lignesPour, preuvesPossibles, rangerGestes } from "./flow";
import type { Liste } from "./page";

export interface Passage {
  flow: string; titre: string; noms: string[]; resultats: Resultat[]; ici: { nom: string; etape: string } | null;
  demande: Demande | null; secret: string | null; message: string | null; fini: boolean;
}
export interface Etat {
  ouvert: boolean; charge: boolean; url: string; titre: string; fenetres: number; note: string | null;
  gestes: Geste[]; /** Change à chaque étape : un formulaire préparé sur d'anciennes étapes est refusé. */ revision: number;
  liste: Liste | null; dialogue: { genre: string; message: string; defaut: string } | null; passage: Passage | null; flows: Flow[];
}
type Abonne = (type: "etat" | "image", donnees: string) => void;
/** Tant que la personne vient de toucher au site, l'heure quotidienne attend. */
const CALME = 120_000;

export class Service {
  private readonly pilote: Pilote;
  private readonly armoire: ArmoireFlows;
  private readonly abonnes = new Set<Abonne>();
  private flows: Flow[] = [];
  private gestes: Geste[] = [];
  private revision = 0;
  private depart = "";
  private avant: string[] = [];
  private charge = false;
  private titre = "";
  private note: string | null = null;
  private liste: Liste | null = null;
  private dialogue: Dialog | null = null;
  private passage: Passage | null = null;
  private arret: AbortController | null = null;
  private repondre: ((r: Reponse) => void) | null = null;
  private tape: (() => void) | null = null;
  private image: string | null = null;
  private touche = 0;
  private file: Promise<unknown> = Promise.resolve();
  private prevu = false;
  private readonly heures = new Map<string, { heure: string; quand: number }>();
  private veille: ReturnType<typeof setInterval> | null = null;

  constructor(dossier: string) {
    this.armoire = creerArmoire(dossier);
    this.pilote = new Pilote(join(dossier, "profil"), {
      image: (i) => { this.image = i; this.dire("image", i); },
      geste: (g, lignes) => {
        if (this.enCours) return;
        if (g.type === "cliquer" || g.type === "entree" || !this.gestes.length) this.avant = lignes;
        this.noter(rangerGestes([...this.gestes, g]));
      },
      change: () => { void this.pilote.titre().then((t) => { this.titre = t; this.publier(); }); },
      dialogue: (d) => { this.dialogue = d; this.publier(); },
      note: (t) => { this.note = t; this.publier(); },
      ferme: () => { this.arreter(); this.image = null; this.liste = null; this.dialogue = null; this.charge = false; this.gestes = []; this.revision++; this.publier(); },
    });
  }

  private get enCours() { return !!this.passage && !this.passage.fini; }
  private dire(type: "etat" | "image", d: string) { for (const a of this.abonnes) a(type, d); }
  private noter(g: Geste[]) { this.gestes = g; this.revision++; this.publier(); }
  etat(): Etat {
    const d = this.dialogue;
    return { ouvert: this.pilote.ouvert, charge: this.charge, url: this.pilote.url, titre: this.titre, fenetres: this.pilote.nombre, note: this.note, gestes: this.gestes, revision: this.revision, liste: this.liste,
      dialogue: d && { genre: d.type(), message: d.message().slice(0, 2000), defaut: d.defaultValue() }, passage: this.passage, flows: this.flows };
  }
  /** Plusieurs changements d'un coup ne font qu'un envoi. */
  private publier() { if (this.prevu) return; this.prevu = true; setTimeout(() => { this.prevu = false; this.dire("etat", JSON.stringify(this.etat())); }, 15); }

  async abonner(a: Abonne): Promise<() => void> {
    await this.relire();
    this.abonnes.add(a);
    a("etat", JSON.stringify(this.etat()));
    if (this.image) a("image", this.image);
    this.pilote.voir(true);
    return () => { this.abonnes.delete(a); if (!this.abonnes.size) this.pilote.voir(false); };
  }
  private async relire() {
    this.flows = await this.armoire.lire();
    for (const id of this.heures.keys()) if (!this.flows.some((f) => f.id === id && f.heure)) this.heures.delete(id);
    for (const f of this.flows) if (f.heure && this.heures.get(f.id)?.heure !== f.heure) this.heures.set(f.id, { heure: f.heure, quand: prochain(f.heure) });
  }
  private trouver(id: string) { const f = this.flows.find((x) => x.id === id); if (!f) throw new Error("Ce flow n'existe plus."); return f; }
  private libre() { if (this.enCours) throw new Error("Un flow est en cours. Attendez la fin, ou arrêtez-le."); }
  private async chargeant(f: () => Promise<void>) { this.charge = true; this.note = null; this.publier(); try { await f(); } finally { this.charge = false; this.liste = null; this.titre = await this.pilote.titre(); this.publier(); } }
  private vers(url: string): Geste { return { type: "aller", valeur: url, page: "", repere: { genre: "autre", libelle: url, id: "", nom: "", chemin: "", rang: 0, ligne: "" } }; }

  async ouvrir(url: string) {
    this.libre(); this.touche = Date.now(); this.passage = null;
    await this.chargeant(async () => {
      await this.pilote.aller(url);
      await this.pilote.ecouter(true);
      if (this.gestes.length) this.noter([...this.gestes, this.vers(url)]); else this.depart = url;
    });
  }
  async naviguer(sens: "arriere" | "recharger") {
    this.libre();
    await this.chargeant(async () => {
      if (sens === "recharger") return this.pilote.recharger();
      const avant = this.pilote.url;
      await this.pilote.reculer();
      const url = this.pilote.url;
      if (!url || url === avant) return;
      if (this.gestes.length) this.noter([...this.gestes, this.vers(url)]); else this.depart = url;
    });
  }
  /** Dans l'ordre où la personne les a faits, jamais deux à la fois. */
  entrer(l: Entree[]): Promise<void> {
    if (this.enCours && !this.passage!.demande && !this.passage!.secret) return Promise.resolve(); // il travaille : une souris qui passe ne doit pas le gêner
    this.touche = Date.now();
    const p = this.file.then(async () => {
      for (const e of l) {
        const liste = await this.pilote.entrer(e);
        if (liste || (this.liste && e.t !== "bouge" && e.t !== "haut")) { this.liste = liste; this.publier(); }
      }
    });
    this.file = p.catch(() => {});
    return p;
  }
  async choisir(rang: number | null) { this.liste = null; this.publier(); if (rang !== null) await this.pilote.choisir(rang); }
  async trancher(oui: boolean, texte?: string) { const d = this.dialogue; this.dialogue = null; this.publier(); if (d) await (oui ? d.accept(d.type() === "prompt" ? (texte ?? "") : undefined) : d.dismiss()).catch(() => {}); }
  async fermerFenetre() { this.libre(); await this.pilote.fermerFenetre(); }
  async fermer() { await this.pilote.fermer(); }
  lireNote() { this.note = null; this.publier(); }

  effacer(rang: number, revision: number) { if (revision !== this.revision) throw new Error("Une étape vient de s'ajouter. Réessayez."); this.noter(this.gestes.filter((_, i) => i !== rang)); if (!this.gestes.length) this.depart = this.pilote.url; }
  recommencer() { this.libre(); this.depart = this.pilote.url; this.noter([]); }
  async preuves() { return preuvesPossibles(this.avant, await this.pilote.lignes()); }
  async enregistrer(o: { nom: string; demandees: Record<number, string>; preuve: string; seul: boolean; revision: number }) {
    if (o.revision !== this.revision) throw new Error("De nouvelles étapes se sont ajoutées. Relisez-les, puis enregistrez.");
    const f = composer({ ...o, depart: this.depart, gestes: this.gestes });
    await this.armoire.ranger(f); await this.relire();
    this.recommencer();
    return f.id;
  }
  async regler(id: string, o: { heure?: string | null; seul?: boolean }) { await this.relire(); await this.armoire.ranger({ ...this.trouver(id), ...o }); await this.relire(); this.publier(); }
  async oublier(id: string) { if (this.enCours && this.passage!.flow === id) this.libre(); await this.armoire.enlever(id); await this.relire(); this.publier(); }

  async lancer(id: string, o: { valeurs?: Rangee; tableau?: TableauLu; tout?: boolean } = {}) {
    this.libre();
    if (this.gestes.length) throw new Error("Enregistrez d'abord les étapes en cours, ou effacez-les.");
    await this.relire();
    this.libre(); // un autre lancement a pu passer pendant la lecture
    const f = this.trouver(id), { tache } = f;
    const valeurs = Object.fromEntries(tache.colonnes.map((c) => [c, o.valeurs?.[c] ?? f.valeurs[c] ?? ""]));
    let rangees = o.tableau ? lignesPour(f, o.tableau) : [valeurs];
    if (o.tableau && !o.tout) { const faites = new Set(f.faites); rangees = rangees.filter((r) => !faites.has(cleDe(tache, r))); if (!rangees.length) throw new Error("Toutes ces lignes sont déjà faites."); }
    const ac = (this.arret = new AbortController()), debut: Passage = { flow: id, titre: tache.titre, noms: rangees.map((r) => (tache.colonnes.length ? nomDe(tache, r) : tache.titre)), resultats: [], ici: null, demande: null, secret: null, message: null, fini: false };
    this.passage = debut; this.note = null; this.liste = null; this.publier();
    const maj = (p: Partial<Passage>) => { if (this.passage) { this.passage = { ...this.passage, ...p }; this.publier(); } };
    void (async () => {
      const faites = new Set<string>();
      let message: string;
      try {
        await this.pilote.demarrer(); await this.pilote.ecouter(false);
        const r = await refaire(tache, rangees, {
          poste: this.pilote, signal: ac.signal, rythme: () => 190, patience: 8000, seul: f.seul,
          demander: (d) => new Promise((ok) => { if (ac.signal.aborted) return ok("arreter"); this.repondre = (x) => { this.repondre = null; maj({ demande: null }); ok(x); }; maj({ demande: tache.colonnes.length ? d : { ...d, nom: tache.titre } }); }),
          secret: (l) => new Promise((ok) => { if (ac.signal.aborted) return ok(); this.tape = () => { this.tape = null; maj({ secret: null }); ok(); }; maj({ secret: l }); }),
          surLigne: (_, nom, etape) => maj({ ici: { nom: tache.colonnes.length ? nom : tache.titre, etape } }),
          surResultat: (x, cle) => { maj({ resultats: [...this.passage!.resultats, tache.colonnes.length ? x : { ...x, nom: tache.titre }] }); if (["faite", "deja", "a_verifier"].includes(x.etat)) faites.add(cle); },
        });
        message = r.message ?? resumer(r.resultats);
      } catch (e) { message = e instanceof Error ? e.message : String(e); }
      const { resultats } = this.passage!, n = resultats.filter((x) => x.etat === "faite").length;
      await this.relire().catch(() => {});
      const actuel = this.flows.find((x) => x.id === id);
      if (actuel) await this.armoire.ranger({ ...actuel, valeurs: o.tableau ? actuel.valeurs : valeurs, faites: o.tableau ? [...new Set([...actuel.faites, ...faites])].slice(-5000) : actuel.faites, dernier: { quand: new Date().toISOString(), faites: n, reste: rangees.length - n } }).then(() => this.relire()).catch(() => { this.note = "Je n'ai pas pu noter ce passage sur le disque."; });
      this.arret = null; this.depart = this.pilote.url;
      await this.pilote.ecouter(true);
      maj({ ici: null, demande: null, secret: null, message, fini: true });
    })();
  }
  repond(r: Reponse) { this.repondre?.(r); }
  estTape() { this.tape?.(); }
  arreter() { this.arret?.abort(); this.repondre?.("arreter"); this.tape?.(); if (this.enCours) void this.trancher(false); }
  ranger() { this.libre(); this.passage = null; this.publier(); }

  /** L'heure quotidienne : tant que l'application tourne, même sans page ouverte. */
  veiller() {
    if (this.veille) return;
    const voir = async () => {
      await this.relire();
      const du = [...this.heures].filter(([, h]) => h.quand <= Date.now()).sort((a, b) => a[1].quand - b[1].quand)[0];
      if (!du || this.enCours || this.gestes.length || Date.now() - this.touche < CALME) return;
      this.heures.set(du[0], { ...du[1], quand: prochain(du[1].heure) });
      await this.lancer(du[0]);
    };
    void voir().catch(() => {});
    this.veille = setInterval(() => { void voir().catch(() => {}); }, 20_000);
    this.veille.unref();
  }
}

const g = globalThis as { __parapheService?: Service };
/** Un seul par ordinateur : les routes et la veille partagent le même Chrome. */
export const service = () => (g.__parapheService ??= new Service(process.env.PARAPHE_DOSSIER || join(/* turbopackIgnore: true */ process.cwd(), ".paraphe")));
