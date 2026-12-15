import { APP_BUILD_MARKER } from '@/lib/constants'
import { usePageTitle } from '@/lib/usePageTitle'
import type { ReactNode } from 'react'
import { Logo } from '@/components/ui/Logo'
import { KitchenBand, KitchenDoodle } from '@/components/motifs/KitchenDoodles'

/** Écran d'authentification : nappe à carreaux, doodles, logo, slogan, contenu centré */
export function AuthShell({ title, handNote, children }: { title: string; handNote?: string; children: ReactNode }) {
  usePageTitle(title)
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center px-5 py-10">
      <KitchenBand className="fixed top-0 inset-x-0 z-10" />
      <div className="w-full max-w-md">
        <div className="text-center mb-8 relative">
          <div className="inline-block mb-3 relative">
            <Logo link={false} />
            <KitchenDoodle name="spoon" size={26} className="absolute -right-9 -top-2 rotate-12 opacity-70 doodle-float hidden sm:block" />
            <KitchenDoodle name="star" size={18} className="absolute -left-8 top-1 -rotate-12 opacity-60 doodle-float hidden sm:block" style={{ animationDelay: '1.5s' }} />
          </div>
          <p className="font-serif italic text-encre-doux text-2xl">Le savoir qui se transmet en cuisine.</p>
          <span aria-hidden="true" className="sr-only">{APP_BUILD_MARKER}</span>
        </div>
        <div className="card-surface card-pad p-6 sm:p-8 motif-tamis">
          <h1 className="font-serif text-3xl font-semibold mb-1">{title}</h1>
          {handNote && <p className="font-serif italic text-encre-doux text-xl mb-5">{handNote}</p>}
          {children}
        </div>
      </div>
    </div>
  )
}
