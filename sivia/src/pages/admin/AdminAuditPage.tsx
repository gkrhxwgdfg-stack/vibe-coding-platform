import { useEffect, useState } from 'react'
import { usePageTitle } from '@/lib/usePageTitle'
import { Spinner } from '@/components/ui/Spinner'
import { formatDate } from '@/lib/format'
import { fetchAuditLog, type AdminAuditRow } from '@/services/admin'

const ACTION_LABELS: Record<string, string> = {
  suppression_recette: 'Suppression d’une recette',
  suppression_commentaire: 'Suppression d’un commentaire',
  suppression_famille: 'Suppression d’une famille',
  retrait_famille: 'Retrait d’un membre de sa famille',
  nomination_admin: 'Nomination admin',
  retrait_admin: 'Retrait du rôle admin',
}

export function AdminAuditPage() {
  usePageTitle('Arrière-cuisine — journal')
  const [entries, setEntries] = useState<AdminAuditRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    fetchAuditLog().then(({ data, error: err }) => {
      if (!mounted) return
      setError(err)
      setEntries(data)
      setLoading(false)
    })
    return () => {
      mounted = false
    }
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <p className="kicker !text-encre-doux mb-1">Traçabilité</p>
        <h1 className="font-serif text-3xl font-semibold">Journal des actions admin</h1>
      </div>

      {error && (
        <div className="admin-card p-4 border-tomate/50" role="alert">
          <p className="text-tomate font-semibold">{error}</p>
        </div>
      )}

      {loading ? (
        <Spinner label="On relit le journal…" />
      ) : entries.length === 0 ? (
        <p className="text-encre-doux">Aucune action journalisée pour l'instant.</p>
      ) : (
        <ul className="space-y-2">
          {entries.map((e, i) => (
            <li key={e.id} className="admin-card px-4 py-3 anim-pop" style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
              <p className="font-bold">{ACTION_LABELS[e.action] ?? e.action}</p>
              <p className="text-sm text-encre-doux">
                par {e.admin_name ?? 'admin inconnu'} · {formatDate(e.created_at)}
                {e.detail ? ` · ${e.detail}` : ''}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
