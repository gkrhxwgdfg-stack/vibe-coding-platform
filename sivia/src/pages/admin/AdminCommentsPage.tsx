import { useEffect, useState } from 'react'
import { Trash2, Image as ImageIcon } from 'lucide-react'
import { usePageTitle } from '@/lib/usePageTitle'
import { Spinner } from '@/components/ui/Spinner'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatDate } from '@/lib/format'
import { fetchAdminComments, adminDeleteComment, type AdminCommentRow } from '@/services/admin'

export function AdminCommentsPage() {
  usePageTitle('Arrière-cuisine — commentaires')
  const [comments, setComments] = useState<AdminCommentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    const { data, error: err } = await fetchAdminComments()
    setError(err)
    setComments(data)
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  async function onDelete() {
    if (!confirmId) return
    const { error: err } = await adminDeleteComment(confirmId)
    setError(err)
    setConfirmId(null)
    if (!err) setComments((prev) => prev.filter((c) => c.id !== confirmId))
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="kicker !text-encre-doux mb-1">Modération (DSA, art. 16)</p>
        <h1 className="font-serif text-3xl font-semibold">Commentaires ({comments.length})</h1>
      </div>

      {error && (
        <div className="admin-card p-4 border-tomate/50" role="alert">
          <p className="text-tomate font-semibold">{error}</p>
        </div>
      )}

      {loading ? (
        <Spinner label="On lit les fils de vie…" />
      ) : comments.length === 0 ? (
        <p className="text-encre-doux">Aucun commentaire pour l'instant.</p>
      ) : (
        <ul className="space-y-2">
          {comments.map((c, i) => (
            <li key={c.id} className="admin-card card-hover p-4 anim-pop" style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-encre-doux mb-1">
                    {c.author_name ?? 'Auteur inconnu'}
                    {c.recipe_title ? ` sur « ${c.recipe_title} »` : ' (planche familiale)'} · {formatDate(c.created_at)}
                  </p>
                  <p className="break-words">{c.body ?? ''}</p>
                  {c.photo_url && (
                    <p className="mt-1 inline-flex items-center gap-1 text-sm text-encre-doux">
                      <ImageIcon size={14} aria-hidden="true" /> photo jointe
                    </p>
                  )}
                </div>
                {confirmId === c.id ? (
                  <ConfirmDialog
                    title="Supprimer ?"
                    confirmLabel="Oui, supprimer"
                    onConfirm={onDelete}
                    onCancel={() => setConfirmId(null)}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmId(c.id)}
                    aria-label="Supprimer ce commentaire"
                    className="hit-44 shrink-0 min-h-11 min-w-11 rounded-full inline-flex items-center justify-center text-encre-doux hover:text-tomate hover:bg-encre/5"
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
