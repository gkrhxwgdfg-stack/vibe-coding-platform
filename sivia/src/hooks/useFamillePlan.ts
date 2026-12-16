import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/context/AuthContext'
import { planActif, type PlanInfo } from '@/lib/monetisation'

/**
 * Plan « Sivia Plus » du groupe : gratuit / essai / actif / expire.
 * L'état s'attache à la famille, pas à la personne — un seul paieur par groupe.
 */
export function useFamillePlan() {
  const { family } = useAuth()
  const [info, setInfo] = useState<PlanInfo | null>(null)
  const [loading, setLoading] = useState(true)

  const refetch = useCallback(async () => {
    if (!family) {
      setInfo(null)
      setLoading(false)
      return
    }
    setLoading(true)
    const { data } = await supabase
      .from('families')
      .select('plan, plan_started_at, plan_expires_at, plan_source, stripe_cancel_at')
      .eq('id', family.id)
      .maybeSingle()
    setInfo((data as PlanInfo | null) ?? null)
    setLoading(false)
  }, [family?.id])

  useEffect(() => {
    refetch()
    // Rafraîchit le plan au retour dans l'onglet : après un paiement ou une
    // annulation faits sur Stripe (portail), le webhook met à jour la base,
    // et l'app reflète le changement dès le retour sur la page.
    const onVisible = () => {
      if (document.visibilityState === 'visible') refetch()
    }
    window.addEventListener('focus', onVisible)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('focus', onVisible)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refetch])

  /** Ouvre l'essai de 7 jours, sans carte bancaire (autorisé par le guard
   *  SQL UNIQUEMENT si la famille n'a jamais eu d'essai ni de plan :
   *  un seul essai par famille, côté serveur aussi). */
  const activerEssai = useCallback(async (): Promise<{ error: string | null }> => {
    if (!family) return { error: 'Reconnecte-toi pour ouvrir l’essai.' }
    const { error } = await supabase
      .from('families')
      .update({ plan: 'essai' })
      .eq('id', family.id)
    if (error) return { error: 'L’essai n’a pas pu être ouvert. Réessaie dans un instant.' }
    await refetch()
    return { error: null }
  }, [family?.id, refetch])

  const premiumReel = planActif(info)

  return {
    info,
    /** Accès aux fonctions de conservation (abonnement réel de la famille) */
    premium: premiumReel,
    /** État réel du plan de la famille */
    premiumReel,
    /** Essai déjà utilisé par la famille (actif, expiré ou « expire ») — pas de second essai */
    dejaEssai: info?.plan === 'essai' || info?.plan === 'expire' || info?.plan === 'actif',
    loading,
    refetch,
    activerEssai,
  }
}
