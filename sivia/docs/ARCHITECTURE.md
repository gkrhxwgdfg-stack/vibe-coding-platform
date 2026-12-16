# Sivia — Architecture & conventions (référence rapide)

## Stack
- **Front** : React 19 + TypeScript + Vite 6 + Tailwind CSS 4 (`@theme` tokens dans `src/index.css`) + React Router 7.
- **Backend** : Supabase (auth email, PostgreSQL + RLS, stockage `recipe-photos`, fonctions edge Deno).
- **Paiement** : Stripe Payment Links + webhook + portail client (fonctions edge).
- **Déploiement** : GitHub Actions → GitHub Pages (primaire) + Vercel (secondaire) + fonctions Supabase.

## Arborescence
```
sivia/
├── index.html               # fonts (Fraunces + Inter), preconnexion Supabase
├── src/
│   ├── App.tsx              # routes (lazy) + gardes (RequireAuth / RequireAdmin)
│   ├── pages/               # une page = un fichier (auth/, admin/, legal/, …)
│   ├── components/          # ui/ (Button, Card…), layout/, recipes/, family/, monetisation/
│   ├── hooks/               # useRecipes, useFamily, useFamillePlan, useComments…
│   ├── services/            # appels Supabase + PDF/print (logique métier hors des vues)
│   ├── lib/                 # supabase client, types, constants, paths, utils, monetisation
│   ├── context/             # AuthContext
│   └── index.css            # design system : @theme tokens, utilities, keyframes
├── supabase/
│   ├── migrations/          # 0001…0019 — schéma + RLS (guard_family_plan) + admin
│   └── functions/           # edge Deno : stripe-webhook, cancel-subscription, billing-portal,
│                            #   send-invitation-email, delete-account
├── docs/                    # stripe.md (checklist live), ARCHITECTURE.md (ce fichier)
└── .env.example             # VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY / VITE_STRIPE_LINK_*
```

## Conventions
- **Pas de logique métier dans les vues** : les pages orchestrent des `hooks/` + `services/`.
- **Thème via tokens uniquement** (`bg-papier`, `text-encre`, `card-surface`…) — jamais de couleur en dur.
- **Accessibilité** : base 18px, cibles ≥ 44px, focus visible, contrastes AA, `prefers-reduced-motion` respecté.
- **Sécurité** : RLS sur les 13 tables (scope famille via `is_family_member`), secrets jamais côté client, headers dans `vercel.json`.
- **Edge functions** : JWT vérifié, appelant membre de la famille, erreurs en JSON explicites, pas d'apostrophe droite dans les chaînes single-quoted (casse le bundling Deno).

## Paiement / abonnement (résumé)
- Plan sur `families.plan` : `gratuit | essai | actif | expire` — guard SQL `guard_family_plan` : un plan payant ne peut être posé que par `service_role` (webhook).
- Essai 7 jours unifié (UI + SQL + Stripe). E-mails via Resend (bienvenue, J-3, fin d'essai).
- Annulation : fonction `cancel-subscription` (Stripe si abonnement, sinon retour local en `gratuit`).
- Changer le mode de paiement / factures : fonction `billing-portal` → portail client Stripe (doit être **activé en live** : voir `docs/stripe.md` checklist étape 5).

## CI/CD
- `pages.yml` : build + deploy Pages à chaque push sur `main` (variables `VITE_SUPABASE_*` requises).
- `deploy-sivia-vercel.yml` : déploiement Vercel (secret `VERCEL_TOKEN`).
- `deploy-supabase-functions.yml` : déploie toutes les fonctions edge (secret `SUPABASE_ACCESS_TOKEN`).
- `nightly-sivia.yml` : chaque nuit ~5h, install + type-check + lint + build.

## Commandes
```bash
npm run dev          # dev local (http://localhost:5173)
npm run build        # build production
npm run type-check   # tsc -b --noEmit
npm run lint         # eslint (0 erreur attendu)
```

---

## Prompt de reprise (à copier pour un prochain chantier Sivia)

> Tu travailles sur **Sivia** (repo `gkrhxwgdfg-stack/vibe-coding-platform`, app dans `sivia/`), lu dans `sivia/docs/ARCHITECTURE.md` et `sivia/README.md`. Stack : React 19 + Vite + Tailwind 4 + Supabase (RLS famille), Stripe (Payment Links + webhook + portail client). Conventions : logique métier dans `hooks/`/`services/`, thème par tokens, accessibilité AA (base 18px, cibles ≥ 44px, `prefers-reduced-motion`), fonctions edge en JSON explicite. Avant tout : `npm install && npm run type-check && npm run lint && npm run build` (0 erreur lint attendu). Lire `docs/stripe.md` pour toute question paiement. Déployer via une branche `vibe/<sujet>-7c5300` + PR ; le merge se fait via l'interface web GitHub (le CLI est refusé). Ne jamais mettre de secret côté client. Design : clair moderne (papier `#f6f5f1`, encre `#1c1917`, tomate `#c93a2b`, vert `#2f6b4f`), Inter + Fraunces.
