// ============================================================================
// Sivia — webhook Stripe : active le plan payé d'une famille (service_role).
//
// Le garde-fou SQL guard_family_plan (migration 0012) autorise uniquement
// service_role/supabase_admin à écrire plan='actif' : ce webhook est donc
// le SEUL chemin d'activation payante, comme prévu par la spécification.
//
// auth: 'none' : Stripe ne peut pas envoyer de clé Supabase (publishable/
// secret). La sécurité vient de la vérification de la signature Stripe
// ci-dessous, pattern recommandé par Supabase pour les webhooks externes.
// NB : sur la nouvelle plateforme, le Dashboard déploie les fonctions avec
// withSupabase({ auth: ['publishable','secret'] }) par défaut : conserver
// ce wrapper avec 'none' lors de TOUT redéploiement.
//
// Déploiement (voir sivia/docs/stripe.md) :
//   supabase functions deploy stripe-webhook --project-ref <ref> --no-verify-jwt
// Secrets à définir :
//   supabase secrets set STRIPE_SECRET_KEY=... STRIPE_WEBHOOK_SECRET=...
//   (SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis d'office)
//
// Événements à écouter dans Stripe (Webhook endpoint) :
//   checkout.session.completed, invoice.payment_succeeded,
//   customer.subscription.trial_will_end, customer.subscription.updated,
//   customer.subscription.deleted
// ============================================================================

import { withSupabase } from 'npm:@supabase/server@1'
import Stripe from 'npm:stripe@16.12.0'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { sendEmail, escapeHtml } from '../_shared/email.ts'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2024-12-18.acacia',
})
const cryptoProvider = Stripe.createSubtleCryptoProvider()

function admin() {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  )
}

/** Étend la période payée d'une famille. Ne régresse jamais (garde le
 *  plus lointain des deux plan_expires_at) et écrit plan_source='paiement'. */
async function activerFamille(familyId: string, expiresAt: Date) {
  const supabase = admin()
  const { data } = await supabase
    .from('families')
    .select('plan_expires_at')
    .eq('id', familyId)
    .single()
  const actuel = data?.plan_expires_at ? new Date(data.plan_expires_at) : null
  if (actuel && actuel >= expiresAt) return // déjà couvert : idempotence
  const { error: updError } = await supabase
    .from('families')
    .update({
      plan: 'actif',
      plan_source: 'paiement',
      plan_started_at: new Date().toISOString(),
      plan_expires_at: expiresAt.toISOString(),
    })
    .eq('id', familyId)
  if (updError) {
    console.error('activerFamille: échec update famille', familyId, updError)
    throw updError
  }
  console.log('famille activée', familyId, 'jusqu’au', expiresAt.toISOString())
}

/** Date d'expiration d'un abonnement Stripe : fin de la période en cours.
 *  Pendant un essai gratuit (status=trialing), current_period_end = fin de
 *  l'essai : on ajoute alors la durée payée pour couvrir essai + 1ʳᵉ période. */
async function expirationAbonnement(subscriptionId: string) {
  const sub = await stripe.subscriptions.retrieve(subscriptionId)
  const intervalMonths =
    sub.items.data[0]?.price.recurring?.interval === 'month'
      ? sub.items.data[0].price.recurring!.interval_count ?? 1
      : 12
  let expiresAt = new Date(sub.current_period_end * 1000)
  if (sub.status === 'trialing' && sub.trial_end) {
    const trialEnd = new Date(sub.trial_end * 1000)
    expiresAt = new Date(trialEnd)
    expiresAt.setMonth(expiresAt.getMonth() + intervalMonths)
  }
  return { expiresAt, intervalMonths }
}


/** Famille d'un abonnement : metadata family_id (posée au checkout), sinon
 *  lookup en base via stripe_customer_id (persistant, migration 0020). */
async function familleDepuisAbonnement(sub: Stripe.Subscription): Promise<string | null> {
  const meta = sub.metadata?.family_id as string | undefined
  if (meta) return meta
  if (typeof sub.customer !== 'string') return null
  const { data } = await admin()
    .from('families')
    .select('id')
    .eq('stripe_customer_id', sub.customer)
    .maybeSingle()
  return (data as { id: string } | null)?.id ?? null
}

/** E-mail du payeur d'un abonnement (customer Stripe). */
async function emailDepuisAbonnement(sub: Stripe.Subscription): Promise<string | null> {
  if (typeof sub.customer !== 'string') return null
  const customer = await stripe.customers.retrieve(sub.customer)
  if (customer.deleted) return null
  return customer.email ?? null
}

/** Passe une famille en « expiré » (fin d'essai non payé / résiliation définitive). */
async function expirerFamille(familyId: string) {
  const supabase = admin()
  const { error } = await supabase
    .from('families')
    .update({ plan: 'expire', plan_expires_at: new Date().toISOString(), stripe_cancel_at: null })
    .eq('id', familyId)
  if (error) console.error('expirerFamille:', familyId, error)
  else console.log('famille passée en expire', familyId)
}

function jourFr(sec: number): string {
  return new Date(sec * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

Deno.serve(withSupabase({ auth: 'none' }, async (req) => {
  const signature = req.headers.get('stripe-signature')
  const body = await req.text()
  let event: Stripe.Event
  try {
    event = await stripe.webhooks.constructEventAsync(
      body,
      signature ?? '',
      Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '',
      undefined,
      cryptoProvider,
    )
  } catch {
    return new Response('Signature webhook invalide', { status: 400 })
  }

  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session
      // client_reference_id = id de la famille (posé par l'app, src/lib/paiement.ts)
      const familyId = session.client_reference_id
      console.log('checkout.session.completed', {
        event: event.id,
        session: session.id,
        familyId,
        mode: session.mode,
        payment_status: session.payment_status,
        subscription: session.subscription,
      })
      if (familyId && typeof session.subscription === 'string') {
        const { expiresAt } = await expirationAbonnement(session.subscription)
        await activerFamille(familyId, expiresAt)
        // Le lien de paiement est partagé entre familles : on persiste la
        // famille sur l'abonnement pour que les renouvellements
        // (invoice.payment_succeeded) la retrouvent sans client_reference_id.
        // Non bloquant : si ça échoue, le renouvellement reste tracé par invoice.
        try {
          await stripe.subscriptions.update(session.subscription, {
            metadata: { family_id: familyId },
          })
        } catch (metaErr) {
          console.error('metadata abonnement non écrite (non bloquant):', metaErr)
        }
        // Persiste customer/subscription sur la famille (migration 0020) :
        // le portail client et l'annulation s'appuient dessus. Non bloquant.
        try {
          const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id
          await admin()
            .from('families')
            .update({ stripe_customer_id: customerId ?? null, stripe_subscription_id: session.subscription })
            .eq('id', familyId)
        } catch (linkErr) {
          console.error('lien stripe famille non persisté (non bloquant):', linkErr)
        }
      } else if (familyId && session.mode === 'payment') {
        // Paiement unique (ex. le livre imprimé) : rien à activer côté plan.
        console.log('Paiement unique reçu pour la famille', familyId)
      }
    }

    // --- Essai gratuit : e-mails automatiques de conversion ---
    if (event.type === 'customer.subscription.trial_will_end') {
      // J-3 avant la fin de l'essai : pousse à ajouter un moyen de paiement.
      const sub = event.data.object as Stripe.Subscription
      const familyId = await familleDepuisAbonnement(sub)
      const email = await emailDepuisAbonnement(sub)
      console.log('trial_will_end', { event: event.id, familyId, email, trial_end: sub.trial_end })
      if (familyId && email && sub.trial_end) {
        const { data: fam } = await admin().from('families').select('name').eq('id', familyId).maybeSingle()
        const nom = (fam as { name: string } | null)?.name ?? 'ta famille'
        await sendEmail(
          email,
          `Plus que 3 jours d'essai Sivia Plus — le carnet « ${nom} » reste à toi`,
          `<p style="font-size:17px;line-height:1.5">Ton essai Sivia Plus se termine le <strong>${jourFr(sub.trial_end)}</strong>.</p>
           <p style="font-size:15px;line-height:1.5;color:#6b5d4f">Après cette date, le carnet « ${escapeHtml(nom)} » repasse en lecture seule (les recettes restent consultables, mais l'impression, le PDF et le livre complet se verrouillent).</p>
           <p style="font-size:15px;line-height:1.5;color:#6b5d4f">Ajoute simplement ta carte sur ton abonnement Stripe pour continuer sans interruption — aucun prélèvement avant le ${jourFr(sub.trial_end)}.</p>`,
        )
      }
    }

    if (event.type === 'customer.subscription.updated') {
      const sub = event.data.object as Stripe.Subscription
      // Annulation programmée (portail Stripe, cancel_at_period_end) :
      // on publie la date sur la famille pour que le front n'affiche plus
      // que « Réactiver ».
      const familyIdUpd = await familleDepuisAbonnement(sub)
      if (familyIdUpd) {
        const cancelAt = sub.cancel_at_period_end && sub.cancel_at ? new Date(sub.cancel_at * 1000).toISOString() : null
        await admin()
          .from('families')
          .update({ stripe_cancel_at: cancelAt })
          .eq('id', familyIdUpd)
      }
      // Essai → actif : confirmation de bienvenue.
      const previous = (event.data as { previous_attributes?: { status?: string } }).previous_attributes?.status
      if (previous === 'trialing' && sub.status === 'active') {
        const familyId = await familleDepuisAbonnement(sub)
        const email = await emailDepuisAbonnement(sub)
        if (familyId && email) {
          const { data: fam } = await admin().from('families').select('name').eq('id', familyId).maybeSingle()
          const nom = (fam as { name: string } | null)?.name ?? 'ta famille'
          await sendEmail(
            email,
            `Bienvenue dans Sivia Plus — le carnet « ${nom} » est complet`,
            `<p style="font-size:17px;line-height:1.5">Merci ! Ton abonnement Sivia Plus est actif : le carnet « ${escapeHtml(nom)} » est déverrouillé pour toute la famille — impression, PDF sans filigrane, livre complet, arbre généalogique.</p>
             <p style="font-size:15px;color:#6b5d4f">Le savoir de ta famille se transmet, et se conserve.</p>`,
          )
        }
      }
    }

    if (event.type === 'customer.subscription.deleted') {
      // Fin d'essai non payé (ou résiliation) : le plan expire, e-mail de retour.
      const sub = event.data.object as Stripe.Subscription
      const familyId = await familleDepuisAbonnement(sub)
      const email = await emailDepuisAbonnement(sub)
      console.log('subscription.deleted', { event: event.id, familyId, status: sub.status })
      if (familyId) {
        await expirerFamille(familyId)
        if (email) {
          const { data: fam } = await admin().from('families').select('name').eq('id', familyId).maybeSingle()
          const nom = (fam as { name: string } | null)?.name ?? 'ta famille'
          await sendEmail(
            email,
            `L'essai Sivia Plus du carnet « ${nom} » est terminé`,
            `<p style="font-size:17px;line-height:1.5">L'essai du carnet « ${escapeHtml(nom)} » vient de se terminer.</p>
             <p style="font-size:15px;line-height:1.5;color:#6b5d4f">Bonne nouvelle : toutes les recettes, anecdotes et photos restent consultables par toute la famille, pour toujours et gratuitement. Seules l'impression, le PDF et le livre complet passent en Sivia Plus.</p>
             <p style="font-size:15px;line-height:1.5;color:#6b5d4f">Tu peux réactiver Sivia Plus à tout moment depuis l'app (onglet Famille ou Profil) : 2,99 €/mois ou 24,99 €/an, au nom de la famille.</p>`,
          )
        }
      }
    }

    if (event.type === 'invoice.payment_succeeded') {
      // Renouvellements : prolonge le plan à chaque prélèvement réussi.
      const invoice = event.data.object as Stripe.Invoice
      const familyId =
        (invoice.metadata?.family_id as string | undefined) ??
        (typeof invoice.subscription === 'string'
          ? (
              await stripe.subscriptions.retrieve(invoice.subscription)
            ).metadata?.family_id
          : undefined)
      if (familyId && typeof invoice.subscription === 'string') {
        const { expiresAt } = await expirationAbonnement(invoice.subscription)
        await activerFamille(familyId, expiresAt)
      }
    }
  } catch (err) {
    console.error('Webhook Sivia : erreur sur event', event.id, event.type, err)
    // 500 : Stripe réessaie automatiquement (le log ci-dessus donne la cause exacte).
    return new Response('Erreur interne', { status: 500 })
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { 'content-type': 'application/json' },
  })
}))
