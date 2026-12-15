import { useEffect, useState } from 'react'
import { ShieldCheck, ShieldOff, UserMinus } from 'lucide-react'
import { usePageTitle } from '@/lib/usePageTitle'
import { Spinner } from '@/components/ui/Spinner'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatDate } from '@/lib/format'
import { useAuth } from '@/context/AuthContext'
import {
  fetchAdminMembers,
  adminSetAdmin,
  adminRemoveMemberFromFamily,
  type AdminMemberRow,
} from '@/services/admin'

export function AdminMembersPage() {
  usePageTitle('Arrière-cuisine — membres')
  const { profile: currentProfile } = useAuth()
  const [members, setMembers] = useState<AdminMemberRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmAdmin, setConfirmAdmin] = useState<AdminMemberRow | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<AdminMemberRow | null>(null)

  async function load() {
    setLoading(true)
    const { data, error: err } = await fetchAdminMembers()
    setError(err)
    setMembers(data)
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  async function onToggleAdmin() {
    if (!confirmAdmin) return
    const { error: err } = await adminSetAdmin(confirmAdmin.id, confirmAdmin.display_name, !confirmAdmin.is_admin)
    setError(err)
    setConfirmAdmin(null)
    if (!err) {
      setMembers((prev) => prev.map((m) => (m.id === confirmAdmin.id ? { ...m, is_admin: !m.is_admin } : m)))
    }
  }

  async function onRemove() {
    if (!confirmRemove) return
    const { error: err } = await adminRemoveMemberFromFamily(confirmRemove.id, confirmRemove.display_name)
    setError(err)
    setConfirmRemove(null)
    if (!err) {
      setMembers((prev) => prev.map((m) => (m.id === confirmRemove.id ? { ...m, family_id: null, family_name: null } : m)))
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="kicker !text-vert mb-1">Comptes</p>
        <h1 className="font-serif text-3xl font-semibold">Membres ({members.length})</h1>
      </div>

      {error && (
        <div className="admin-card p-4 border-tomate/50" role="alert">
          <p className="text-tomate font-semibold">{error}</p>
        </div>
      )}

      {loading ? (
        <Spinner label="On dénombre la famille élargie…" />
      ) : members.length === 0 ? (
        <p className="text-encre-doux">Aucun membre.</p>
      ) : (
        <ul className="space-y-2">
          {members.map((m, i) => {
            const isSelf = m.id === currentProfile?.id
            return (
              <li key={m.id} className="admin-card card-hover px-4 py-3 anim-pop" style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold truncate">
                      {m.display_name}
                      {m.is_admin && (
                        <span className="ml-2 text-xs font-bold text-encre-doux border border-encre-doux/40 rounded-full px-2 py-0.5">admin</span>
                      )}
                      {isSelf && <span className="ml-2 text-xs text-encre-doux/80">(toi)</span>}
                    </p>
                    <p className="text-sm text-encre-doux truncate">
                      {m.family_name ?? 'Sans famille'}
                      {m.family_role ? ` · ${m.family_role}` : ''} · inscrit le {formatDate(m.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {confirmAdmin?.id === m.id ? (
                      <ConfirmDialog
                        title={m.is_admin ? 'Retirer le rôle admin ?' : 'Nommer admin ?'}
                        confirmLabel="Oui"
                        onConfirm={onToggleAdmin}
                        onCancel={() => setConfirmAdmin(null)}
                      />
                    ) : (
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => setConfirmAdmin(m)}
                        aria-label={m.is_admin ? `Retirer le rôle admin à ${m.display_name}` : `Nommer ${m.display_name} admin`}
                        title={isSelf ? 'Tu ne peux pas modifier ton propre rôle' : undefined}
                        className="hit-44 min-h-11 min-w-11 rounded-full inline-flex items-center justify-center text-encre-doux hover:text-encre hover:bg-vert-clair disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        {m.is_admin ? <ShieldOff size={18} aria-hidden="true" /> : <ShieldCheck size={18} aria-hidden="true" />}
                      </button>
                    )}
                    {confirmRemove?.id === m.id ? (
                      <ConfirmDialog
                        title="Retirer de la famille ?"
                        confirmLabel="Oui"
                        onConfirm={onRemove}
                        onCancel={() => setConfirmRemove(null)}
                      />
                    ) : (
                      <button
                        type="button"
                        disabled={!m.family_id}
                        onClick={() => setConfirmRemove(m)}
                        aria-label={`Retirer ${m.display_name} de sa famille`}
                        className="hit-44 min-h-11 min-w-11 rounded-full inline-flex items-center justify-center text-encre-doux hover:text-tomate hover:bg-vert-clair disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <UserMinus size={18} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
