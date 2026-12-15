import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Users, BookOpen, MessagesSquare, UserRound, ScrollText, ArrowLeft, LogOut } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { ADMIN_ROUTE } from '@/lib/paths'
import { cn } from '@/lib/utils'

const navItems = [
  { to: ADMIN_ROUTE, label: 'Tableau de bord', icon: LayoutDashboard, end: true },
  { to: `${ADMIN_ROUTE}/familles`, label: 'Familles', icon: Users, end: false },
  { to: `${ADMIN_ROUTE}/recettes`, label: 'Recettes', icon: BookOpen, end: false },
  { to: `${ADMIN_ROUTE}/commentaires`, label: 'Commentaires', icon: MessagesSquare, end: false },
  { to: `${ADMIN_ROUTE}/membres`, label: 'Membres', icon: UserRound, end: false },
  { to: `${ADMIN_ROUTE}/journal`, label: 'Journal', icon: ScrollText, end: false },
]

/**
 * Coque de l'administration : thème "arrière-cuisine" (encre profonde,
 * texte papier — contraste élevé conservé), navigation horizontale en
 * haut (mobile-first), aucun lien depuis l'interface familiale.
 */
export function AdminLayout() {
  const { profile, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  return (
    <div className="min-h-dvh flex flex-col bg-encre text-papier">
      <header className="sticky top-0 z-40 safe-area-pt border-b border-papier/15 bg-encre/95 backdrop-blur">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-serif font-semibold text-2xl truncate">
              Sivia<span className="text-tomate">.</span>
            </span>
            <span className="kicker !text-papier/70 border border-papier/25 rounded-full px-2.5 py-1 whitespace-nowrap">
              Arrière-cuisine
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-full text-sm font-bold border-2 border-papier/30 hover:bg-papier/10"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Le carnet
            </button>
            <button
              type="button"
              onClick={async () => {
                await signOut()
                navigate('/connexion')
              }}
              aria-label="Se déconnecter de l'administration"
              className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-full border-2 border-papier/30 hover:bg-tomate hover:border-tomate"
            >
              <LogOut size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
        <nav aria-label="Navigation administration" className="max-w-4xl mx-auto px-2 pb-1 overflow-x-auto">
          <ul className="flex items-stretch gap-1 min-w-max">
            {navItems.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-1.5 min-h-11 px-3.5 rounded-full text-sm font-bold whitespace-nowrap transition-colors',
                      isActive ? 'bg-papier text-encre' : 'text-papier/70 hover:text-papier hover:bg-papier/10',
                    )
                  }
                >
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main key={location.pathname} className="anim-enter flex-1 w-full max-w-4xl mx-auto px-4 py-6">
        <Outlet />
        {profile && (
          <p className="mt-10 text-center text-sm text-papier/50">
            Connecté en tant qu’administrateur : {profile.display_name}
          </p>
        )}
      </main>
    </div>
  )
}
