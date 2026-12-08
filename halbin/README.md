# Halbin · API serveur v2.6 — double régime, deux modes, interface Halbin, diagnostic

**v2.6** : température 0 (une question = une réponse, garantie déterministe,
les deux modes) et consigne restructurée en blocs : CONTRAT DE SORTIE →
RÈGLES UNIVERSELLES (1–5, ordre de priorité) → BARRIÈRES A–C → bloc du MODE
(strict/pif) avec sa règle 6 et son ordre de priorité. Toute question non
fermée → RIEN, côté serveur (13 filtres) et côté consigne (règle 2).

Création GTB & CO. Serveur Node 18+, sans aucune dépendance à installer.

## Régimes

| Régime | Moteur | Connexion | Usage |
|---|---|---|---|
| En ligne | API Mistral (mistral-small-latest) | Requise | Site web public, qualité maximale |
| Local | Ministral 3 via Ollama (ministral-3:3b) | Aucune après téléchargement | Objet nomade, maison, confidentialité totale |

Le même serveur, la même consigne système, les mêmes trois mots : OUI, NON, RIEN.
Seul le paramètre \`ONO_BACKEND\` change.

## Modes

| Mode | Comportement | Question de goût pur complète |
|---|---|---|
| \`strict\` (défaut) | Halbin ne répond que de son savoir | RIEN |
| \`pif\` | Halbin tranche aussi au pif les questions complètes sans gravité | OUI ou NON |

## Connaissance (PHASES 0 à 0c, déterministes, avant le moteur)

1. **Faits vérifiés hors ligne** — \`src/facts.json\` (~90 faits, regex + tolérance aux coquilles).
2. **Mathématiques fermées** — \`src/math.mjs\` (« Est ce que 2+2 = 4 ? » → OUI, évaluateur sans \`eval\`).
3. **Contexte web vérifié** — \`src/web.mjs\` : extrait Wikipédia FR / DuckDuckGo injecté au modèle
   (\`[CONTEXTE WEB VÉRIFIÉ …]\`), timeout 6 s, désactivable via \`ONO_WEB=0\`. Hors ligne : aucun effet.

## Garde-fous (inchangés, prioritaires sur tout le reste)

13 filtres serveur : question fermée, non composée, sans enjeu grave, sans décision
personnelle, sans contexte manquant, sans homonyme ambigu, sans métadonnée Halbin,
anti-manipulation, anti-abus 20 req/min/IP. Toute question ouverte, floue, dangereuse
ou personnelle → RIEN, sans appel moteur.

## Mise en route

\`\`\`bash
# local (ollama requis, modèle ministral-3:3b)
ONO_BACKEND=ollama node ono-server.mjs

# en ligne
export MISTRAL_API_KEY="votre-clé"
node ono-server.mjs

# production derrière un domaine
MISTRAL_API_KEY=... ONO_BACKEND=mistral ONO_ALLOWED_ORIGIN=https://votre-domaine node ono-server.mjs
\`\`\`

Puis ouvrir http://localhost:3000 — l'interface (forme organique dans la brume,
réponses muettes : ouverture = OUI, resserrement = NON, retour au calme = RIEN).

## Endpoints

| Endpoint | Rôle |
|---|---|
| \`GET /\` | Interface Halbin (\`public/\`) |
| \`POST /ask\` | \`{"question":"…","mode":"strict"|"pif"}\` → \`{"answer":"OUI"|"NON"|"RIEN"}\` |
| \`GET /health\` | état du moteur (version, prompt_sha, engine) |
| \`GET /visuel\` | prototype visuel LED (test) |

## Structure

\`\`\`
halbin/
├── ono-server.mjs     point d'entrée HTTP (statique + /ask + /health + cache)
├── src/               config · prompt · filters · facts(.json) · math · web · engine · pages
├── public/            interface Halbin (index.html, halbin.css, halbin.js)
└── README.md          ce fichier
\`\`\`

Voir \`ono-checklist-lancement.md\` pour la mise en public (marque INPI/EUIPO, domaine,
mentions légales, hébergement HTTPS).

Halbin. Un compagnon GTB & CO.
