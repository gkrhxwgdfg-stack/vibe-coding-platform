import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'

/**
 * Doodles de cuisine dessinés à la main (line-art, trait cannelle) :
 * le carnet de recettes traditionnel. Trait fin, légèrement irrégulier,
 * jamais de remplissage — le dessin respire sur le papier.
 */

type DoodleName = 'rollingPin' | 'whisk' | 'spoon' | 'herbs' | 'egg' | 'star' | 'pot'

const paths: Record<DoodleName, { vb: string; body: string }> = {
  rollingPin: {
    vb: '0 0 48 24',
    body: `<rect x="10" y="8" width="28" height="8" rx="4" fill="none"/>
      <path d="M10 8 L3 5 M10 16 L3 19 M38 8 L45 5 M38 16 L45 19" fill="none"/>
      <path d="M14 10.5 q10 -1.5 20 0" fill="none" opacity="0.5"/>`,
  },
  whisk: {
    vb: '0 0 32 44',
    body: `<path d="M16 4 L16 16" fill="none"/>
      <path d="M16 16 C10 20 8 28 10 38 C12 42 20 42 22 38 C24 28 22 20 16 16 Z" fill="none"/>
      <path d="M16 16 C13 22 12 30 13 39 M16 16 C19 22 20 30 19 39 M16 16 L16 40" fill="none" opacity="0.6"/>`,
  },
  spoon: {
    vb: '0 0 24 44',
    body: `<path d="M12 26 L12 41" fill="none"/>
      <ellipse cx="12" cy="14" rx="7" ry="12" fill="none"/>
      <path d="M9.5 10 q2.5 -2 5 0" fill="none" opacity="0.5"/>`,
  },
  herbs: {
    vb: '0 0 32 40',
    body: `<path d="M16 38 C16 28 16 18 16 8" fill="none"/>
      <path d="M16 30 C10 28 7 24 6 19 C11 20 15 24 16 30 Z M16 30 C22 28 25 24 26 19 C21 20 17 24 16 30 Z M16 20 C11 18 9 14 8 10 C12 11 15 15 16 20 Z M16 20 C21 18 23 14 24 10 C20 11 17 15 16 20 Z" fill="none"/>`,
  },
  egg: {
    vb: '0 0 32 40',
    body: `<path d="M16 4 C23 4 27 14 27 24 C27 33 22 37 16 37 C10 37 5 33 5 24 C5 14 9 4 16 4 Z" fill="none"/>
      <path d="M11 20 q5 -3 10 0" fill="none" opacity="0.5"/>`,
  },
  star: {
    vb: '0 0 32 32',
    body: `<path d="M16 4 L19 12 L28 12 L21 18 L24 27 L16 21 L8 27 L11 18 L4 12 L13 12 Z" fill="none"/>`,
  },
  pot: {
    vb: '0 0 44 36',
    body: `<path d="M8 14 L36 14 L34 30 C33 33 30 34 22 34 C14 34 11 33 10 30 Z" fill="none"/>
      <path d="M8 14 L4 11 M36 14 L40 11" fill="none"/>
      <path d="M14 8 q3 -3 6 0 M24 6 q3 -3 6 0" fill="none" opacity="0.6"/>`,
  },
}

interface KitchenDoodleProps {
  name: DoodleName
  className?: string
  size?: number
  style?: CSSProperties
}

/** Un doodle individuel, trait cannelle (#8a5a2b), contours arrondis. */
export function KitchenDoodle({ name, className, size = 32, style }: KitchenDoodleProps) {
  const { vb, body } = paths[name]
  return (
    <svg
      viewBox={vb}
      width={size}
      height={size * (parseInt(vb.split(' ')[3], 10) / parseInt(vb.split(' ')[2], 10))}
      style={style}
      className={cn('text-ble', className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <g dangerouslySetInnerHTML={{ __html: body }} />
    </svg>
  )
}

/**
 * Bandeau de nappe à carreaux (Vichy) + doodles flottants — pour les écrans
 * d'accueil/auth : pose l'ambiance « cuisine traditionnelle » dès l'entrée.
 */
export function KitchenBand({ className }: { className?: string }) {
  return (
    <div className={cn('relative', className)} aria-hidden="true">
      <div className="h-3 w-full motif-vichy opacity-70" />
      <KitchenDoodle name="rollingPin" size={40} className="doodle-float absolute left-[8%] top-5 -rotate-12 opacity-70" />
      <KitchenDoodle name="herbs" size={34} className="doodle-float absolute right-[10%] top-6 rotate-6 opacity-70" style={{ animationDelay: '1.2s' }} />
      <KitchenDoodle name="whisk" size={30} className="doodle-float absolute left-[22%] top-8 rotate-6 opacity-50 hidden sm:block" />
      <KitchenDoodle name="egg" size={26} className="doodle-float absolute right-[24%] top-9 -rotate-6 opacity-50 hidden sm:block" style={{ animationDelay: '2s' }} />
    </div>
  )
}
