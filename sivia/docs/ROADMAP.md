# Sivia — Analyse & prochaines étapes de build (16/12/2026)

## État des lieux (vérifié)

| Domaine | État | Preuve |
| --- | --- | --- |
| Code app (React/Vite/Tailwind/Supabase) | ✅ build + `tsc` + eslint 0 erreur | CI Pages verte sur `main` |
| Déploiement | ✅ Pages + Vercel + fonctions edge auto | 3 workflows `main` au vert |
| RLS | ✅ 13 tables, 107 policies, scope famille | migrations 0001–0019 |
| Design | ✅ moderne clair (app + admin), AA, reduced-motion | PR #40 mergée |
| Paiement Stripe (live `GTB&Co`) | ⚠️ partiel | portail OK en live, voir ci-dessous |
| CI nocturne | ✅ 5h (cron 4h UTC) | `nightly-sivia.yml` |

## Bugs Stripe corrigés cette session (PR #44 + cette branche)

1. **Requête Search invalide** : `AND (… OR …)` est interdit par l'API Stripe
   (« Queries cannot have a mix of AND and OR ») → recherche `metadata['family_id']`
   en AND pur + filtrage du status côté code. Vérifié en live.
2. **Metadata d'abonnement vide** avec les Payment Links (vérifié en live :
   `metadata: {}` sur les 3 abonnements) → résolution via
   `client_reference_id` des sessions checkout + colonnes persistées (migration 0020).
3. **Apostrophe non échappée** dans `stripe-webhook` (cassait le bundling Deno) → PR #42.
4. Portail : session créée avec succès en live (`bps_…`), config `bpc_…` active.

## Actions opérationnelles restantes (côté Gaspar, pas du code)

1. **Appliquer la migration `0020_families_stripe.sql`** (SQL Editor Supabase,
   projet `dnpjbvjonwrovyqjrmnw`) — colonnes `stripe_customer_id` /
   `stripe_subscription_id` sur `families`.
2. **Vérifier les secrets Supabase** : `STRIPE_SECRET_KEY` (sk_live),
   `STRIPE_WEBHOOK_SECRET` (whsec live), `RESEND_API_KEY` —
   `supabase secrets list` ou dashboard.
3. **Lire les logs** si une erreur persiste : dashboard Supabase → Functions →
   `billing-portal` → Logs (la fonction logue chaque étape).
4. **Secrets GitHub Actions** : `VERCEL_TOKEN`, `SUPABASE_ACCESS_TOKEN`,
   variables `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.
5. **Test de bout en bout live** : payer (carte test 4242 en mode test, ou petit
   paiement live), vérifier `plan = actif` en base, ouvrir le portail depuis
   Famille, annuler, vérifier `plan = expire`/`gratuit`.

## Prochaines étapes de build (priorisées)

1. **Finaliser le parcours paiement** : après cette branche, retester le portail
   en conditions réelles ; si une erreur persiste, la raison explicite
   renvoyée par la fonction dira exactement quelle étape manque.
2. **Backfill** : pour les familles ayant déjà payé avant la migration 0020,
   renseigner `stripe_customer_id` depuis les sessions checkout
   (`client_reference_id`) — script SQL ou one-shot via le webhook.
3. **E-mails d'essai** : vérifier l'envoi réel (Resend, domaine vérifié) au
   premier `trial_will_end`.
4. **Lancement public** : cocher la « Checklist de lancement public » (Notion),
   remplir les 2 placeholders légaux restants (téléphone éditeur, médiateur
   CECMC) dans `src/pages/legal/LegalPages.tsx`, supprimer les comptes de test,
   nommer le premier admin (`is_admin = true`).
5. **Hygiène** : 6 warnings `react-hooks/exhaustive-deps` à nettoyer ;
   chunk jsPDF (~390 kB) déjà en import dynamique.
6. **V2 (hors MVP, à ne pas démarrer avant le lancement)** : mode hors-ligne,
   commentaires avancés, impression/livre (déjà en partie livrés), timeline.

## Rappels de process

- Branche `vibe/<sujet>-7c5300` + PR ; **merge via l'interface web GitHub**
  (le CLI est refusé sur ce dépôt).
- Avant chaque livraison : `npm run type-check && npm run lint && npm run build`.
- Voir `docs/ARCHITECTURE.md` (prompt de reprise) et `docs/stripe.md` (checklist live).

## Audit complet des parcours & états d'erreur (16/12, PM)

Parcours audités : auth (login/signup/mot-de-passe oublié/réinitialisation), invitation (token, expiration, lien invalide), onboarding (créer/rejoindre une famille), accueil, recettes (liste/recherche/filtres, détail, création/édition, photo, scellé, favoris, cuisson, PDF), commentaires, famille (membres, arbre, invitations, plan/abonnement, portail, annulation), profil (édition, export RGPD, suppression de compte), admin (6 pages), pages légales, 404.

- **États d'erreur** : présents sur toutes les pages et hooks (`error` + `role="alert"` + `friendlyError`) ; états vides (`EmptyState`) et chargement (`Spinner`/squelettes) partout.
- **Edge functions** : `billing-portal`, `cancel-subscription`, `stripe-webhook`, `send-invitation-email` avec try/catch + JSON explicite ; **`delete-account` durcie** (try/catch global ajouté dans cette branche).
- **Paiement** : paywall (essai 7j / liste d'attente / liens Stripe), portail avec fallback login_page, annulation avec fallback local — vérifiés en live côté Stripe.
- **Seuls placeholders restants** : 2 champs légaux dans `LegalPages.tsx` (téléphone éditeur LCEN, médiateur CECMC) — valeurs à fournir par Gaspar, bloquants uniquement pour l'ouverture des paiements réels, pas pour l'usage.
- **Vérifications** : `npm run build` ✅, `tsc` ✅, eslint **0 erreur**, scan apostrophes Deno ✅.
