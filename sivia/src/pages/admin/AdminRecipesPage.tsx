import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { usePageTitle } from '@/lib/usePageTitle'
import { Spinner } from '@/components/ui/Spinner'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { formatDate } from '@/lib/format'
import { categoryMeta } from '@/lib/constants'
import {
  fetchAdminRecipes,
  fetchAdminFamilies,
  adminDeleteRecipe,
  type AdminRecipeRow,
  type AdminFamilyRow,
} from '@/services/admin'

export function AdminRecipesPage() {
  usePageTitle('Arrière-cuisine — recettes')
  const [recipes, setRecipes] = useState<AdminRecipeRow[]>([])
  const [families, setFamilies] = useState<AdminFamilyRow[]>([])
  const [familyFilter, setFamilyFilter] = useState<string>('toutes')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  async function load(filter: string) {
    setLoading(true)
    const { data, error: err } = await fetchAdminRecipes(filter === 'toutes' ? undefined : filter)
    setError(err)
    setRecipes(data)
    setLoading(false)
  }

  useEffect(() => {
    load(familyFilter)
  }, [familyFilter])

  useEffect(() => {
    fetchAdminFamilies().then(({ data }) => setFamilies(data))
  }, [])

  async function onDelete() {
    const recipe = recipes.find((r) => r.id === confirmId)
    if (!recipe) return
    const { error: err } = await adminDeleteRecipe(recipe.id, recipe.title)
    setError(err)
    setConfirmId(null)
    if (!err) setRecipes((prev) => prev.filter((r) => r.id !== recipe.id))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="kicker !text-vert mb-1">Modération</p>
          <h1 className="font-serif text-3xl font-semibold">Recettes ({recipes.length})</h1>
        </div>
        <label className="flex flex-col gap-1 text-sm text-encre-doux">
          Filtrer par famille
          <select
            value={familyFilter}
            onChange={(e) => setFamilyFilter(e.target.value)}
            className="min-h-11 rounded-full bg-vert-clair border-2 border-encre-doux/30 px-4 text-encre font-bold"
          >
            <option value="toutes" className="text-encre">Toutes les familles</option>
            {families.map((f) => (
              <option key={f.id} value={f.id} className="text-encre">
                {f.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && (
        <div className="admin-card p-4 border-tomate/50" role="alert">
          <p className="text-tomate font-semibold">{error}</p>
        </div>
      )}

      {loading ? (
        <Spinner label="On parcourt le carnet…" />
      ) : recipes.length === 0 ? (
        <p className="text-encre-doux">Aucune recette dans ce filtre.</p>
      ) : (
        <ul className="space-y-2">
          {recipes.map((r, i) => (
            <li key={r.id} className="admin-card card-hover px-4 py-3 flex items-center justify-between gap-3 anim-pop" style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}>
              <div className="min-w-0">
                <p className="font-bold truncate">{r.title}</p>
                <p className="text-sm text-encre-doux truncate">
                  {categoryMeta(r.category).label} · {r.author_name ?? 'Auteur inconnu'} · {r.family_name ?? 'Famille inconnue'} · {formatDate(r.created_at)}
                  {r.is_sealed && ' · scellée'}
                </p>
              </div>
              {confirmId === r.id ? (
                <ConfirmDialog
                  title="Supprimer ?"
                  confirmLabel="Oui, supprimer"
                  onConfirm={onDelete}
                  onCancel={() => setConfirmId(null)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmId(r.id)}
                  aria-label={`Supprimer la recette ${r.title}`}
                  className="hit-44 shrink-0 min-h-11 min-w-11 rounded-full inline-flex items-center justify-center text-encre-doux hover:text-tomate hover:bg-vert-clair"
                >
                  <Trash2 size={18} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
