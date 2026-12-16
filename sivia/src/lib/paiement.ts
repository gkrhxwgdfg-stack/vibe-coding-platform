/**
 * Sivia Plus — liens de paiement Stripe (Payment Links).
 *
 * Stripe héberge la page de paiement : aucune donnée carte ne passe par
 * Sivia. Le lien transporte `client_reference_id` = l'id de la famille :
 * c'est ainsi que le webhook (supabase/functions/stripe-webhook) sait
 * quel carnet déverrouiller après le paiement.
 *
 * CONFIGURATION (2 valeurs à coller, l'une des deux méthodes suffit) :
 *  1. Variables d'environnement du build :
 *     VITE_STRIPE_LINK_ANNUEL, VITE_STRIPE_LINK_MENSUEL
 *     (GitHub Settings > Secrets and variables > Actions > Variables,
 *      puis Vercel > Settings > Environment Variables)
 *  2. Ou directement ci-dessous, dans LIENS_DIRECTS.
 *
 * Tant qu'un lien vaut null, le paywall garde le parcours actuel
 * (essai sans carte + liste d'attente). Voir docs/stripe.md.
 */

/** Liens de paiement Stripe (Payment Links) du compte entreprise GTB&CO.
 *  Un Payment Link est PUBLIC par conception (il est destiné à être ouvert
 *  depuis l'app) : le mettre ici n'expose aucun secret. Les variables
 *  d'environnement VITE_STRIPE_LINK_ANNUEL / VITE_STRIPE_LINK_MENSUEL
 *  (Vercel, GitHub Actions) priment sur ces valeurs si elles sont définies.
 *  Sans aucun lien, le paywall garde le parcours essai + liste d'attente. */
const LIENS_DIRECTS: { annuel: string | null; mensuel: string | null } = {
  annuel: 'https://buy.stripe.com/9B66oHaAx5cQ0rZ4xDgbm01',
  mensuel: 'https://buy.stripe.com/14AeVd0ZX7kY6Qn2pvgbm00',
}

/** Page de connexion du portail client Stripe (config `bpc_1UnFyOI8111pBNtxhfvhbB9D`,
 *  login_page activée) : le client s'y identifie par e-mail et retrouve son portail.
 *  Utilisée en fallback quand la fonction edge `billing-portal` ne répond pas. */
export const PORTAIL_STripe_LOGIN_URL =
  'https://billing.stripe.com/p/login/14AeVd0ZX7kY6Qn2pvgbm00'

function lien(nom: 'annuel' | 'mensuel'): string | null {
  const env = import.meta.env[`VITE_STRIPE_LINK_${nom.toUpperCase()}`] as string | undefined
  return env?.trim() || LIENS_DIRECTS[nom] || null
}

/** Les paiements sont-ils ouverts pour cette durée ? */
export function paiementOuvert(duree: 'annuel' | 'mensuel'): boolean {
  return lien(duree) !== null
}

/**
 * Lien de paiement prêt à ouvrir : la famille est passée en référence
 * (client_reference_id) et l'e-mail pré-rempli pour éviter les fautes
 * de frappe. En échec, retourne null (le parcours reste gratuit).
 */
export function lienPaiement(duree: 'annuel' | 'mensuel', familyId: string | null, email?: string | null): string | null {
  const base = lien(duree)
  if (!base) return null
  const params = new URLSearchParams()
  if (familyId) params.set('client_reference_id', familyId)
  if (email) params.set('prefilled_email', email)
  const q = params.toString()
  return q ? `${base}?${q}` : base
}
