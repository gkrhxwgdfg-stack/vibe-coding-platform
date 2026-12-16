import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Users, BookOpen, MessagesSquare, Heart, Mail, ShieldCheck, ArrowRight } from 'lucide-react'
import { usePageTitle } from '@/lib/usePageTitle'
import { Spinner } from '@/components/ui/Spinner'
import { ADMIN_ROUTE } from '@/lib/paths'
import { formatRelative } from '@/lib/format'
import { categoryMeta } from '@/lib/constants'
import {
  fetchAdminStats,
  fetchAdminRecipes,
  fetchAdminComments,
  type AdminStats,
  type AdminRecipeRow,
  type AdminCommentRow,
} from '@/services/admin'

const statDefs = (stats: AdminStats) => [
  { label: 'Familles', value: stats.families, icon: Users },
  { label: 'Membres', value: stats.members, icon: Users },
  { label: 'Recettes', value: stats.recipes, icon: BookOpen },
  { label: 'Commentaires', value: stats.comments, icon: MessagesSquare },
  { label: 'Favoris', value: stats.favorites, icon: Heart },
  { label: 'Invitations en attente', value: stats.pendingInvitations, icon: Mail },
  { label: 'Administrateurs', value: stats.admins, icon: ShieldCheck },
]

export function AdminDashboardPage() {
  usePageTitle('Arrière-cuisine — tableau de bord')
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [recipes, setRecipes] = useState<AdminRecipeRow[]>([])
  const [comments, setComments] = useState<AdminCommentRow[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true
    async function load() {
      const [statsRes, recipesRes, commentsRes] = await Promise.all([
        fetchAdminStats(),
        fetchAdminRecipes(),
        fetchAdminComments(),
      ])
      if (!mounted) return
      if (statsRes.error || recipesRes.error || commentsRes.error) {
        setError(statsRes.error ?? recipesRes.error ?? commentsRes.error)
      } else {
        setStats(statsRes.data)
        setRecipes(recipesRes.data.slice(0, 5))
        setComments(commentsRes.data.slice(0, 5))
      }
      setLoading(false)
    }
    load()
    return () => {
      mounted = false
    }
  }, [])

  if (loading) return <Spinner label="On ouvre l'arrière-cuisine…" />
  if (error || !stats) {
    return (
      <div className="admin-card p-6 text-center" role="alert">
        <p className="font-serif italic text-2xl text-tomate mb-2">{error ?? 'Une erreur est survenue.'}</p>
        <p className="text-encre-doux">Vérifie que ton profil a bien le rôle administrateur (is_admin).</p>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="kicker !text-encre-doux mb-1">Contrôle total</p>
        <h1 className="font-serif text-3xl font-semibold">Tableau de bord</h1>
      </div>

      <section aria-label="Chiffres clés" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {statDefs(stats).map(({ label, value, icon: Icon }) => (
          <div key={label} className="admin-card card-hover p-4 anim-pop">
            <Icon size={20} className="text-encre-doux mb-2" aria-hidden="true" />
            <p className="font-serif text-3xl font-semibold">{value}</p>
            <p className="text-sm text-encre-doux">{label}</p>
          </div>
        ))}
      </section>

      <section aria-label="Dernières recettes publiées">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-serif text-2xl font-semibold">Dernières recettes</h2>
          <Link to={`${ADMIN_ROUTE}/recettes`} className="inline-flex items-center gap-1 text-sm font-bold text-encre hover:text-encre">
            Tout voir <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        {recipes.length === 0 ? (
          <p className="text-encre-doux">Aucune recette pour l'instant.</p>
        ) : (
          <ul className="space-y-2">
            {recipes.map((r) => (
              <li key={r.id} className="admin-card px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold truncate">{r.title}</p>
                  <p className="text-sm text-encre-doux truncate">
                    {categoryMeta(r.category).label} · {r.author_name ?? 'Auteur inconnu'} · {r.family_name ?? 'Famille inconnue'}
                  </p>
                </div>
                <span className="text-sm text-encre-doux/70 shrink-0">{formatRelative(r.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Derniers commentaires">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-serif text-2xl font-semibold">Derniers commentaires</h2>
          <Link to={`${ADMIN_ROUTE}/commentaires`} className="inline-flex items-center gap-1 text-sm font-bold text-encre hover:text-encre">
            Tout voir <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        {comments.length === 0 ? (
          <p className="text-encre-doux">Aucun commentaire pour l'instant.</p>
        ) : (
          <ul className="space-y-2">
            {comments.map((c) => (
              <li key={c.id} className="admin-card px-4 py-3">
                <p className="text-sm text-encre-doux mb-1">
                  {c.author_name ?? 'Auteur inconnu'}
                  {c.recipe_title ? ` sur « ${c.recipe_title} »` : ' (planche familiale)'} · {formatRelative(c.created_at)}
                </p>
                <p className="truncate">{c.body ?? (c.photo_url ? '[photo]' : '')}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
