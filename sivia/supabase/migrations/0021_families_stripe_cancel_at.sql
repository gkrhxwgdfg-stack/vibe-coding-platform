-- ============================================================
-- Sivia — date d'annulation programmée (cancel_at_period_end Stripe).
-- Permet au front d'afficher « annulation programmée le … » et de ne
-- proposer que « Réactiver » (et non plus « Annuler » / portail)
-- quand la résiliation a été demandée via le portail Stripe.
-- Renseignée par le webhook (customer.subscription.updated/deleted).
-- ============================================================

alter table public.families
  add column if not exists stripe_cancel_at timestamptz;
