# Halbin · Checklist de lancement public

## ✅ Technique (fait, testé en local)

- [x] Serveur sans dépendance (Node 18+), architecture modulaire (\`src/\`)
- [x] 13 filtres de validation côté serveur (question fermée, précise, sûre)
- [x] Température 0 : une question = une réponse (constance)
- [x] Deux modes : strict (défaut) / pif (ne tranche que les questions fermées)
- [x] Anti-abus : 20 questions/min/IP — test de charge OK (20×200 puis 429)
- [x] En-têtes de sécurité : nosniff, DENY, no-referrer, CSP, \`Cache-Control: no-store\`
- [x] CORS restreint via \`ONO_ALLOWED_ORIGIN\` en production
- [x] Corps de requête plafonné (10 Ko), question plafonnée (500 caractères)
- [x] \`/health\` avec \`version\` + \`prompt_sha\` (maintenance)
- [x] Cache de réponses (constance + latence)
- [x] Faits vérifiés hors ligne (\`src/facts.json\`) + math déterministe (\`src/math.mjs\`)
- [x] Contexte web vérifié (\`src/web.mjs\`, Wikipédia/DuckDuckGo, \`ONO_WEB=0\` pour couper)
- [x] Page Halbin dans \`public/\` (forme organique, réponses muettes) + prototype \`/visuel\`

## ⬜ Légal (à faire avant toute mise en public — avec un conseil)

- [ ] Recherche marque « Halbin » à l'INPI (classes 9, 42, 45)
- [ ] Recherche marque UE « ØNO » à l'EUIPO
- [ ] Nom de domaine : Whois AFNIC (.fr) puis réservation (registrar)
- [ ] Mentions légales GTB & CO + politique de confidentialité (aucune donnée collectée :
      aucun compte, aucune mémoire, aucun log de question côté serveur)
- [ ] Dépôt de marque si libre

## ⬜ Infrastructure (décisions à prendre)

- [ ] Hébergement : VPS dédié ou serverless derrière HTTPS (TLS obligatoire)
- [ ] Lancer en ligne : \`MISTRAL_API_KEY=... ONO_BACKEND=mistral ONO_ALLOWED_ORIGIN=https://votre-domaine node ono-server.mjs\`
- [ ] Reverse proxy (nginx/Caddy) : TLS, en-têtes, limite de débit côté proxy aussi
- [ ] Surveillance : alertes sur \`/health\` (engine absent → RIEN général)
- [ ] Coût : régime en ligne = consommation API Mistral par question (~16 tokens)
