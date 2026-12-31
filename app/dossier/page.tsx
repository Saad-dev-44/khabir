import Pied from "@/components/Pied";
import Examen from "@/components/Examen";
import { NOTE, NOTES } from "@/lib/examen";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Le projet, Paraphe", description: "Comment passer de cette démonstration à un outil utilisé chaque jour dans une entreprise." };

const QUESTIONS = [
  ["Quelle tâche revient le plus souvent ?", "On compte les lignes par semaine et on chronomètre dix cas réels. Ces deux chiffres remplacent les exemples du calcul de gain."],
  ["Que coûte une erreur ?", "Un doublon de facture ou un mail au mauvais client. La réponse décide de ce qui doit être signé ligne par ligne."],
  ["Où sont les données, et qui y a accès ?", "Si le logiciel a une API, on l'utilise. Piloter l'écran est le dernier choix, car il casse plus souvent."],
  ["Qui signe quand la personne est absente ?", "Sans réponse claire, le projet s'arrête aux premières vacances."],
];
const SEMAINES = [
  ["Semaine 1", "Observer", "Une demi-journée à côté de la personne qui fait la tâche, puis mesure du temps actuel.", "Tout le monde est d'accord sur une seule tâche à automatiser."],
  ["Semaine 2", "Brancher", "Connexion à un compte de test, avec des données fictives. Aucun accès aux vrais clients.", "Vingt lignes de test traitées sans erreur ni doublon."],
  ["Semaine 3", "Essayer", "Vraies lignes, en brouillon seulement. La personne relit tout et note chaque correction.", "Moins d'une correction sur vingt lignes. Sinon, on corrige avant d'aller plus loin."],
  ["Semaine 4", "Décider", "Comparaison du temps et des erreurs avec la semaine 1.", "On continue, on ajuste ou on arrête. Les trois réponses sont acceptables."],
];
const RISQUES = [
  ["L'IA comprend mal la demande", "Elle ne remplit qu'un plan aux choix limités. Le code le vérifie et la personne le lit avant de lancer.", "En place"],
  ["Un message part par erreur", "Il faut une signature : ligne par ligne, ou une délégation avec des limites. Tout ce qui en sort revient à la personne.", "En place"],
  ["Un site change", "L'outil reconnaît un libellé proche. En cas de doute, il s'arrête et le dit.", "En place"],
  ["Des données personnelles sortent", "Le tableau apporté reste dans le navigateur. Les lignes ne sont jamais transmises à Claude.", "En place"],
  ["On conteste ce qui a été validé", "Chaque passage donne un procès-verbal scellé. Un seul caractère modifié se voit.", "En place"],
  ["Quelqu'un envoie une fausse facture", "Un IBAN qui change ou un fournisseur inconnu arrête la routine, même si le mail demande de se dépêcher.", "En place"],
  ["L'ordinateur est éteint à l'heure prévue", "L'extension travaille quand Chrome est ouvert. Pour la nuit, il faut un serveur ou n8n.", "À faire"],
  ["Deux personnes traitent la même ligne", "Il faut une base commune et des comptes. La démonstration n'en a pas.", "À faire"],
  ["Personne ne voit une panne", "Il faut une alerte et un historique gardé côté serveur.", "À faire"],
];
const RGPD = [
  "Noter la tâche dans le registre des traitements : quelles données, pourquoi, combien de temps.",
  "Ne lire que les colonnes utiles à la tâche.",
  "Signer un contrat de sous-traitance avec chaque service utilisé, IA comprise, et vérifier où sont les données.",
  "Pour le recrutement : l'outil propose un rendez-vous, il ne trie ni ne note les candidats.",
];

export default function Dossier() {
  return (<>
    <main id="contenu" data-heure="jour" className="projet">
      <section className="projet-tete">
        <h1>De la démonstration à l&apos;usage quotidien</h1>
        <p>Un pilote de quatre semaines, sur une seule tâche. Les seuils et les durées sont des points de départ, à fixer avec l&apos;entreprise.</p>
      </section>

      <section aria-labelledby="t-pilote">
        <h2 id="t-pilote">Quatre semaines, quatre portes</h2>
        <ol className="semaines">{SEMAINES.map(([s, t, d, f]) => <li key={s}><p>{s}</p><h3>{t}</h3><p>{d}</p><p className="porte"><strong>Pour passer</strong>{f}</p></li>)}</ol>
      </section>

      <section aria-labelledby="t-questions" className="questions">
        <h2 id="t-questions">À demander avant de coder</h2>
        <dl>{QUESTIONS.map(([q, r]) => <div key={q}><dt>{q}</dt><dd>{r}</dd></div>)}</dl>
      </section>

      <section id="examen" className="section-examen" aria-labelledby="t-examen">
        <div>
          <h2 id="t-examen">L&apos;examen de l&apos;assistant</h2>
          <p>{NOTE.total} demandes écrites comme les écrirait un salarié pressé : fautes, durées en toutes lettres, demandes impossibles. L&apos;assistant local, sans IA, donne {NOTE.justes} bonnes réponses, {NOTE.refus} refus de trop et {NOTE.faux} mauvais plan.</p>
          <p>La première version avait 15 bonnes réponses et 14 mauvais plans. Les demandes ont été écrites par l&apos;auteur du projet : il faudra les refaire avec de vrais utilisateurs. Le même examen peut noter Claude, ce qui n&apos;a pas encore été fait.</p>
        </div>
        <Examen notes={NOTES} />
      </section>

      <section aria-labelledby="t-risques">
        <h2 id="t-risques">Ce qui peut mal tourner</h2>
        <div className="risques">
          {["En place", "À faire"].map((etat) => (
            <div key={etat}><h3>{etat}</h3><ul>{RISQUES.filter((r) => r[2] === etat).map(([r, p]) => <li key={r}><strong>{r}</strong><span>{p}</span></li>)}</ul></div>
          ))}
        </div>
      </section>

      <section className="fin" aria-labelledby="t-donnees">
        <div><h2 id="t-donnees">Données personnelles</h2><ul>{RGPD.map((x) => <li key={x}>{x}</li>)}</ul></div>
        <div>
          <h2>Pourquoi pas une IA autonome ?</h2>
          <p>Relire et signer prend quelques secondes. Rattraper un mauvais envoi peut prendre des heures et abîmer la confiance. On commence donc par signer chaque ligne. Quand les corrections deviennent très rares, l&apos;entreprise signe une délégation : l&apos;outil travaille seul dans ces limites, et les exceptions reviennent. C&apos;est sa décision, prise sur des mesures.</p>
          <Link className="bouton" href="/routines">Voir une journée sous délégation</Link>
        </div>
      </section>
    </main>
    <Pied />
  </>);
}
