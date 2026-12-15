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
   - Événements : `checkout.session.completed`, `invoice.payment_succeeded`,
  `customer.subscription.trial_will_end`, `customer.subscription.updated`,
  `customer.subscription.deleted`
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

## Mécanique d'essai gratuit → abonnement (e-mails automatiques)

L'essai de 7 jours (configuré sur le Payment Link) est piloté par le webhook :

| Événement Stripe | Action Sivia |
|---|---|
| `checkout.session.completed` | plan = actif jusqu'à fin d'essai + 1ʳᵉ période (trial_end + interval) + metadata `family_id` sur l'abonnement |
| `customer.subscription.trial_will_end` (J-3) | e-mail au payeur : « ajoute ta carte, aucun prélèvement avant le 22 » |
| `customer.subscription.updated` (trialing → active) | e-mail de bienvenue Sivia Plus |
| `invoice.payment_succeeded` | prolonge `plan_expires_at` à chaque prélèvement |
| `customer.subscription.deleted` (fin d'essai non payée) | plan = expire (lecture seule conservée) + e-mail de réactivation |

E-mails envoyés via Resend (helper partagé `supabase/functions/_shared/email.ts`),
secrets `RESEND_API_KEY` + `SIVIA_FROM_EMAIL`. Vérifier les envois :
**Où** : https://resend.com/activity

## Notes

- Un seul paieur par famille : le plan est posé sur la ligne `families`,
  toute la famille en profite (conception initiale).
- Sans lien configuré, le bouton « Payer » n'apparaît pas : le parcours
  essai + liste d'attente reste tel quel.
- Le livre imprimé (39 €) peut être un simple Payment Link sans abonnement :
  il n'active rien côté plan, c'est un achat ponctuel.
