#!/usr/bin/env bash
# ============================================================================
# Sivia — opérations Supabase en UNE commande (zéro erreur de syntaxe).
# À lancer depuis le dossier sivia/ du dépôt :
#   ./scripts/supabase-ops.sh
# Prérequis : supabase CLI connecté (supabase login) et lié au projet.
# Les secrets sont lus depuis l'env ou un fichier .env.ops (git-ignoré) :
#   STRIPE_SECRET_KEY=sk_...
#   STRIPE_WEBHOOK_SECRET=whsec_...   (fourni par scripts/stripe-config.mjs)
#   RESEND_API_KEY=re_...
#   SIVIA_FROM_EMAIL="Sivia <onboarding@resend.dev>"
# ============================================================================
set -euo pipefail
cd "$(dirname "$0")/.."
REF="${SUPABASE_REF:-dnpjbvjonwrovyqjrmnw}"

[ -f .env.ops ] && set -a && source .env.ops && set +a

echo "==> Lien projet $REF"
supabase link --project-ref "$REF" 2>/dev/null || true

echo "==> Secrets (posés seulement s'ils sont définis)"
[ -n "${STRIPE_SECRET_KEY:-}" ] && supabase secrets set STRIPE_SECRET_KEY="$STRIPE_SECRET_KEY" --remote="$REF" >/dev/null && echo "  ✓ STRIPE_SECRET_KEY"
[ -n "${STRIPE_WEBHOOK_SECRET:-}" ] && supabase secrets set STRIPE_WEBHOOK_SECRET="$STRIPE_WEBHOOK_SECRET" --remote="$REF" >/dev/null && echo "  ✓ STRIPE_WEBHOOK_SECRET"
[ -n "${RESEND_API_KEY:-}" ] && supabase secrets set RESEND_API_KEY="$RESEND_API_KEY" --remote="$REF" >/dev/null && echo "  ✓ RESEND_API_KEY"
[ -n "${SIVIA_FROM_EMAIL:-}" ] && supabase secrets set SIVIA_FROM_EMAIL="$SIVIA_FROM_EMAIL" --remote="$REF" >/dev/null && echo "  ✓ SIVIA_FROM_EMAIL"
supabase secrets list --remote="$REF"

echo "==> Déploiement des fonctions edge (auto sinon via GitHub Actions)"
supabase functions deploy --remote="$REF" --no-verify-jwt --yes
supabase functions list --remote="$REF"

echo "==> Migrations SQL : à appliquer dans le SQL Editor si pas déjà fait :"
echo "    https://supabase.com/dashboard/project/$REF/sql"
echo "    → copier-coller supabase/migrations/0018_admin_panel.sql (idempotente)"
echo "==> Admin : update public.profiles set is_admin=true where id='<uid>';"
echo "✅ Ops terminées"
