# Paraphe

Il fait le travail, vous signez. Démonstration d'un assistant d'automatisation pour les petites entreprises.

Toutes les données sont inventées. Rien n'est envoyé pour de vrai.

| Page | Ce qu'on y fait |
|---|---|
| `/` | Ouvrir le parapheur et tourner ses pages : lire, remplir, signer, prouver |
| `/atelier` | Faire travailler Paraphe sur un dossier ou sur son propre tableau |
| `/gains` | Calculer le temps et l'argent gagnés avec ses chiffres |
| `/verifier` | Dire si un procès-verbal a été modifié |
| `/dossier` | Lire le projet : pilote de quatre semaines, examen de l'assistant, risques |


## Apporter son propre tableau

**Votre tableau** accepte un fichier Excel (.xlsx), un CSV ou des lignes collées. Elles restent dans l'onglet : aucune requête ne les transporte, et Claude n'est pas appelé dans ce mode. Après signature, on repart avec de vrais fichiers :

- brouillons d'e-mails (`.eml`), rendez-vous (`.ics`) ou écritures (`.csv`), seulement pour les lignes signées ;
- un **procès-verbal** avec le paraphe et l'heure de chaque accord, imprimable, scellé par le serveur ;
- le même plan en workflow **n8n**, avec un accord demandé à chaque ligne et sans refaire une ligne déjà faite.

Le workflow a été importé et parcouru deux fois de suite dans n8n 2.50.23 pour la messagerie, avec un nœud de contrôle à la place de Gmail. La création réelle dans Gmail, Google Agenda et Google Sheets reste à essayer avec un compte.

### Sceau

`/api/sceau` reçoit seulement une empreinte SHA-256, y ajoute l'heure et un cachet HMAC. Rien n'est stocké. `/verifier` dit si un procès-verbal a changé. Le sceau demande la variable `PARAPHE_SECRET` (`openssl rand -base64 32`) ; sans elle, tout marche mais le procès-verbal n'est pas scellé. Il ne prouve pas l'identité du signataire.

### Examen de l'assistant

`evaluation/phrases.ts` contient 22 demandes de réglage et 30 d'examen. Les tests échouent si un mauvais plan apparaît. Pour noter un serveur en marche, Claude compris : `npm run examen -- http://localhost:3000`.

La page `/dossier` décrit le passage à un vrai projet : questions, pilote, risques, données personnelles.

## Lancer

```bash
npm ci
npm run dev
```

Puis ouvrir http://localhost:3000. Aucune clé, aucun compte et aucune base de données ne sont nécessaires.

Pour que le chat passe par Claude, copier `.env.example` en `.env.local` et y mettre une clé `ANTHROPIC_API_KEY`. Fixer une limite de dépense dans la console Anthropic avant de mettre le site en ligne. Sans clé, un assistant local à base de règles répond, et l'écran le dit.

## Démonstration en 2 minutes

1. Tourner les pages du parapheur et signer sur la troisième : ce paraphe servira pour chaque accord.
2. Ouvrir l'**Atelier**, choisir **Bâtiment**, lire le plan, puis **Lancer le plan**.
3. Au premier accord, changer l'objet du message dans la page, puis signer : Paraphe voit le changement et redemande.
4. Signer aussi les suivantes. « Hôtel du Phare » est mis de côté : il n'a pas d'e-mail.
5. Demander dans le chat : « Pourquoi Hôtel du Phare n'est pas parti ? »
6. Relancer : rien ne part en double.
7. En bas à gauche, cocher **Simuler une refonte des sites** et relancer sur un autre exemple : les libellés ont changé, Paraphe les reconnaît.

## Comment c'est fait

| Fichier | Rôle |
|---|---|
| `lib/catalogue.ts` | Sites, colonnes et formulaires connus. On ajoute un site ici. |
| `lib/recette.ts` | Format du plan, contrôle par rapport au catalogue, étapes affichées |
| `lib/moteur.ts` | Exécution, demande de signature, doublons, preuve du résultat |
| `lib/pilote-page.ts` | Lecture, saisie et clics dans la page, éléments renommés |
| `lib/assistant-local.ts` | Assistant sans IA |
| `app/api/assistant/route.ts` | Assistant avec Claude, contrôles et repli sur l'assistant local |
| `lib/fichier.ts`, `lib/sorties.ts` | Lecture du tableau apporté, fichiers livrés |
| `lib/excel.ts` | Lecture du .xlsx, sans bibliothèque |
| `lib/proces-verbal.ts`, `app/api/sceau` | Preuve et sceau |
| `lib/n8n.ts` | Export du plan vers n8n |
| `components/Livre.tsx`, `app/styles/livre.css` | Le parapheur de l'accueil, en CSS 3D, sans bibliothèque |
| `components/Atelier.tsx` | L'atelier : dossiers, site piloté, échange, signature |
| `lib/memoire.ts` | Le paraphe et le temps mesuré, gardés dans l'onglet |
| `components/Paraphe.tsx` | La signature dessinée, gardée dans la page et jamais envoyée |
| `public/bac/` | Les six sites d'entraînement |

Règles tenues par le code, pas par l'IA :

- L'assistant ne produit qu'une recette (quoi lire, garder, remplir). Elle est refusée si elle sort du catalogue.
- La signature est ajoutée par le moteur. Elle porte sur ce qui est écrit dans la page, relu avant et après l'accord.
- Une information manquante met la ligne de côté. Un élément mal reconnu arrête la ligne ou le plan.
- Après le clic, pas de nouvel essai automatique. Une ligne est « faite » seulement si elle est retrouvée dans la destination.
- Les lignes des tableaux ne sont pas envoyées à Claude. Le chat, le plan et le résumé du dernier résultat (dont le nom des lignes) le sont.

## Vérifier

```bash
npm test
npm run typecheck
npm run build
npm run e2e
```

`npm run e2e` a besoin de `npm run build` avant, et de Chromium (`npx playwright install chromium`). Il utilise un faux serveur Claude : aucun appel payant.

## Limites

- Les sites pilotés sont des sites d'entraînement. Pour de vrais sites, il faut écrire un autre `Pilote` (l'interface est dans `lib/moteur.ts`) qui commande un navigateur côté serveur, avec comptes, connexion et journal conservé.
- Le nombre de demandes à Claude est compté en mémoire, par instance du serveur.
- L'assistant local comprend peu de tournures.
- Les chiffres de départ du calcul de gain sont des exemples, pas des mesures.
