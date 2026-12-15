import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { RequireAuth } from '@/components/layout/RequireAuth'
import { RequireAdmin } from '@/components/layout/RequireAdmin'
import { AdminLayout } from '@/components/layout/AdminLayout'
import { ADMIN_ROUTE } from '@/lib/paths'
import { ScrollToTop } from '@/components/layout/ScrollToTop'
import { ErrorBoundary } from '@/components/layout/ErrorBoundary'
import { Spinner } from '@/components/ui/Spinner'

// Chargement différé par page : le premier écran reste léger (mobile-first)
const LoginPage = lazy(() => import('@/pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })))
const SignupPage = lazy(() => import('@/pages/auth/SignupPage').then((m) => ({ default: m.SignupPage })))
const ForgotPasswordPage = lazy(() => import('@/pages/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })))
const ResetPasswordPage = lazy(() => import('@/pages/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })))
const OnboardingPage = lazy(() => import('@/pages/auth/OnboardingPage').then((m) => ({ default: m.OnboardingPage })))
const InvitationPage = lazy(() => import('@/pages/InvitationPage').then((m) => ({ default: m.InvitationPage })))
const MentionsLegalesPage = lazy(() => import('@/pages/legal/LegalPages').then((m) => ({ default: m.MentionsLegalesPage })))
const ConfidentialitePage = lazy(() => import('@/pages/legal/LegalPages').then((m) => ({ default: m.ConfidentialitePage })))
const ConditionsPage = lazy(() => import('@/pages/legal/LegalPages').then((m) => ({ default: m.ConditionsPage })))
const HomePage = lazy(() => import('@/pages/HomePage').then((m) => ({ default: m.HomePage })))
const RecipesPage = lazy(() => import('@/pages/RecipesPage').then((m) => ({ default: m.RecipesPage })))
const RecipeDetailPage = lazy(() => import('@/pages/RecipeDetailPage').then((m) => ({ default: m.RecipeDetailPage })))
const RecipeFormPage = lazy(() => import('@/pages/RecipeFormPage').then((m) => ({ default: m.RecipeFormPage })))
const CookingPage = lazy(() => import('@/pages/CookingPage').then((m) => ({ default: m.CookingPage })))
const FavoritesPage = lazy(() => import('@/pages/FavoritesPage').then((m) => ({ default: m.FavoritesPage })))
const FamilyPage = lazy(() => import('@/pages/FamilyPage').then((m) => ({ default: m.FamilyPage })))
const ProfilePage = lazy(() => import('@/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })))
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))
const DiagnosticPage = lazy(() => import('@/pages/DiagnosticPage').then((m) => ({ default: m.DiagnosticPage })))
// Zone d'administration : adresse originale (ADMIN_ROUTE), hors coque familiale,
// jamais liée depuis l'interface utilisateur — voir RequireAdmin.
const AdminDashboardPage = lazy(() => import('@/pages/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })))
const AdminFamiliesPage = lazy(() => import('@/pages/admin/AdminFamiliesPage').then((m) => ({ default: m.AdminFamiliesPage })))
const AdminRecipesPage = lazy(() => import('@/pages/admin/AdminRecipesPage').then((m) => ({ default: m.AdminRecipesPage })))
const AdminCommentsPage = lazy(() => import('@/pages/admin/AdminCommentsPage').then((m) => ({ default: m.AdminCommentsPage })))
const AdminMembersPage = lazy(() => import('@/pages/admin/AdminMembersPage').then((m) => ({ default: m.AdminMembersPage })))
const AdminAuditPage = lazy(() => import('@/pages/admin/AdminAuditPage').then((m) => ({ default: m.AdminAuditPage })))

function PageLoader() {
  return <Spinner label="On charge la page…" />
}

export function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <ErrorBoundary>
      {/* Chaque changement de page repart du haut — tous les boutons,
          tous les chemins (règle d'or de navigation Sivia). */}
      <ScrollToTop />
      <Routes>
        {/* Zone publique */}
        <Route path="/connexion" element={<LoginPage />} />
        <Route path="/inscription" element={<SignupPage />} />
        <Route path="/mot-de-passe-oublie" element={<ForgotPasswordPage />} />
        <Route path="/reinitialiser-mot-de-passe" element={<ResetPasswordPage />} />
        <Route path="/invitation" element={<InvitationPage />} />
        {/* Pages juridiques publiques (LCEN, RGPD, code de la consommation) */}
        <Route path="/mentions-legales" element={<MentionsLegalesPage />} />
        <Route path="/confidentialite" element={<ConfidentialitePage />} />
        <Route path="/conditions" element={<ConditionsPage />} />
        <Route path="/diagnostic" element={<DiagnosticPage />} />

        {/* Zone authentifiée, avec coque maison */}
        <Route element={<RequireAuth />}>
          <Route path="/bienvenue" element={<OnboardingPage />} />
          {/* Mode cuisson : plein écran, hors de la coque de navigation */}
          <Route path="/recettes/:id/cuisson" element={<CookingPage />} />
          <Route element={<AppLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/recettes" element={<RecipesPage />} />
            <Route path="/recettes/nouvelle" element={<RecipeFormPage />} />
            <Route path="/recettes/:id" element={<RecipeDetailPage />} />
            <Route path="/recettes/:id/modifier" element={<RecipeFormPage />} />
            <Route path="/favoris" element={<FavoritesPage />} />
            <Route path="/famille" element={<FamilyPage />} />
            <Route path="/profil" element={<ProfilePage />} />
          </Route>
        </Route>

        {/* Zone d'administration : adresse originale + rôle is_admin requis.
            Un non-admin y est renvoyé vers /404 (l'existence de la zone reste cachée). */}
        <Route element={<RequireAdmin />}>
          <Route element={<AdminLayout />}>
            <Route path={ADMIN_ROUTE} element={<AdminDashboardPage />} />
            <Route path={`${ADMIN_ROUTE}/familles`} element={<AdminFamiliesPage />} />
            <Route path={`${ADMIN_ROUTE}/recettes`} element={<AdminRecipesPage />} />
            <Route path={`${ADMIN_ROUTE}/commentaires`} element={<AdminCommentsPage />} />
            <Route path={`${ADMIN_ROUTE}/membres`} element={<AdminMembersPage />} />
            <Route path={`${ADMIN_ROUTE}/journal`} element={<AdminAuditPage />} />
          </Route>
        </Route>

        <Route path="/404" element={<NotFoundPage />} />
        <Route path="*" element={<Navigate to="/404" replace />} />
      </Routes>
      </ErrorBoundary>
    </Suspense>
  )
}
