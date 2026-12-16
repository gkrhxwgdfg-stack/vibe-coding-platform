// ============================================================================
// Sivia — portail de facturation Stripe (changer le mode de paiement,
// télécharger les factures) pour la famille de l'appelant.
//
// Appelée depuis l'app (Famille → « Changer le mode de paiement »).
// Le JWT est vérifié ; l'appelant doit appartenir à la famille.
//
// Retourne l'URL de session du portail client Stripe (hébergé par Stripe :
// aucune donnée carte ne transite par Sivia). Si la famille n'a pas
// d'abonnement Stripe (essai sans carte), renvoie ok:false avec une raison.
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

    if (!stripe) {
      return json({ ok: false, reason: 'Le paiement n’est pas encore activé sur ce déploiement.' }, 200)
    }

    // Retrouve le client Stripe de la famille (colonnes persistées, puis
    // session checkout via client_reference_id, puis metadata d'abonnement).
    let customerId: string | null = null
    try {
      customerId = (await resolveStripeLink(stripe, admin, familyId)).customerId
    } catch (err) {
      console.error('resolveStripeLink:', err)
      return json({ ok: false, reason: 'Impossible de retrouver ton abonnement Stripe. Réessaie dans un instant.' }, 200)
    }

    if (!customerId) {
      return json({ ok: false, reason: 'Aucun abonnement actif — essai sans carte bancaire, rien à modifier pour l’instant.' }, 200)
    }

    const origin = req.headers.get('origin') ?? 'https://gkrhxwgdfg-stack.github.io/vibe-coding-platform'
    try {
      const session = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: `${origin}/famille`,
      })
      return json({ ok: true, url: session.url })
    } catch (err) {
      // Cas fréquent : portail client non activé dans le dashboard Stripe
      const msg = err instanceof Error ? err.message : String(err)
      console.error('portal session:', msg)
      if (/portal/i.test(msg)) {
        return json({
          ok: false,
          reason: 'Le portail de paiement doit être activé dans le dashboard Stripe (Billing → Portail client). Contacte-nous si le problème persiste.',
        }, 200)
      }
      throw err
    }
  } catch (err) {
    console.error('billing-portal:', err)
    return json({ error: 'Impossible d’ouvrir le portail de paiement. Réessaie dans un instant.' }, 500)
  }
})
