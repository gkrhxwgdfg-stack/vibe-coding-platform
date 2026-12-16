// ============================================================================
// Sivia — résolution du lien Stripe d'une famille (customer / subscription).
//
// Ordre de résolution :
//   1. colonnes persistées sur families (migration 0020, remplies par le webhook) ;
//   2. session checkout via client_reference_id = id de la famille
//      (les Payment Links ne copient PAS client_reference_id dans les
//      metadata de l'abonnement) — search, puis list en fallback ;
//   3. metadata family_id sur l'abonnement.
// ============================================================================

import type Stripe from 'npm:stripe@16.12.0'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

export interface StripeLink {
  customerId: string | null
  subscriptionId: string | null
}

export async function resolveStripeLink(
  stripe: Stripe,
  admin: SupabaseClient,
  familyId: string,
): Promise<StripeLink> {
  let customerId: string | null = null
  let subscriptionId: string | null = null

  // 1. colonnes persistées
  const { data: familyRow } = await admin
    .from('families')
    .select('stripe_customer_id, stripe_subscription_id')
    .eq('id', familyId)
    .maybeSingle()
  customerId = (familyRow as { stripe_customer_id?: string } | null)?.stripe_customer_id ?? null
  subscriptionId = (familyRow as { stripe_subscription_id?: string } | null)?.stripe_subscription_id ?? null

  // 2. session checkout par client_reference_id
  if (!customerId || !subscriptionId) {
    let sessions: Stripe.Checkout.Session[] = []
    try {
      const search = await stripe.checkout.sessions.search({
        query: `client_reference_id:'${familyId}' AND status:'complete'`,
        limit: 10,
      })
      sessions = search.data
    } catch (err) {
      console.error('checkout sessions search (fallback list):', err)
      try {
        const list = await stripe.checkout.sessions.list({ limit: 100 })
        sessions = list.data.filter(
          (s) => s.client_reference_id === familyId && s.status === 'complete',
        )
      } catch (listErr) {
        console.error('checkout sessions list:', listErr)
      }
    }
    const withSub = sessions.find((s) => s.subscription)
    const s = withSub ?? sessions[0]
    if (s) {
      if (!subscriptionId && s.subscription) {
        subscriptionId = typeof s.subscription === 'string' ? s.subscription : s.subscription.id
      }
      if (!customerId && s.customer) {
        customerId = typeof s.customer === 'string' ? s.customer : s.customer.id
      }
    }
  }

  // 3. metadata d'abonnement — requête en AND pur uniquement (l'API Stripe
  //    refuse tout mélange AND/OR), filtrage du status côté code.
  if (!subscriptionId) {
    try {
      const search = await stripe.subscriptions.search({
        query: `metadata['family_id']:'${familyId}'`,
        limit: 10,
      })
      const sub = search.data.find((s) => s.status === 'active' || s.status === 'trialing') ?? search.data[0]
      if (sub) {
        subscriptionId = sub.id
        if (!customerId) {
          const c = sub.customer
          customerId = typeof c === 'string' ? c : c.id
        }
      }
    } catch (err) {
      console.error('subscriptions search:', err)
    }
  }

  // 4. déduit le customer depuis l'abonnement
  if (subscriptionId && !customerId) {
    try {
      const sub = await stripe.subscriptions.retrieve(subscriptionId)
      const c = sub.customer
      customerId = typeof c === 'string' ? c : c.id
    } catch (err) {
      console.error('retrieve subscription:', err)
    }
  }

  return { customerId, subscriptionId }
}
