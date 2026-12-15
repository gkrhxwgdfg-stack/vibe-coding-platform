// ============================================================================
// Sivia — annulation de l'essai / de l'abonnement par la famille.
//
// Appelée depuis l'app (Famille/Profil) par un membre connecté de la famille.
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
// Déploiement : géré automatiquement par le workflow GitHub Actions
// (deploy-supabase-functions.yml) au push sur main.
// ============================================================================

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import Stripe from 'npm:stripe@16.12.0'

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

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2024-12-18.acacia',
})

Deno.serve(async (req) => {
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

  // 1. Cherche un abonnement Stripe de cette famille (actif ou essai)
  let subscriptionId: string | null = null
  try {
    const search = await stripe.subscriptions.search({
      query: `metadata['family_id']:'${familyId}' AND status:'active' OR metadata['family_id']:'${familyId}' AND status:'trialing'`,
      limit: 1,
    })
    subscriptionId = search.data[0]?.id ?? null
  } catch (err) {
    console.error('search abonnement:', err)
  }

  if (subscriptionId) {
    await stripe.subscriptions.cancel(subscriptionId)
    console.log('abonnement annulé', subscriptionId, 'famille', familyId)
    // Le webhook customer.subscription.deleted passera le plan en expire.
    return json({ ok: true, via: 'stripe' })
  }

  // 2. Pas d'abonnement Stripe : essai sans carte → retour en gratuit
  const { data: family } = await admin
    .from('families')
    .select('plan')
    .eq('id', familyId)
    .maybeSingle()
  if (family?.plan === 'essai') {
    const { error } = await admin
      .from('families')
      .update({ plan: 'gratuit', plan_expires_at: null })
      .eq('id', familyId)
    if (error) return json({ error: "L'annulation a échoué" }, 500)
    return json({ ok: true, via: 'essai' })
  }

  return json({ ok: true, via: 'rien' })
})
