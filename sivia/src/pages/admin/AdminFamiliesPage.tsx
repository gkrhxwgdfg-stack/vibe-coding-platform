import { useEffect, useState } from 'react'
import { ChevronDown, Trash2, UserMinus } from 'lucide-react'
import { usePageTitle } from '@/lib/usePageTitle'
import { Spinner } from '@/components/ui/Spinner'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatDate } from '@/lib/format'
import {
  fetchAdminFamilies,
  fetchFamilyMembers,
  adminDeleteFamily,
  adminRemoveMemberFromFamily,
  type AdminFamilyRow,
} from '@/services/admin'
import type { Profile } from '@/lib/types'

export function AdminFamiliesPage() {
  usePageTitle('Arrière-cuisine — familles')
  const [families, setFamilies] = useState<AdminFamilyRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [membersByFamily, setMembersByFamily] = useState<Record<string, Profile[]>>({})
  const [confirmFamily, setConfirmFamily] = useState<AdminFamilyRow | null>(null)
  const [confirmMember, setConfirmMember] = useState<{ familyId: string; member: Profile } | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    const { data, error: err } = await fetchAdminFamilies()
    setError(err)
    setFamilies(data)
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  async function toggleExpand(family: AdminFamilyRow) {
    const next = expanded === family.id ? null : family.id
    setExpanded(next)
    if (next && !membersByFamily[next]) {
      const { data } = await fetchFamilyMembers(next)
      setMembersByFamily((prev) => ({ ...prev, [next]: data }))
    }
  }

  async function onDeleteFamily() {
    if (!confirmFamily) return
    const { error: err } = await adminDeleteFamily(confirmFamily.id, confirmFamily.name)
    setActionError(err)
    setConfirmFamily(null)
    if (!err) {
      setFamilies((prev) => prev.filter((f) => f.id !== confirmFamily.id))
      setExpanded(null)
    }
  }

  async function onRemoveMember() {
    if (!confirmMember) return
    const { error: err } = await adminRemoveMemberFromFamily(confirmMember.member.id, confirmMember.member.display_name)
    setActionError(err)
    setConfirmMember(null)
    if (!err) {
      setMembersByFamily((prev) => ({
        ...prev,
        [confirmMember.familyId]: (prev[confirmMember.familyId] ?? []).filter((m) => m.id !== confirmMember.member.id),
      }))
      setFamilies((prev) =>
        prev.map((f) => (f.id === confirmMember.familyId ? { ...f, members_count: Math.max(0, f.members_count - 1) } : f)),
      )
    }
  }

  if (loading) return <Spinner label="On liste les familles…" />

  return (
    <div className="space-y-6">
      <div>
        <p className="kicker !text-vert mb-1">Groupes</p>
        <h1 className="font-serif text-3xl font-semibold">Familles ({families.length})</h1>
      </div>

      {error && (
        <div className="admin-card p-4 border-tomate/50" role="alert">
          <p className="text-tomate font-semibold">{error}</p>
        </div>
      )}
      {actionError && (
        <div className="admin-card p-4 border-tomate/50" role="alert">
          <p className="text-tomate font-semibold">{actionError}</p>
        </div>
      )}

      {families.length === 0 && !error && <p className="text-encre-doux">Aucune famille inscrite pour l'instant.</p>}

      <ul className="space-y-3">
        {families.map((f, i) => {
          const open = expanded === f.id
          return (
            <li key={f.id} className="admin-card card-hover p-4 anim-pop" style={{ animationDelay: `${i * 40}ms` }}>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => toggleExpand(f)}
                  aria-expanded={open}
                  className="flex items-center gap-2 min-h-11 text-left min-w-0"
                >
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className={open ? 'rotate-180 transition-transform' : 'transition-transform'}
                  />
                  <span className="min-w-0">
                    <span className="block font-serif text-xl font-semibold truncate">{f.name}</span>
                    <span className="block text-sm text-encre-doux">
                      {f.members_count} membre{f.members_count > 1 ? 's' : ''} · {f.recipes_count} recette
                      {f.recipes_count > 1 ? 's' : ''}
                      {f.pending_invitations_count > 0 && ` · ${f.pending_invitations_count} invitation(s) en attente`}
                      {' '}· créée le {formatDate(f.created_at)}
                    </span>
                  </span>
                </button>
                {confirmFamily?.id === f.id ? (
                  <ConfirmDialog
                    title="Supprimer la famille ?"
                    message="Toutes ses recettes, commentaires et photos seront supprimés."
                    confirmLabel="Oui, supprimer"
                    onConfirm={onDeleteFamily}
                    onCancel={() => setConfirmFamily(null)}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmFamily(f)}
                    aria-label={`Supprimer la famille ${f.name}`}
                    className="hit-44 shrink-0 min-h-11 min-w-11 rounded-full inline-flex items-center justify-center text-encre-doux hover:text-tomate hover:bg-vert-clair"
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                )}
              </div>

              {open && (
                <div className="mt-3 pt-3 border-t border-encre-doux/20">
                  <h3 className="text-sm font-bold text-encre-doux mb-2">Membres de la famille</h3>
                  {(membersByFamily[f.id] ?? []).length === 0 ? (
                    <p className="text-sm text-encre-doux/80">Chargement ou aucun membre…</p>
                  ) : (
                    <ul className="space-y-2">
                      {(membersByFamily[f.id] ?? []).map((m) => (
                        <li key={m.id} className="flex items-center justify-between gap-3">
                          <span className="min-w-0">
                            <span className="block font-semibold truncate">
                              {m.display_name}
                              {m.is_admin && <span className="ml-2 text-xs font-bold text-encre-doux border border-encre-doux/40 rounded-full px-2 py-0.5">admin</span>}
                            </span>
                            {m.family_role && <span className="block text-sm text-encre-doux truncate">{m.family_role}</span>}
                          </span>
                          {confirmMember?.member.id === m.id ? (
                            <ConfirmDialog
                              title="Retirer ?"
                              confirmLabel="Oui"
                              onConfirm={onRemoveMember}
                              onCancel={() => setConfirmMember(null)}
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmMember({ familyId: f.id, member: m })}
                              aria-label={`Retirer ${m.display_name} de la famille ${f.name}`}
                              className="hit-44 shrink-0 min-h-11 min-w-11 rounded-full inline-flex items-center justify-center text-encre-doux hover:text-tomate hover:bg-vert-clair"
                            >
                              <UserMinus size={18} aria-hidden="true" />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
