import { supabase } from '@/lib/supabase'
import { friendlyError } from '@/lib/copy'
import type { AdminAuditEntry, Profile, Recipe, RecipeComment, Family } from '@/lib/types'

/**
 * Logique métier du panneau d'administration ("l'arrière-cuisine").
 * Toutes les lectures/écritures passent par la RLS : les policies
 * "*_admin" n'ouvrent l'accès global qu'aux profils is_admin = true.
 * Chaque action de modération est inscrite dans admin_audit_log.
 * Garde les vues légères : aucun appel Supabase directement dans les pages.
 */

export interface AdminStats {
  families: number
  members: number
  recipes: number
  comments: number
  favorites: number
  pendingInvitations: number
  admins: number
}

export interface AdminFamilyRow extends Family {
  members_count: number
  recipes_count: number
  pending_invitations_count: number
}

export interface AdminRecipeRow extends Recipe {
  author_name: string | null
  family_name: string | null
}

export interface AdminCommentRow extends RecipeComment {
  author_name: string | null
  recipe_title: string | null
}

async function countOf(
  table: 'families' | 'profiles' | 'recipes' | 'recipe_comments' | 'favorites' | 'invitations',
  extra?: { column: string; value: string | boolean },
): Promise<number> {
  let query = supabase.from(table).select('id', { count: 'exact', head: true })
  if (extra) query = query.eq(extra.column, extra.value)
  const { count } = await query
  return count ?? 0
}

/** Chiffres clés du tableau de bord */
export async function fetchAdminStats(): Promise<{ data: AdminStats | null; error: string | null }> {
  const [families, members, recipes, comments, favorites, pendingInvitations, admins] = await Promise.all([
    countOf('families'),
    countOf('profiles'),
    countOf('recipes'),
    countOf('recipe_comments'),
    countOf('favorites'),
    countOf('invitations', { column: 'status', value: 'pending' }),
    countOf('profiles', { column: 'is_admin', value: true }),
  ])
  return {
    data: { families, members, recipes, comments, favorites, pendingInvitations, admins },
    error: null,
  }
}

/** Toutes les familles, avec compteurs (membres, recettes, invitations en attente) */
export async function fetchAdminFamilies(): Promise<{ data: AdminFamilyRow[]; error: string | null }> {
  const { data, error } = await supabase
    .from('families')
    .select('*, members:profiles(count), recipes:recipes(count)')
    .order('created_at', { ascending: false })
  if (error) return { data: [], error: friendlyError(error.message) }

  const families = (data ?? []) as unknown as (Family & {
    members: { count: number }[]
    recipes: { count: number }[]
  })[]

  // Compteur d'invitations en attente par famille (les "pending" doivent être exactes)
  const rows: AdminFamilyRow[] = []
  for (const f of families) {
    const { count: pendingCount } = await supabase
      .from('invitations')
      .select('id', { count: 'exact', head: true })
      .eq('family_id', f.id)
      .eq('status', 'pending')
    rows.push({
      ...f,
      members_count: f.members?.[0]?.count ?? 0,
      recipes_count: f.recipes?.[0]?.count ?? 0,
      pending_invitations_count: pendingCount ?? 0,
    })
  }
  return { data: rows, error: null }
}

/** Membres d'une famille (pour le détail admin) */
export async function fetchFamilyMembers(familyId: string): Promise<{ data: Profile[]; error: string | null }> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('family_id', familyId)
    .order('display_name')
  if (error) return { data: [], error: friendlyError(error.message) }
  return { data: (data ?? []) as Profile[], error: null }
}

/** Toutes les recettes (filtrable par famille), avec auteur et famille */
export async function fetchAdminRecipes(familyId?: string): Promise<{ data: AdminRecipeRow[]; error: string | null }> {
  let query = supabase
    .from('recipes')
    .select('*, author:profiles!author_id(display_name), family:families!family_id(name)')
    .order('created_at', { ascending: false })
    .limit(200)
  if (familyId) query = query.eq('family_id', familyId)
  const { data, error } = await query
  if (error) return { data: [], error: friendlyError(error.message) }
  const rows = ((data ?? []) as unknown as (Recipe & {
    author: { display_name: string } | null
    family: { name: string } | null
  })[]).map((r) => ({
    ...r,
    author_name: r.author?.display_name ?? null,
    family_name: r.family?.name ?? null,
  }))
  return { data: rows, error: null }
}

/** Tous les commentaires (modération), avec auteur et recette visée */
export async function fetchAdminComments(): Promise<{ data: AdminCommentRow[]; error: string | null }> {
  const { data, error } = await supabase
    .from('recipe_comments')
    .select('*, author:profiles!author_id(display_name), recipe:recipes!recipe_id(title)')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return { data: [], error: friendlyError(error.message) }
  const rows = ((data ?? []) as unknown as (RecipeComment & {
    author: { display_name: string } | null
    recipe: { title: string } | null
  })[]).map((c) => ({
    ...c,
    author_name: c.author?.display_name ?? null,
    recipe_title: c.recipe?.title ?? null,
  }))
  return { data: rows, error: null }
}

export interface AdminMemberRow extends Profile {
  family_name: string | null
}

/** Tous les profils (gestion des membres et des admins) */
export async function fetchAdminMembers(): Promise<{ data: AdminMemberRow[]; error: string | null }> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*, family:families!family_id(name)')
    .order('created_at', { ascending: false })
    .limit(300)
  if (error) return { data: [], error: friendlyError(error.message) }
  const rows = ((data ?? []) as unknown as (Profile & { family: { name: string } | null })[]).map((p) => ({
    ...p,
    family_name: p.family?.name ?? null,
  }))
  return { data: rows, error: null }
}

export interface AdminAuditRow extends AdminAuditEntry {
  admin_name: string | null
}

/** Journal d'audit (actions admin, plus récentes d'abord) */
export async function fetchAuditLog(): Promise<{ data: AdminAuditRow[]; error: string | null }> {
  const { data, error } = await supabase
    .from('admin_audit_log')
    .select('*, admin:profiles!admin_id(display_name)')
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return { data: [], error: friendlyError(error.message) }
  const rows = ((data ?? []) as unknown as (AdminAuditEntry & {
    admin: { display_name: string } | null
  })[]).map((e) => ({ ...e, admin_name: e.admin?.display_name ?? null }))
  return { data: rows, error: null }
}

// ---------- Actions de modération (chaque action est journalisée) ----------

async function audit(action: string, targetType: string, targetId: string | null, detail: string | null) {
  const { data: userData } = await supabase.auth.getUser()
  const adminId = userData.user?.id
  if (!adminId) return
  await supabase.from('admin_audit_log').insert({
    admin_id: adminId,
    action,
    target_type: targetType,
    target_id: targetId,
    detail,
  })
}

export async function adminDeleteRecipe(recipeId: string, title: string) {
  const { error } = await supabase.from('recipes').delete().eq('id', recipeId)
  if (error) return { error: friendlyError(error.message) }
  await audit('suppression_recette', 'recipes', recipeId, title)
  return { error: null }
}

export async function adminDeleteComment(commentId: string) {
  const { error } = await supabase.from('recipe_comments').delete().eq('id', commentId)
  if (error) return { error: friendlyError(error.message) }
  await audit('suppression_commentaire', 'recipe_comments', commentId, null)
  return { error: null }
}

export async function adminDeleteFamily(familyId: string, name: string) {
  const { error } = await supabase.from('families').delete().eq('id', familyId)
  if (error) return { error: friendlyError(error.message) }
  await audit('suppression_famille', 'families', familyId, name)
  return { error: null }
}

export async function adminRemoveMemberFromFamily(profileId: string, displayName: string) {
  const { error } = await supabase.from('profiles').update({ family_id: null }).eq('id', profileId)
  if (error) return { error: friendlyError(error.message) }
  await audit('retrait_famille', 'profiles', profileId, displayName)
  return { error: null }
}

export async function adminSetAdmin(profileId: string, displayName: string, value: boolean) {
  const { error } = await supabase.from('profiles').update({ is_admin: value }).eq('id', profileId)
  if (error) return { error: friendlyError(error.message) }
  await audit(value ? 'nomination_admin' : 'retrait_admin', 'profiles', profileId, displayName)
  return { error: null }
}
