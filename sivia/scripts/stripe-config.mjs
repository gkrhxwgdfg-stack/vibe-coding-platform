#!/usr/bin/env node
// ============================================================================
// Sivia — configuration Stripe 100 % automatique (zéro clic dans le dashboard).
//
// À lancer UNE SEULE FOIS depuis le dossier sivia/ :
//   STRIPE_SECRET_KEY=sk_live_... node scripts/stripe-config.mjs --live
//   STRIPE_SECRET_KEY=sk_test_... node scripts/stripe-config.mjs        (test)
//
// La clé ne sort jamais du terminal : elle est lue depuis l'env, jamais écrite
// dans le dépôt ni affichée. Ne la colle dans aucun chat.
//
// Ce script fait :
//   1. Redirection post-paiement sur CHAQUE Payment Link (mensuel + annuel)
//      → after_completion.redirect vers l'URL de l'app (APP_URL env ou défaut)
//   2. Vérifie/crée la destination webhook (URL Supabase) avec les 5 événements
//      et affiche le signing secret à poser UNE FOIS dans Supabase :
//        supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_... --remote=dnpjbvjonwrovyqjrmnw
// ============================================================================

const LIVE = process.argv.includes('--live')
const KEY = process.env.STRIPE_SECRET_KEY
if (!KEY) {
  console.error('❌ Lance avec la clé en env : STRIPE_SECRET_KEY=sk_... node scripts/stripe-config.mjs [--live]')
  process.exit(1)
}
const APP_URL = process.env.APP_URL ?? 'https://gkrhxwgdfg-stack.github.io/vibe-coding-platform/'
const SUPABASE_REF = process.env.SUPABASE_REF ?? 'dnpjbvjonwrovyqjrmnw'
const WEBHOOK_URL = `https://${SUPABASE_REF}.supabase.co/functions/v1/stripe-webhook`
const EVENTS = [
  'checkout.session.completed',
  'invoice.payment_succeeded',
  'customer.subscription.trial_will_end',
  'customer.subscription.updated',
  'customer.subscription.deleted',
]

const api = async (method, path, body) => {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body ? new URLSearchParams(body).toString() : undefined,
  })
  const data = await res.json()
  if (!res.ok) {
    console.error(`❌ ${method} ${path} → ${res.status}`, data.error?.message ?? data)
    process.exit(1)
  }
  return data
}

const form = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === 'object'
      ? form(v, `${prefix}${k}]` + (Array.isArray(v) ? '' : '['))
      : [`${prefix}${k}${Array.isArray(obj) ? '[]' : ''}`, String(v)],
  )

console.log(`🔧 Stripe ${LIVE ? 'LIVE' : 'TEST'} — app : ${APP_URL}`)

// 1. Redirection post-paiement sur tous les Payment Links
let links = await api('GET', 'payment_links?limit=100&active=true')
let updated = 0
for (const link of links.data) {
  await api('POST', `payment_links/${link.id}`, {
    'after_completion[type]': 'redirect',
    'after_completion[redirect][url]': APP_URL,
  })
  updated++
  console.log(`  🔗 ${link.id} → redirection vers ${APP_URL}`)
}
console.log(`✅ ${updated} lien(s) de paiement redirigent vers l'app après paiement/essai`)

// 2. Destination webhook : existe-t-elle déjà avec la bonne URL ?
let endpoints = await api('GET', 'webhook_endpoints?limit=100')
let endpoint = endpoints.data.find((e) => e.url === WEBHOOK_URL && e.livemode === LIVE)
if (!endpoint) {
  endpoint = await api('POST', 'webhook_endpoints', {
    url: WEBHOOK_URL,
    'enabled_events[]': EVENTS,
  })
  console.log(`✅ Destination créée : ${endpoint.id} (${endpoint.url})`)
} else {
  // s'assurer que les 5 événements sont cochés
  await api('POST', `webhook_endpoints/${endpoint.id}`, {
    'enabled_events[]': EVENTS,
  })
  console.log(`✅ Destination existante mise à jour : ${endpoint.id}`)
}
console.log(`   Événements : ${EVENTS.join(', ')}`)
console.log(`\n📌 Dernière étape manuelle (une seule fois) — poser le signing secret côté Supabase :`)
console.log(`   supabase secrets set STRIPE_WEBHOOK_SECRET=${endpoint.secret} --remote=${SUPABASE_REF}`)
console.log(`   (le secret affiché ici une seule fois ; ne le colle nulle part ailleurs)`)
