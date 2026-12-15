-- ============================================================
-- Sivia — unification de l'essai gratuit à 7 jours (comme l'essai Stripe).
-- Avant : le guard accordait 1 mois pendant que l'UI disait « 2 semaines ».
-- ============================================================

create or replace function public.guard_family_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  caller_role text := 'service_role';
begin
  begin
    caller_role := coalesce(auth.jwt() ->> 'role', 'service_role');
  exception when others then
    caller_role := 'service_role';
  end;

  if caller_role in ('service_role', 'supabase_admin') then
    return new;
  end if;

  if new.plan is distinct from old.plan
     or new.plan_started_at is distinct from old.plan_started_at
     or new.plan_expires_at is distinct from old.plan_expires_at
     or new.plan_source is distinct from old.plan_source
  then
    if new.plan = 'essai' and old.plan in ('gratuit', 'expire')
       and new.plan_started_at is not distinct from old.plan_started_at
       and new.plan_expires_at is not distinct from old.plan_expires_at
       and new.plan_source is not distinct from old.plan_source
    then
      -- Essai de 7 jours, sans carte (aligné sur l'essai du Payment Link Stripe)
      new.plan_started_at := now();
      new.plan_expires_at := now() + interval '7 days';
      new.plan_source := 'essai';
      return new;
    end if;
    raise exception
      'Sivia Famille : l''activation payante passe par le paiement, pas par l''application.';
  end if;

  return new;
end;
$$;
