// ============================================================================
// Sivia — annulation de l'essai / de l'abonnement par la famille.
//
// Appelée depuis l'app (Famille) par un membre connecté de la famille.
// Le JWT est vérifié ; l'appelant doit appartenir à la famille.
//
// Deux cas :
//   1. Un abonnement Stripe existe (metadata family_id) → on l'annule
//      immédiatement (customer.subscription.deleted suivra au webhook,
//      qui passera le plan en « expire » + e-mail).
//   2. Essai sans carte (plan='essai' en base, pas d'abonnement Stripe) →
//      on repasse la famille en 'gratuit' directement (service_role autorisé
//      par le garde-fou guard_family_plan).
//
// Robuste : si STRIPE_SECRET_KEY n'est pas (encore) posé, on saute le chemin
// Stripe sans faire échouer toute la requête ; toute erreur est renvoyée en
// JSON explicite.
//
// Déploiement : automatique (deploy-supabase-functions.yml) au push sur main.
// ============================================================================

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@16.12.0'
import { resolveStripeLink } from '../_shared/stripeFamily.ts'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function adminClient(): SupabaseClient {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  )
}

// Stripe n'est instancié que si la clé est présente (évite de faire planter
// le boot de la fonction quand le secret n'est pas encore posé).
const stripeKey = Deno.env.get('STRIPE_SECRET_KEY') ?? ''
const stripe = stripeKey ? new Stripe(stripeKey, { apiVersion: '2024-12-18.acacia' }) : null

Deno.serve(async (req) => {
  try {
    if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405)

    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    if (!token) return json({ error: 'Non authentifié' }, 401)
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      auth: { persistSession: false },
    })
    const { data: userData, error: userError } = await userClient.auth.getUser(token)
    if (userError || !userData.user) return json({ error: 'Non authentifié' }, 401)

    const admin = adminClient()
    const { data: profile } = await admin
      .from('profiles')
      .select('family_id')
      .eq('id', userData.user.id)
      .maybeSingle()
    if (!profile?.family_id) return json({ error: 'Aucune famille' }, 403)
    const familyId = profile.family_id

    // 1. Retrouve l'abonnement Stripe de la famille (actif ou essai) :
    //  colonnes persistées (0020), session checkout (client_reference_id),
    //  puis metadata d'abonnement.
    let subscriptionId: string | null = null
    if (stripe) {
      try {
        const link = await resolveStripeLink(stripe, admin, familyId)
        subscriptionId = link.subscriptionId
      } catch (err) {
        console.error('resolveStripeLink:', err)
        return json({ error: "L'annulation a échoué (recherche de l'abonnement). Annule directement depuis le portail Stripe.", step: 'resolve' }, 500)
      }
    } else {
      console.warn('STRIPE_SECRET_KEY absent : recherche d’abonnement ignorée')
    }

    if (subscriptionId && stripe) {
      try {
        await stripe.subscriptions.cancel(subscriptionId)
        console.log('abonnement annulé', subscriptionId, 'famille', familyId)
        // Le webhook customer.subscription.deleted passera le plan en expire.
        return json({ ok: true, via: 'stripe' })
      } catch (err) {
        // Abonnement déjà annulé / introuvable côté Stripe : on continue en local
        console.error('cancel stripe:', err)
      }
    }

    // 2. Pas d'abonnement Stripe : essai sans carte (ou essai dont l'abonnement
    //    a déjà disparu) → retour en gratuit côté base.
    const { data: family } = await admin
      .from('families')
      .select('plan')
      .eq('id', familyId)
      .maybeSingle()
    if (family?.plan === 'essai' || family?.plan === 'actif') {
      const { error } = await admin
        .from('families')
        .update({ plan: 'gratuit', plan_expires_at: null, plan_source: null })
        .eq('id', familyId)
      if (error) {
        console.error('update plan:', error)
        return json({ error: "L'annulation a échoué côté base. Réessaie dans un instant." }, 500)
      }
      return json({ ok: true, via: 'local' })
    }

    return json({ ok: true, via: 'rien' })
  } catch (err) {
    console.error('cancel-subscription:', err)
    return json({ error: "L'annulation a échoué. Réessaie dans un instant." }, 500)
  }
})
