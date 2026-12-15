-- ============================================================
-- Sivia — panneau d'administration (migration 0018)
--
-- Objectif : un contrôle total pour l'exploitant, sans jamais
-- affaiblir l'isolation entre familles :
--   1. profiles.is_admin : rôle administrateur (défaut false),
--      attribuable UNIQUEMENT par un admin existant (la policy
--      "profiles_update_self" est durcie pour empêcher toute
--      auto-promotion).
--   2. public.is_admin() : helper security definer.
--   3. Policies "*_admin" : l'admin voit et modère TOUTES les
--      données (lecture globale, suppression pour modération).
--   4. admin_audit_log : journal immuable des actions admin
--      (qui a fait quoi, quand) — lisible/inscriptible par les
--      seuls admins.
--   5. Storage : l'admin liste et supprime les photos.
--
-- Migration IDEMPOTENTE : chaque policy est précédée de
-- "drop policy if exists", la migration peut être réexécutée
-- sans erreur 42710 (utile après un run partiel).
-- ============================================================

-- ---------- 1. Colonne rôle admin ----------

alter table public.profiles
  add column if not exists is_admin boolean not null default false;

-- ---------- 2. Helper : l'utilisateur courant est-il admin ? ----------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.is_admin from public.profiles p where p.id = auth.uid()),
    false
  );
$$;

-- ---------- 3. Durcissement CRITIQUE : empêcher l'auto-promotion ----------
-- La policy "profiles_update_self" n'avait qu'un WITH CHECK sur l'id :
-- n'importe quel utilisateur pouvait s'écrire is_admin = true.
-- Désormais, la mise à jour de son propre profil doit conserver
-- la valeur stockée de is_admin (seul un admin peut la changer,
-- via la policy "profiles_update_admin" ci-dessous).

drop policy if exists "profiles_update_self" on public.profiles;
create policy "profiles_update_self"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and is_admin = public.is_admin());

-- ---------- 4. Policies admin (lecture globale + modération) ----------

-- families : lecture, renommage, suppression (modération)
drop policy if exists "families_select_admin" on public.families;
create policy "families_select_admin"
  on public.families for select to authenticated
  using (public.is_admin());
drop policy if exists "families_update_admin" on public.families;
create policy "families_update_admin"
  on public.families for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());
drop policy if exists "families_delete_admin" on public.families;
create policy "families_delete_admin"
  on public.families for delete to authenticated
  using (public.is_admin());

-- profiles : lecture globale, mise à jour (rôle, famille), pas de delete
-- (la suppression d'un compte passe par la fonction edge delete-account)
drop policy if exists "profiles_select_admin" on public.profiles;
create policy "profiles_select_admin"
  on public.profiles for select to authenticated
  using (public.is_admin());
drop policy if exists "profiles_update_admin" on public.profiles;
create policy "profiles_update_admin"
  on public.profiles for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- invitations : lecture + révocation
drop policy if exists "invitations_select_admin" on public.invitations;
create policy "invitations_select_admin"
  on public.invitations for select to authenticated
  using (public.is_admin());
drop policy if exists "invitations_delete_admin" on public.invitations;
create policy "invitations_delete_admin"
  on public.invitations for delete to authenticated
  using (public.is_admin());

-- recipes : lecture globale + suppression (modération)
drop policy if exists "recipes_select_admin" on public.recipes;
create policy "recipes_select_admin"
  on public.recipes for select to authenticated
  using (public.is_admin());
drop policy if exists "recipes_delete_admin" on public.recipes;
create policy "recipes_delete_admin"
  on public.recipes for delete to authenticated
  using (public.is_admin());

-- favorites : lecture + suppression
drop policy if exists "favorites_select_admin" on public.favorites;
create policy "favorites_select_admin"
  on public.favorites for select to authenticated
  using (public.is_admin());
drop policy if exists "favorites_delete_admin" on public.favorites;
create policy "favorites_delete_admin"
  on public.favorites for delete to authenticated
  using (public.is_admin());

-- recipe_comments : lecture + suppression (modération DSA)
drop policy if exists "recipe_comments_select_admin" on public.recipe_comments;
create policy "recipe_comments_select_admin"
  on public.recipe_comments for select to authenticated
  using (public.is_admin());
drop policy if exists "recipe_comments_delete_admin" on public.recipe_comments;
create policy "recipe_comments_delete_admin"
  on public.recipe_comments for delete to authenticated
  using (public.is_admin());

-- recipe_cooks : lecture + suppression
drop policy if exists "recipe_cooks_select_admin" on public.recipe_cooks;
create policy "recipe_cooks_select_admin"
  on public.recipe_cooks for select to authenticated
  using (public.is_admin());
drop policy if exists "recipe_cooks_delete_admin" on public.recipe_cooks;
create policy "recipe_cooks_delete_admin"
  on public.recipe_cooks for delete to authenticated
  using (public.is_admin());

-- family_members / family_events / family_generations / event_recipes :
-- lecture globale + suppression (modération)
drop policy if exists "family_members_select_admin" on public.family_members;
create policy "family_members_select_admin"
  on public.family_members for select to authenticated
  using (public.is_admin());
drop policy if exists "family_members_delete_admin" on public.family_members;
create policy "family_members_delete_admin"
  on public.family_members for delete to authenticated
  using (public.is_admin());

drop policy if exists "family_events_select_admin" on public.family_events;
create policy "family_events_select_admin"
  on public.family_events for select to authenticated
  using (public.is_admin());
drop policy if exists "family_events_delete_admin" on public.family_events;
create policy "family_events_delete_admin"
  on public.family_events for delete to authenticated
  using (public.is_admin());

drop policy if exists "family_generations_select_admin" on public.family_generations;
create policy "family_generations_select_admin"
  on public.family_generations for select to authenticated
  using (public.is_admin());
drop policy if exists "family_generations_delete_admin" on public.family_generations;
create policy "family_generations_delete_admin"
  on public.family_generations for delete to authenticated
  using (public.is_admin());

drop policy if exists "event_recipes_select_admin" on public.event_recipes;
create policy "event_recipes_select_admin"
  on public.event_recipes for select to authenticated
  using (public.is_admin());
drop policy if exists "event_recipes_delete_admin" on public.event_recipes;
create policy "event_recipes_delete_admin"
  on public.event_recipes for delete to authenticated
  using (public.is_admin());

-- family_waitlist : lecture globale
drop policy if exists "waitlist_select_admin" on public.family_waitlist;
create policy "waitlist_select_admin"
  on public.family_waitlist for select to authenticated
  using (public.is_admin());

-- ---------- 5. Journal d'audit des actions admin ----------

create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references auth.users (id) on delete cascade,
  action text not null check (char_length(action) <= 60),
  target_type text check (target_type is null or char_length(target_type) <= 40),
  target_id text check (target_id is null or char_length(target_id) <= 80),
  detail text check (detail is null or char_length(detail) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_log_admin_idx on public.admin_audit_log (admin_id, created_at desc);
create index if not exists admin_audit_log_created_idx on public.admin_audit_log (created_at desc);

alter table public.admin_audit_log enable row level security;

-- Seuls les admins lisent le journal…
drop policy if exists "audit_select_admin" on public.admin_audit_log;
create policy "audit_select_admin"
  on public.admin_audit_log for select to authenticated
  using (public.is_admin());

-- …et seuls les admins y inscrivent, en leur propre nom uniquement
-- (l'admin_id ne peut pas être falsifié : il doit valoir auth.uid()).
drop policy if exists "audit_insert_admin" on public.admin_audit_log;
create policy "audit_insert_admin"
  on public.admin_audit_log for insert to authenticated
  with check (public.is_admin() and admin_id = auth.uid());

-- Personne ne modifie ni ne supprime une ligne du journal :
-- aucune policy update/delete → immuable pour les clients.

-- ---------- 6. Storage : admin liste et supprime les photos ----------

drop policy if exists "photos_select_admin" on storage.objects;
create policy "photos_select_admin"
  on storage.objects for select to authenticated
  using (public.is_admin());

drop policy if exists "photos_delete_admin" on storage.objects;
create policy "photos_delete_admin"
  on storage.objects for delete to authenticated
  using (public.is_admin());
