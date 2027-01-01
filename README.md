# Paraphe

Il fait le travail, vous signez. Démonstration d'un assistant d'automatisation pour les petites entreprises.

Toutes les données sont inventées. Rien n'est envoyé pour de vrai.

| Page | Ce qu'on y fait |
|---|---|
| `/` | Traverser une ville de papier, signer dedans avec le stylo géant, voir ce que la ville était |
| `/navigateur` | Ouvrir un vrai site dans la page, enregistrer ce qu'on y fait, le refaire d'un clic, depuis un Excel ou chaque jour |
| `/montrer` | Faire une tâche une seule fois dans un site, et le laisser faire les autres lignes, puis celles du lendemain |
| `/routines` | Signer ses limites et le laisser traiter une journée de mails : factures, relances, rendez-vous |
| `/atelier` | Faire travailler Paraphe sur un dossier ou sur son propre tableau |
| `/gains` | Calculer le temps et l'argent gagnés avec ses chiffres |
| `/verifier` | Dire si un procès-verbal a été modifié |
| `/dossier` | Lire le projet : pilote de quatre semaines, examen de l'assistant, risques |


## Navigateur

On colle un lien, le site s'ouvre dans la page. Chaque étape est notée, avec la question « Enregistrer ce flow ? ». Un flow se relance d'un clic, avec d'autres valeurs, avec les lignes d'un fichier Excel, ou chaque jour à une heure choisie.

- **Seulement sur votre ordinateur.** Le serveur pilote Google Chrome, qui doit être installé, sans fenêtre et avec un profil à part. `npm run dev` et `npm start` n'écoutent que sur `127.0.0.1` ; les routes refusent tout autre ordinateur et tout autre site, et s'éteignent sur Vercel ou avec `PARAPHE_NAVIGATEUR=non`. La page montre alors une capture et comment l'installer.
- **Dans `.paraphe/`**, ignoré par git : les flows, et le profil Chrome avec les connexions ouvertes. Ce dossier donne accès à ces comptes : ne le partagez pas. `PARAPHE_DOSSIER` le place ailleurs.
- **Secrets** : mots de passe, codes et cartes ne sont jamais gardés ; au passage, il s'arrête et vous laisse taper. Les autres valeurs écrites sont gardées en clair.
- **Accords** : il demande avant ce qui enregistre ou envoie, sauf si vous l'avez délégué, et toujours pour payer, commander ou supprimer.
- **Chaque jour** : Paraphe doit tourner et l'ordinateur être éveillé. S'il attend une signature, il attend votre retour.

Pas encore couverts : les cadres (`iframe`) d'un site, l'envoi et le téléchargement de fichiers. Certains sites refusent les navigateurs automatisés ou l'interdisent dans leurs conditions ; Paraphe ne cherche pas à se cacher.

| Fichier | Rôle |
|---|---|
| `lib/navigateur/chrome.ts` | Chrome : image, souris, clavier, fenêtres, gestes refaits |
| `lib/navigateur/page.ts` | Ce qui est injecté dans les sites, hors de leur vue. Après un changement ici ou dans `lib/gestes/page.ts` : `node scripts/navigateur.mjs` |
| `lib/navigateur/flow.ts` | Des étapes au flow : valeurs demandées, accords, preuve |
| `lib/navigateur/service.ts` | L'état, les passages, l'heure quotidienne |
| `lib/navigateur/garde.ts` | Qui a le droit de commander ce navigateur |

## Montrer une fois

On fait la première ligne à la main. Paraphe retient chaque clic et chaque valeur, retrouve de quelle colonne elle vient, et refait la suite. Il note ce que le site affiche après l'enregistrement : c'est ainsi qu'il sait qu'une ligne est faite, ou qu'elle l'était déjà.

- **Autonomie** : signer chaque ligne, ou signer une fois. Même délégué, il revient si un bouton ou un champ a changé de nom, et avant tout bouton qui paie, vire ou supprime.
- **Prudence** : une case vide met la ligne de côté, deux clics sans confirmation arrêtent tout, deux boutons qui se valent aussi.
- **Secrets** : mots de passe, codes et cartes ne sont ni lus ni gardés. Il s'arrête et laisse taper.

La page `/montrer` le fait sur les sites d'entraînement. **L'extension Chrome** (`extension/`) fait la même chose sur n'importe quel site, avec le même code, et sait recommencer chaque jour à une heure choisie si Chrome est ouvert. Elle demande l'accès site par site. `npm run extension` la fabrique dans `extension/dist` ; le site propose l'archive à télécharger.

Pas encore couverts : les cadres (`iframe`) d'un site, l'envoi de fichiers, les tâches sur plusieurs onglets. L'extension n'est pas publiée sur le Chrome Web Store : elle s'installe en mode développeur.

## Routines

Les règles sont dans `lib/routines/noyau.ts` : lecture d'un mail, d'une facture Factur-X, CII ou UBL, contrôle du calcul, de l'IBAN, de l'expéditeur, des doublons et de la commande. Le même code part dans le workflow n8n (`node scripts/noyau.mjs` après chaque changement). La journée affichée est un exemple inventé. Le workflow n8n des factures n'a pas encore été essayé avec une vraie boîte mail.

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

Sans rien toucher : `/montrer?demo` joue la tâche entière toute seule, lendemain compris. « Reprendre la main » l'arrête à tout moment.

1. **Montrer**, « Saisir des factures » : cliquer dans un champ puis sur une valeur, enregistrer, « J'ai fini ».
2. Choisir « Je signe une fois » et lancer : il fait les sept autres, et met de côté celle qui n'a pas d'échéance.
3. « Passer à demain matin » : il trouve les nouvelles lignes et ne refait pas les anciennes.
4. **Routines**, signer la délégation : la journée se déroule seule, et le faux IBAN de 11 h 26 vous attend.

### Et dans l'atelier

1. Faire défiler l'accueil et signer à la quatrième étape : ce paraphe servira pour chaque accord.
2. Ouvrir l'**Atelier**, choisir **Bâtiment**, lire le plan, puis **Lancer le plan**.
3. Au premier accord, changer l'objet du message dans la page, puis signer : Paraphe voit le changement et redemande.
4. Signer aussi les suivantes. « Hôtel du Phare » est mis de côté : il n'a pas d'e-mail.
5. Demander dans le chat : « Pourquoi Hôtel du Phare n'est pas parti ? »
6. Relancer : rien ne part en double.
7. En bas à gauche, cocher **Simuler une refonte des sites** et relancer sur un autre exemple : les libellés ont changé, Paraphe les reconnaît.

## Comment c'est fait

| Fichier | Rôle |
|---|---|
| `lib/gestes/page.ts` | Regarder et refaire des gestes dans une page |
| `lib/gestes/tache.ts` | Comprendre la démonstration, refaire ligne par ligne |
| `components/Carnet.tsx` | Le panneau de consignes, commun au site et à l'extension |
| `extension/`, `scripts/extension.mjs` | L'extension Chrome et sa fabrication |
| `lib/routines/` | Règles, journée d'exemple et export n8n des routines |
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
| `components/Monde.tsx`, `lib/monde/` | La ville de papier, derrière toutes les pages : WebGL 2 sans bibliothèque |
| `components/Film.tsx`, `app/styles/film.css` | L'accueil : le défilement mène la caméra, le visiteur signe dans la ville |
| `scripts/monde/` | Fabriquer la ville et sa lumière dans Blender, puis ses images fixes |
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

## La ville de papier

Les pages disent ce qu'elles veulent (`lib/monde/etat.ts`), la ville s'y rend : elle ne connaît ni les dossiers ni les calculs. Les positions de caméra et les lumières sont dans `lib/monde/plans.ts`.

- La lumière est calculée d'avance dans Blender, en trois parts séparées (soleil, ciel, rebond). Les couleurs se règlent en direct : matin, soir, nuit, alerte.
- La définition baisse seule si la machine peine. Sans vraie carte graphique, la ville ne bouge plus que quand on agit. Sans 3D du tout, une image fixe la remplace et on signe à plat.
- Avec « réduire les animations », rien ne bouge seul.

Les captures de l'accueil et l'image de partage viennent de l'outil lui-même : `node scripts/captures.mjs <dossier>`.

Pour la refaire : `python scripts/monde/ville.py <dossier> cuire` (Python avec `bpy` 5.3 et `numpy`), convertir les images en WebP ou AVIF et compresser les `.bin` avec `gzip -9` dans `public/monde/`, puis `node scripts/monde/images.mjs <dossier>`.

## Vérifier

```bash
npm test
npm run typecheck
npm run build
npm run e2e
```

`npm run e2e` a besoin de `npm run build` avant, de Chromium (`npx playwright install chromium`) et de Google Chrome pour la page Navigateur. Il utilise un faux serveur Claude : aucun appel payant.

## Limites

- L'atelier et la page Montrer travaillent sur des sites d'entraînement. Sur de vrais sites, c'est la page Navigateur, ou l'extension dans le Chrome de la personne. Pour travailler ordinateur éteint, il faut un navigateur côté serveur, avec comptes et journal conservé.
- Certains sites interdisent l'automatisation dans leurs conditions : à vérifier avant.
- Le nombre de demandes à Claude est compté en mémoire, par instance du serveur.
- L'assistant local comprend peu de tournures.
- Les chiffres de départ du calcul de gain sont des exemples, pas des mesures.
