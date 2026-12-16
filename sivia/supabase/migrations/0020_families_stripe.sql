-- ============================================================
-- Sivia — lien Stripe persistant sur la famille.
-- Les Payment Links ne copient PAS client_reference_id dans les
-- metadata de l'abonnement : la source de vérité côté app est la
-- session checkout (client_reference_id = id de la famille).
-- On persiste donc customer/subscription Stripe sur la ligne families
-- au moment du paiement (webhook), pour que le portail client et
-- l'annulation retrouvent la famille sans recherche fragile.
-- ============================================================

alter table public.families
  add column if not exists stripe_customer_id text,
  add column if not exists stripe_subscription_id text;

create index if not exists families_stripe_customer_idx
  on public.families (stripe_customer_id);
