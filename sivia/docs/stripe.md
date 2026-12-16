# Sivia Plus — brancher Stripe (guide complet)

Le code est prêt : il ne reste qu'à créer les liens de paiement et à déployer
le webhook. Tant que ce n'est pas fait, le paywall garde son parcours actuel
(essai sans carte + liste d'attente), rien ne casse.

## Comment c'est câblé

- **Paiement** : le bouton du paywall ouvre un **Payment Link** Stripe
  (page de paiement hébergée par Stripe, aucune donnée carte ne passe par
  Sivia). Le lien transporte `client_reference_id` = id de la famille et
  l'e-mail pré-rempli (`src/lib/paiement.ts`).
- **Activation** : le webhook `supabase/functions/stripe-webhook` reçoit les
  événements Stripe, vérifie la signature, et écrit `plan='actif'` /
  `plan_source='paiement'` sur la famille via la clé `service_role`. Le
  garde-fou SQL `guard_family_plan` (migration 0012) n'autorise QUE ce
  chemin pour un plan payé : le client ne peut pas s'auto-activer.
- **Renouvellements** : `invoice.payment_succeeded` prolonge
  `plan_expires_at` à chaque prélèvement réussi, sans jamais régresser.

## Étapes (≈ 15 minutes)

1. **Compte Stripe** : le compte est ouvert **au nom de l'entreprise
   (GTB&CO, micro-entreprise de Gaspar Truchon-Bartès)** — jamais au nom
   d'une personne, conformément aux mentions légales du site. Mode test
   d'abord, puis activation du compte réel (pièce d'identité de
   l'entreprise, RIB professionnel).

2. **Créer les deux liens de paiement** (Dashboard > Payment links >
   + New) :
   - **Sivia Plus — année** : produit récurrent 24,99 € / an
     (−30 % par rapport au mensuel).
   - **Sivia Plus — mois** : produit récurrent 2,99 € / mois.
   Dans les deux cas : activer « Add subscription data » > **Metadata** >
     `family_id = {family_id}` (permet au webhook de retrouver la famille
     aussi lors des renouvellements).

3. **Coller les liens dans l'app** (une des deux méthodes) :
   - Variables de build `VITE_STRIPE_LINK_ANNUEL` / `VITE_STRIPE_LINK_MENSUEL`
     (GitHub : Settings > Secrets and variables > Actions > **Variables** ;
     Vercel : Settings > Environment Variables).
   - Ou directement dans `src/lib/paiement.ts` (`LIENS_DIRECTS`).
   - ⚠️ Remplacer impérativement les liens **test** actuellement en dur dans
     `LIENS_DIRECTS` par les liens **live** du compte entreprise avant le
     lancement public.

4. **Déployer le webhook** (Supabase CLI) :
   ```bash
   supabase functions deploy stripe-webhook --project-ref dnpjbvjonwrovyqjrmnw
   supabase secrets set STRIPE_SECRET_KEY=sk_... --project-ref dnpjbvjonwrovyqjrmnw
   ```
   (`SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` sont injectés d'office.)

5. **Créer l'endpoint webhook dans Stripe** (Dashboard > Developers >
   Webhooks > Add endpoint) :
   - URL : `https://dnpjbvjonwrovyqjrmnw.supabase.co/functions/v1/stripe-webhook`
   - Événements : `checkout.session.completed`, `invoice.payment_succeeded`
   - Récupérer le **signing secret** (whsec_...) puis :
     ```bash
     supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_... --project-ref dnpjbvjonwrovyqjrmnw
     ```

6. **Test** : payer en mode test (carte 4242 4242 4242 4242) depuis le
   paywall, vérifier dans Supabase (Table editor > families) que
   `plan = actif`, `plan_source = paiement`.

## Retour automatique dans l'app après paiement (OBLIGATOIRE)

Sans réglage, Stripe reste sur sa page « Merci » : l'utilisateur ne revient pas
sur Sivia. À configurer sur **chaque Payment Link** (mode Live ET Test) :

- **Où** : https://dashboard.stripe.com/payment-links (mode concerné) → clic sur le lien → « Modifier »
- Section **« Après le paiement »** → « Rediriger vers une page » → URL :
  `https://gkrhxwgdfg-stack.github.io/vibe-coding-platform/` (ou le futur domaine)
- Enregistrer.

## Dépannage webhook (erreurs 400/500)

- 400 = signature invalide → `STRIPE_WEBHOOK_SECRET` ne correspond pas à la destination (test vs live)
- 500 = erreur interne de la fonction → lire le log exact :
  **Où** : https://supabase.com/dashboard/project/dnpjbvjonwrovyqjrmnw/functions → `stripe-webhook` → **Logs**
  (la fonction logue désormais l'id d'événement et le détail de l'erreur)

## Notes

- Un seul paieur par famille : le plan est posé sur la ligne `families`,
  toute la famille en profite (conception initiale).
- Sans lien configuré, le bouton « Payer » n'apparaît pas : le parcours
  essai + liste d'attente reste tel quel.
- Le livre imprimé (39 €) peut être un simple Payment Link sans abonnement :
  il n'active rien côté plan, c'est un achat ponctuel.

## Checklist d'activation LIVE complète (à cocher une fois, dans l'ordre)

1. **Compte Stripe live activé** au nom de l'entreprise (SIRET 132 928 409 00011, RIB pro) — Dashboard > Settings.
2. **Produits** : Sivia Plus annuel 24,99 €/an + mensuel 2,99 €/mois, TVA selon franchise (prix TTC affichés).
3. **Payment Links live** créés, chacun avec :
   - metadata `family_id = {family_id}` (subscription data) ;
   - « Après le paiement » → redirection vers `https://gkrhxwgdfg-stack.github.io/vibe-coding-platform/` ;
   - **essai de 7 jours** sur le lien d'abonnement (cohérent avec l'essai Sivia et migration 0019) ;
   - liens copiés dans `VITE_STRIPE_LINK_*` (Actions/Vercel) ou `LIENS_DIRECTS`.
4. **Webhook live** : endpoint `https://dnpjbvjonwrovyqjrmnw.supabase.co/functions/v1/stripe-webhook` avec les événements
   `checkout.session.completed`, `invoice.payment_succeeded`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.trial_will_end` + signing secret `whsec_...`.
5. **Portail client activé** (obligatoire pour « Changer le mode de paiement ») :
   Dashboard > **Settings > Billing > Customer portal** → Activate (live) → autoriser « update payment method », « cancel subscription », « view invoices » → **Save**. Return URL : l'URL de l'app (la fonction `billing-portal` passe `return_url` automatiquement).
6. **Secrets Supabase** (déjà en place via CI, à vérifier) : `STRIPE_SECRET_KEY` (sk_live), `STRIPE_WEBHOOK_SECRET` (whsec live), `RESEND_API_KEY` (e-mails d'essai).
7. **Secrets GitHub Actions** : `VERCEL_TOKEN`, `SUPABASE_ACCESS_TOKEN`, variables `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.
8. **Test de bout en bout live** :
   - paiement test (carte 4242…) → `plan = actif` en base ;
   - Famille → « Changer le mode de paiement » → portail Stripe s'ouvre, carte modifiable, retour sur `/famille` ;
   - « Annuler l'essai / l'abonnement » → `plan = expire` (webhook) ou `gratuit` (essai sans carte) ;
   - renouvellement → `plan_expires_at` prolongé.

## Si « Le portail de paiement n'a pas pu s'ouvrir »
- Cause la plus fréquente : **portail client non activé en mode live** (étape 5) — la fonction renvoie désormais une raison explicite.
- Sinon : lire les logs de la fonction `billing-portal` (Supabase dashboard > Functions > Logs) et vérifier `STRIPE_SECRET_KEY`.

## ⚠️ Piège connu : metadata d'abonnement vide avec les Payment Links

Les **Payment Links ne copient pas `client_reference_id` dans les metadata de
l'abonnement** (vérifié en live : `metadata: {}` sur les abonnements créés).
La source de vérité est la **session checkout** (`client_reference_id` = id de
la famille, posé par `src/lib/paiement.ts`).

Conséquences gérées côté code (migration `0020` + fonctions edge) :
- le webhook persiste `stripe_customer_id` / `stripe_subscription_id` sur `families` ;
- `billing-portal` et `cancel-subscription` résolvent le lien via ces colonnes,
  puis via `checkout.sessions.search` sur `client_reference_id`, puis via metadata ;
- `familleDepuisAbonnement` (e-mails d'essai, fin d'abonnement) retombe sur un
  lookup en base par `stripe_customer_id` si la metadata est vide.

**À faire côté Supabase** : appliquer la migration `0020_families_stripe.sql`
(SQL Editor) pour créer les colonnes.
