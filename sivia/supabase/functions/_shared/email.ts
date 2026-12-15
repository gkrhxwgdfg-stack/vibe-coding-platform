// ============================================================================
// Sivia — envoi d'e-mails transactionnels via Resend (partagé entre fonctions).
//
// Secrets (une seule fois) :
//   supabase secrets set RESEND_API_KEY=re_... --project-ref <ref>
//   supabase secrets set SIVIA_FROM_EMAIL="Sivia <onboarding@resend.dev>" --project-ref <ref>
//   (en production : domaine vérifié sur Resend + adresse du domaine, ex.
//    no-reply@sivia.gtbandco.fr — voir README > E-mails)
// ============================================================================

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

function wrapHtml(body: string): string {
  return `<!doctype html>
<html lang="fr"><body style="font-family:Georgia,serif;background:#faf5ea;color:#2a211b;padding:24px">
  <div style="max-width:480px;margin:auto;background:#fffdf8;border-radius:16px;padding:28px;border:1px solid rgba(63,44,26,.12)">
    <p style="font-size:20px;margin:0 0 12px">🍞 <strong>Sivia</strong></p>
    ${body}
    <p style="font-size:13px;color:#6b5d4f;margin-top:24px">— Sivia, le savoir qui se transmet en cuisine.</p>
  </div>
</body></html>`
}

/** Envoie un e-mail via Resend. Retourne true si accepté (200), false sinon.
 *  Ne jette jamais : un e-mail en échec ne doit pas casser le traitement métier. */
export async function sendEmail(to: string, subject: string, bodyHtml: string): Promise<boolean> {
  const key = Deno.env.get('RESEND_API_KEY')
  if (!key) {
    console.error('sendEmail: RESEND_API_KEY manquante')
    return false
  }
  const from = Deno.env.get('SIVIA_FROM_EMAIL') ?? 'Sivia <onboarding@resend.dev>'
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, html: wrapHtml(bodyHtml) }),
    })
    if (!res.ok) {
      console.error('sendEmail: Resend', res.status, await res.text())
      return false
    }
    return true
  } catch (err) {
    console.error('sendEmail: erreur réseau', err)
    return false
  }
}
