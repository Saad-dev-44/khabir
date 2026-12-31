import { EXAMEN } from "@/evaluation/phrases";
import { compter, noter } from "@/evaluation/noter";
import { repondreLocalement } from "@/lib/assistant-local";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Dossier de projet, Paraphe", description: "Comment passer de cette démonstration à un outil utilisé chaque jour dans une entreprise." };

const QUESTIONS = [
  ["Quelle tâche revient le plus souvent ?", "On compte les lignes par semaine et on chronomètre dix cas réels. Ces deux chiffres remplacent les exemples du calcul de gain."],
  ["Que coûte une erreur ?", "Un doublon de facture ou un mail au mauvais client. La réponse décide de ce qui doit être signé ligne par ligne."],
  ["Où sont les données, et qui y a accès ?", "Si le logiciel a une API, on l'utilise. Piloter l'écran est le dernier choix, car il casse plus souvent."],
  ["Qui signe quand la personne est absente ?", "Sans réponse claire, le projet s'arrête aux premières vacances."],
];
const SEMAINES = [
  ["Semaine 1", "Observer", "Une demi-journée à côté de la personne qui fait la tâche, puis mesure du temps actuel.", "Tout le monde est d'accord sur une seule tâche à automatiser."],
  ["Semaine 2", "Brancher", "Connexion à un compte de test, avec des données fictives. Aucun accès aux vrais clients.", "Vingt lignes de test traitées sans erreur ni doublon."],
  ["Semaine 3", "Essayer", "Vraies lignes, en brouillon seulement. La personne relit tout et note chaque correction.", "Moins d'une correction sur vingt lignes. Sinon, on corrige avant d'aller plus loin."],
  ["Semaine 4", "Décider", "Comparaison du temps et des erreurs avec la semaine 1.", "On continue, on ajuste ou on arrête. Les trois réponses sont acceptables."],
];
const RISQUES = [
  ["L'IA comprend mal la demande", "Elle ne remplit qu'un plan aux choix limités. Le code le vérifie et la personne le lit avant de lancer.", "En place"],
  ["Un message part par erreur", "Rien ne part sans signature. L'accord porte sur le contenu relu dans la page.", "En place"],
  ["Un site change", "L'outil reconnaît un libellé proche. En cas de doute, il s'arrête et le dit.", "En place"],
  ["Des données personnelles sortent", "Le tableau apporté reste dans le navigateur. Les lignes ne sont jamais transmises à Claude.", "En place"],
  ["On conteste ce qui a été validé", "Chaque passage donne un procès-verbal scellé. Un seul caractère modifié se voit.", "En place"],
  ["Deux personnes traitent la même ligne", "Il faut une base commune et des comptes. La démonstration n'en a pas.", "À faire"],
  ["Personne ne voit une panne", "Il faut une alerte et un historique gardé côté serveur.", "À faire"],
];
const RGPD = [
  "Noter la tâche dans le registre des traitements : quelles données, pourquoi, combien de temps.",
  "Ne lire que les colonnes utiles à la tâche.",
  "Signer un contrat de sous-traitance avec chaque service utilisé, IA comprise, et vérifier où sont les données.",
  "Pour le recrutement : l'outil propose un rendez-vous, il ne trie ni ne note les candidats.",
];

// Recalculé à chaque mise en ligne : la page ne peut pas afficher une vieille note.
const NOTES = EXAMEN.map((p) => noter(p, repondreLocalement(p.demande, { recette: null, bilan: null }).recette));

export default function Dossier() {
  const n = compter(NOTES);
  return (
    <main className="cadrage">
      <header><Link className="marque" href="/">Paraphe</Link></header>
      <article>
        <h1>De la démonstration à l&apos;usage quotidien</h1>
        <p className="chapeau">Une proposition de pilote en quatre semaines, sur une seule tâche. Les seuils et les durées sont des points de départ, à fixer avec l&apos;entreprise.</p>

        <h2>Quatre questions avant de coder</h2>
        <dl>{QUESTIONS.map(([q, r]) => <div key={q}><dt>{q}</dt><dd>{r}</dd></div>)}</dl>

        <h2>Le pilote</h2>
        <ol className="semaines">{SEMAINES.map(([s, t, d, f]) => <li key={s}><p>{s}</p><h3>{t}</h3><p>{d}</p><p><strong>Pour passer à la suite : </strong>{f}</p></li>)}</ol>

        <h2>L&apos;examen de l&apos;assistant</h2>
        <p>{n.total} demandes écrites comme les écrirait un salarié pressé : fautes, durées en toutes lettres, demandes impossibles. Voici la note de l&apos;assistant local, sans IA.</p>
        <dl className="notes">
          <div><dt>Bonnes réponses</dt><dd>{n.justes}</dd></div>
          <div><dt>Refus de trop</dt><dd>{n.refus}</dd></div>
          <div><dt>Mauvais plans</dt><dd>{n.faux}</dd></div>
        </dl>
        <p>Le mauvais plan est le seul résultat dangereux. Quand un mot lui échappe, l&apos;assistant refuse et cite ce mot. La première version avait 15 bonnes réponses et 14 mauvais plans. Les demandes ont été écrites par l&apos;auteur du projet : il faudra les refaire avec de vrais utilisateurs. Le même examen peut noter Claude, ce qui n&apos;a pas encore été fait.</p>
        {n.justes < n.total && <details><summary>Voir les demandes ratées</summary><ul>{NOTES.filter((x) => x.verdict !== "juste").map((x) => <li key={x.demande}>{x.demande}</li>)}</ul></details>}

        <h2>Ce qui peut mal tourner</h2>
        <div className="defile"><table>
          <thead><tr><th scope="col">Risque</th><th scope="col">Réponse</th><th scope="col">État</th></tr></thead>
          <tbody>{RISQUES.map(([r, p, e]) => <tr key={r}><th scope="row">{r}</th><td>{p}</td><td><span className={e === "En place" ? "pastille faite" : "pastille"}>{e}</span></td></tr>)}</tbody>
        </table></div>

        <h2>Données personnelles</h2>
        <ul>{RGPD.map((x) => <li key={x}>{x}</li>)}</ul>

        <h2>Pourquoi une signature, et pas une IA autonome ?</h2>
        <p>Relire et signer prend quelques secondes. Rattraper un mauvais envoi peut prendre des heures et abîmer la confiance. Si les corrections deviennent très rares, l&apos;entreprise peut choisir de signer par lot. C&apos;est sa décision, prise sur des mesures.</p>
        <p className="retour"><Link href="/#atelier">Essayer avec votre tableau</Link></p>
      </article>
    </main>
  );
}
