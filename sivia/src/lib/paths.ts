/**
 * Helpers de chemins : sur GitHub Pages l'app est servie sous un sous-chemin
 * (/vibe-coding-platform/), il faut donc préfixer les liens absolus générés
 * côté client (invitations, réinitialisation de mot de passe).
 */

/** Base path de l'app, sans slash final (ex: '/vibe-coding-platform' ou '') */
export const APP_BASE_PATH = import.meta.env.BASE_URL.replace(/\/$/, '')

/** Construit une URL absolue correcte pour l'app déployée */
export function appUrl(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`
  return `${window.location.origin}${APP_BASE_PATH}${clean}`
}

/** Lien d'invitation complet */
export function invitationLink(token: string): string {
  return appUrl(`/invitation?token=${token}`)
}

/**
 * Adresse ORIGINALE de l'administration — volontairement longue et peu
 * devinable (« l'arrière-cuisine » + identifiant), jamais affichée ni
 * générée dans l'interface utilisateur. La sécurité repose sur le cumul :
 * adresse secrète + authentification + rôle `profiles.is_admin`
 * (vérifié côté client ET côté serveur par la RLS Supabase).
 */
export const ADMIN_ROUTE = '/arriere-cuisine-7f3a9d'
