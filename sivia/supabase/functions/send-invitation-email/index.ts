// ============================================================================
// Sivia — e-mail d'invitation familiale.
//
// Appelée par l'app quand une invitation avec e-mail est créée (le lien
// reste copiable à la main : l'e-mail est un confort, jamais un blocage).
// Le JWT de l'appelant est vérifié, et l'invitation doit appartenir à SA
// famille (vérifié en service_role).
//
// Envoi via Resend (https://resend.com) :
//   supabase secrets set RESEND_API_KEY=re_... --project-ref <ref>
//   supabase secrets set SIVIA_FROM_EMAIL="Sivia <invitation@sivia.gtbandco.fr>" --project-ref <ref>
//   (sans domaine vérifié, Resend n'accepte que l'adresse d'inscription du compte
//    ou onboarding@resend.dev en from — voir README > E-mails)
//
// Déploiement :
//   supabase functions deploy send-invitation-email --project-ref <ref> --no-verify-jwt
//   (le JWT est vérifié manuellement ci-dessous, comme delete-account)
// ============================================================================

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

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

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405)

  // 1. Vérifier le JWT de l'appelant
  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Non authentifié' }, 401)
  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false },
  })
  const { data: userData, error: userError } = await userClient.auth.getUser(token)
  if (userError || !userData.user) return json({ error: 'Non authentifié' }, 401)
  const callerId = userData.user.id

  // 2. Lire et valider le corps
  let body: { invitation_id?: string; link?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Corps invalide' }, 400)
  }
  if (!body.invitation_id || !body.link) return json({ error: 'invitation_id et link requis' }, 400)

  const admin = adminClient()

  // 3. L'invitation doit exister, être en attente, et appartenir à la famille de l'appelant
  const { data: invitation } = await admin
    .from('invitations')
    .select('id, token, email, status, family_id, families(name)')
    .eq('id', body.invitation_id)
    .maybeSingle()
  if (!invitation || invitation.status !== 'pending' || !invitation.email) {
    return json({ error: 'Invitation introuvable ou déjà utilisée' }, 404)
  }
  const { data: caller } = await admin.from('profiles').select('family_id').eq('id', callerId).maybeSingle()
  if (!caller || caller.family_id !== invitation.family_id) {
    return json({ error: 'Interdit' }, 403)
  }
  // Le lien doit contenir le token de l'invitation (anti-usurpation)
  if (!body.link.includes(invitation.token)) return json({ error: 'Lien invalide' }, 400)

  const familyName = (invitation as unknown as { families: { name: string } | null }).families?.name ?? 'ta famille'
  const to = invitation.email
  const link = body.link

  // 4. Envoyer via Resend
  const resendKey = Deno.env.get('RESEND_API_KEY')
  if (!resendKey) return json({ error: 'E-mail non configuré (RESEND_API_KEY manquante)' }, 503)
  const from = Deno.env.get('SIVIA_FROM_EMAIL') ?? 'Sivia <onboarding@resend.dev>'

  const subject = `Tu es invité·e dans le carnet « ${familyName} » sur Sivia`
  const html = `<!doctype html>
<html lang="fr"><body style="font-family:Georgia,serif;background:#faf5ea;color:#2a211b;padding:24px">
  <div style="max-width:480px;margin:auto;background:#fffdf8;border-radius:16px;padding:28px;border:1px solid rgba(63,44,26,.12)">
    <p style="font-size:20px;margin:0 0 12px">🍞 <strong>Sivia</strong></p>
    <p style="font-size:17px;line-height:1.5">Tu es invité·e à rejoindre le carnet de recettes de <strong>${escapeHtml(familyName)}</strong>.</p>
    <p style="font-size:15px;line-height:1.5;color:#6b5d4f">Clique sur le lien ci-dessous pour créer ton compte et retrouver les recettes, anecdotes et photos de la famille :</p>
    <p style="margin:20px 0"><a href="${escapeHtml(link)}" style="background:#c93a2b;color:#fff;text-decoration:none;padding:14px 22px;border-radius:999px;font-weight:bold;font-size:16px;display:inline-block">Rejoindre le carnet</a></p>
    <p style="font-size:13px;color:#6b5d4f;word-break:break-all">Si le bouton ne marche pas : ${escapeHtml(link)}</p>
    <p style="font-size:13px;color:#6b5d4f">Le lien expire dans 30 jours. — Sivia, le savoir qui se transmet en cuisine.</p>
  </div>
</body></html>`

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to, subject, html }),
  })
  if (!res.ok) {
    const detail = await res.text()
    console.error('Resend:', res.status, detail)
    return json({ error: "L'e-mail n'a pas pu être envoyé" }, 502)
  }
  return json({ ok: true })
})
