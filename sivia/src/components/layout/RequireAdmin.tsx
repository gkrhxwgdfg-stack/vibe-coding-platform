import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { Spinner } from '@/components/ui/Spinner'
import { COPY } from '@/lib/copy'

/**
 * Garde de la zone d'administration ("l'arrière-cuisine", adresse originale).
 *
 * Sécurité en profondeur :
 * - adresse non publiée et peu devinable (ADMIN_ROUTE dans lib/paths) ;
 * - authentification requise ;
 * - rôle `profiles.is_admin` vérifié côté client ici ET côté serveur
 *   par les policies RLS "*_admin" (migration 0018) ;
 * - un visiteur non admin est renvoyé vers /404 : l'existence même de la
 *   zone ne doit pas transparaître.
 */
export function RequireAdmin() {
  const { user, loading, profile } = useAuth()
  const location = useLocation()

  if (loading || (user && !profile)) {
    return <Spinner label={COPY.loading.carnet} />
  }
  if (!user) {
    return <Navigate to="/connexion" state={{ from: location.pathname }} replace />
  }
  if (!profile) {
    return <Spinner label={COPY.loading.carnet} />
  }
  if (!profile.is_admin) {
    return <Navigate to="/404" replace />
  }
  return <Outlet />
}
