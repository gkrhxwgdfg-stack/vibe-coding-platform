import { useMemo, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, CreditCard, Download, Eye, Link2, Lock, Pencil, Share2, Trash2, UserCheck } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { usePageTitle } from '@/lib/usePageTitle'
import { useCreateInvitation, useFamilyMembers, useInvitations } from '@/hooks/useFamily'
import { useFamilyGenerations, useFamilyTree } from '@/hooks/useFamilyTree'
import { useRecipes } from '@/hooks/useRecipes'
import { supabase } from '@/lib/supabase'
import { addComment } from '@/services/comments'
import { generateFamilyBookPdf } from '@/services/familyBookPdf'
import { invitationLink } from '@/lib/paths'
import { PORTAIL_STripe_LOGIN_URL } from '@/lib/paiement'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Card, CardHeader } from '@/components/ui/Card'
import { Spinner } from '@/components/ui/Spinner'
import { FamilyTree } from '@/components/family/FamilyTree'
import { TreeLegend } from '@/components/family/TreeLegend'
import { FamilyEvents } from '@/components/family/FamilyEvents'
import { formatDate } from '@/lib/format'
import { COPY } from '@/lib/copy'
import type { FamilyMember, Invitation } from '@/lib/types'
import { useFamillePlan } from '@/hooks/useFamillePlan'
import { scrollVersMilieu } from '@/lib/scroll'
import { PaywallModal } from '@/components/monetisation/PaywallModal'
import { PremiumGate } from '@/components/monetisation/PremiumGate'
import { ApercuLivreModal } from '@/components/monetisation/ApercuLivreModal'

export function FamilyPage() {
  const { profile, family, refreshProfile } = useAuth()
  usePageTitle(family?.name ?? 'Ta famille')
  const { members, loading: membersLoading } = useFamilyMembers()
  const { invitations, loading: invitationsLoading, refetch } = useInvitations()
  const createInvitation = useCreateInvitation()
  const {
    members: treeMembers,
    loading: treeLoading,
    add: addTreeMember,
    edit: editTreeMember,
    remove: removeTreeMember,
  } = useFamilyTree()
  // Générations nommées : conservées en base pour historique (le modal les
  // propose encore en facultatif), mais l'arbre se construit désormais
  // uniquement à partir des liens entre personnes.
  const { generations } = useFamilyGenerations()

  // Profils connectés, pour le badge « membre connecté » de l'arbre
  const connectedProfileIds = useMemo(() => new Set(members.map((m) => m.id)), [members])

  const [error, setError] = useState<string | null>(null)
  // Génération du livre « carnet familial » (chantier 7)
  const { recipes, loading: recipesLoading } = useRecipes({
    query: '',
    category: 'toutes' as const,
    authorId: 'tous' as const,
  })
  const [bookBusy, setBookBusy] = useState(false)
  const [bookDone, setBookDone] = useState(false)
  const [bookError, setBookError] = useState<string | null>(null)
  // Sivia Plus : le livre complet (sans filigrane) est le cœur du plan ;
  // l'aperçu filigrané reste gratuit, pour toujours
  const { info, premium, dejaEssai, refetch: refetchPlan } = useFamillePlan()
  const [paywallOpen, setPaywallOpen] = useState(false)
  const [apercuOpen, setApercuOpen] = useState(false)
  const bookSectionRef = useRef<HTMLElement>(null)
  // Recettes transmises par profil : les fruits de l'arbre (§5.5)
  const recipeCountByMember = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const r of recipes) counts[r.author_id] = (counts[r.author_id] ?? 0) + 1
    return counts
  }, [recipes])
  const [submitting, setSubmitting] = useState(false)
  const [lastLink, setLastLink] = useState<string | null>(null)
  const [inviteEmail, setInviteEmail] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  // Confirmations Oui/Non : annulation d'une invitation, retrait d'un membre de l'arbre
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null)
  const [confirmRemoveTreeMember, setConfirmRemoveTreeMember] = useState<FamilyMember | null>(null)

  // Renommage de la famille
  const [editingName, setEditingName] = useState(false)
  const [familyName, setFamilyName] = useState(family?.name ?? '')
  const [renaming, setRenaming] = useState(false)
  const [renameError, setRenameError] = useState<string | null>(null)

  async function handleRename(e: FormEvent) {
    e.preventDefault()
    if (!family) return
    const name = familyName.trim()
    if (!name || name === family.name) {
      setEditingName(false)
      return
    }
    setRenaming(true)
    setRenameError(null)
    // En cas d'erreur, on recharge le profil : on retombe sur l'accueil après connexion
    const { error: updateError } = await supabase
      .from('families')
      .update({ name })
      .eq('id', family.id)
    if (updateError) {
      setRenameError('Impossible de renommer la famille pour le moment. Réessaie ?')
      setRenaming(false)
      return
    }
    await refreshProfile()
    setRenaming(false)
    setEditingName(false)
  }

  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [portalLoading, setPortalLoading] = useState(false)
  const [planError, setPlanError] = useState<string | null>(null)
  const [planNotice, setPlanNotice] = useState<string | null>(null)

  async function handleCancelSubscription() {
    setCancelling(true)
    setPlanError(null)
    setPlanNotice(null)
    const { data, error } = await supabase.functions.invoke('cancel-subscription')
    setCancelling(false)
    setCancelOpen(false)
    if (error || !data?.ok) {
      let reason: string | undefined = data?.error
      if (!reason && error && 'context' in error && error.context instanceof Response) {
        try {
          const body = await error.context.json()
          reason = body?.error
        } catch { /* corps non JSON */ }
      }
      // Fallback : ouvrir le portail Stripe (login_page de la config), où
      // l'annulation est possible directement (subscription_cancel activé).
      if (!reason) {
        window.open(PORTAIL_STripe_LOGIN_URL, '_blank', 'noopener')
        setPlanError("Annule directement dans le portail Stripe ouvert dans un nouvel onglet (connecte-toi avec l'e-mail du paiement).")
        return
      }
      setPlanError(reason)
      return
    }
    setPlanNotice("C'est annulé — le carnet repasse en lecture seule, tes recettes restent consultables.")
    await refetchPlan()
  }

  /** Ouvre le portail client Stripe (hébergé par Stripe) pour changer le mode
   *  de paiement ou télécharger les factures — aucun détail carte chez Sivia. */
  async function handlePortal() {
    setPortalLoading(true)
    setPlanError(null)
    const { data, error } = await supabase.functions.invoke('billing-portal')
    setPortalLoading(false)
    if (error || !data?.ok || !data?.url) {
      let reason: string | undefined = data?.reason ?? data?.error
      if (!reason && error && 'context' in error && error.context instanceof Response) {
        try {
          const body = await error.context.json()
          reason = body?.error ?? body?.reason
        } catch { /* corps non JSON */ }
      }
      // Fallback : ouvrir directement la page de connexion du portail Stripe
      // (config bpc_…, login_page activée) — le client s'y identifie par e-mail.
      if (!reason) {
        window.open(PORTAIL_STripe_LOGIN_URL, '_blank', 'noopener')
        setPlanError("Le portail s'ouvre dans un nouvel onglet — connecte-toi avec l'e-mail utilisé pour payer.")
        return
      }
      setPlanError(reason)
      return
    }
    window.open(data.url, '_blank', 'noopener')
  }

  const pending = invitations.filter((i) => i.status === 'pending')

  async function handleInvite() {
    setError(null)
    setSubmitting(true)
    const email = inviteEmail.trim() || undefined
    const { error: inviteError, invitation } = await createInvitation(email)
    setSubmitting(false)
    if (inviteError || !invitation) {
      setError(inviteError ?? COPY.errors.generique)
      return
    }
    setLastLink(invitationLink(invitation.token))
    setInviteEmail('')
    refetch(true)
  }

  async function cancelInvitation(invitation: Invitation) {
    await supabase.from('invitations').delete().eq('id', invitation.id)
    refetch(true)
  }

  async function copyLink(invitation: Invitation) {
    const link = invitationLink(invitation.token)
    await navigator.clipboard.writeText(link)
    setCopiedId(invitation.id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  /** Retrait d'un membre de l'arbre : le clic ouvre la confirmation
   *  Oui/Non — la suppression ne doit jamais arriver par accident. */
  function handleRemoveTreeMember(member: FamilyMember) {
    setConfirmRemoveTreeMember(member)
  }

  /** Position d'arrivée des boutons Aperçu / Débloquer : le MILIEU de la
   *  page — helper partagé (`src/lib/scroll.ts`). Seuls ces boutons se
   *  placent ainsi : l'arrivée sur la page Famille reste en haut, comme
   *  partout. */
  function scrollToMiddle() {
    scrollVersMilieu()
  }

  /** Ouvre le paywall depuis la section du livre : la page se place au
   *  milieu, les informations restent en face derrière le flou. */
  function openPaywallFromBook() {
    scrollToMiddle()
    setPaywallOpen(true)
  }

  /** Télécharge le livre A5 du carnet familial + notification dans le fil de vie */
  async function handleDownloadBook() {
    if (!family || !profile) return
    if (!premium) {
      openPaywallFromBook()
      return
    }
    setBookBusy(true)
    setBookError(null)
    try {
      const { pageCount } = await generateFamilyBookPdf({
        familyName: family.name,
        recipes,
        treeMembers,
        printedBy: profile.display_name,
      })
      setBookDone(true)
      setTimeout(() => setBookDone(false), 5000)
      // Notification dans le fil de vie (planche familiale, recipeId = null)
      await addComment(
        null,
        family.id,
        profile.id,
        `${profile.display_name} a téléchargé le carnet de ${family.name} (${pageCount} pages).`,
        null,
      )
    } catch {
      setBookError('Le carnet n\'a pas pu être téléchargé. La sauce a raté. On recommence ?')
    } finally {
      setBookBusy(false)
    }
  }

  if (membersLoading || invitationsLoading || treeLoading)
    return <Spinner label={COPY.loading.famille} />

  return (
    <div className="space-y-8">
      <div>
        <p className="kicker">Le cercle</p>
        {editingName ? (
          <form onSubmit={handleRename} noValidate className="mt-1 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={familyName}
              onChange={(e) => setFamilyName(e.target.value)}
              aria-label="Nouveau nom de la famille"
              className="min-h-11 rounded-xl border-2 border-encre-doux/35 bg-carte px-4 py-2 text-2xl font-bold focus:border-tomate focus:outline-none"
            />
            <Button type="submit" size="md" disabled={renaming || !familyName.trim()}>
              {renaming ? 'On écrit…' : 'Renommer'}
            </Button>
            <Button type="button" variant="ghost" size="md" onClick={() => setEditingName(false)}>
              Ranger
            </Button>
          </form>
        ) : (
          <h1 className="text-3xl font-bold mt-1 inline-flex items-center gap-2">
            {family?.name ?? 'Ta famille'}
            <button
              type="button"
              onClick={() => {
                setFamilyName(family?.name ?? '')
                setRenameError(null)
                setEditingName(true)
              }}
              aria-label="Renommer la famille"
              className="touch-target-lg min-h-11 min-w-11 rounded-full text-encre-doux hover:text-tomate inline-flex items-center justify-center"
            >
              <Pencil size={20} aria-hidden="true" />
            </button>
          </h1>
        )}
        {renameError && (
          <p className="text-tomate font-bold mt-1" role="alert">
            {renameError}
          </p>
        )}
        <p className="font-serif italic text-encre-doux text-2xl mt-1">
          {members.length} membre{members.length > 1 ? 's' : ''} en cuisine
        </p>
      </div>

      {/* Membres (badges/blasons) */}
      <section aria-labelledby="members-title">
        <CardHeader kicker="Les membres" title="En cuisine" />
        <ul className="grid gap-3 sm:grid-cols-2">
          {members.map((member) => (
            <li key={member.id}>
              <Card className="flex items-center gap-4">
                <Avatar name={member.display_name} src={member.avatar_url} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="font-serif text-xl font-semibold truncate">
                    {member.display_name}
                    {member.id === profile?.id && (
                      <span className="text-sm text-tomate font-sans font-bold"> · toi</span>
                    )}
                  </p>
                  {member.family_role && (
                    <p className="font-serif italic text-encre-doux text-2xl">{member.family_role}</p>
                  )}
                  {member.bio && <p className="text-sm text-encre-doux truncate">{member.bio}</p>}
                  <p className="text-sm text-encre-doux">En cuisine depuis {formatDate(member.created_at)}</p>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      {/* Arbre généalogique piloté par des « + » et des scotchs : une base, des branches selon l'emplacement */}
      <section aria-labelledby="tree-title">
        <CardHeader
          kicker="L'arbre généalogique"
          title="La famille, fil par fil"
        />
        <p className="text-sm text-encre-doux mb-4">
          Un membre <span className="inline-flex items-center gap-1 font-bold text-vert"><UserCheck size={14} aria-hidden="true" /> connecté</span> a
          un compte Sivia. Un membre ajouté « de l'arbre » n'en a pas — mamie Jeanne, par exemple —
          mais elle peut être citée comme origine d'une recette. L'arbre grandit avec les « + » :
          en dessous d'une personne pour un enfant, sur le filet « + » du côté pour un partenaire
          (à côté, même génération), et le « + » carmine en haut pour un aîné au-dessus. Le lien
          s'écrit librement sur la carte.
        </p>
        {premium ? (
          <>
            <TreeLegend className="mb-4" />
            <div className="card-surface card-pad p-5 bg-vert/5">
              <FamilyTree
                recipeCountByMember={recipeCountByMember}
                members={treeMembers}
                generations={generations}
                connectedProfileIds={connectedProfileIds}
                onRemoveMember={handleRemoveTreeMember}
                onCreateMember={addTreeMember}
                onUpdateMember={editTreeMember}
              />
              {confirmRemoveTreeMember && (
                <ConfirmDialog
                  title="Retirer ce membre ?"
                  message="Rien d’autre ne sera effacé : ses recettes restent dans le carnet. Tu confirmes ?"
                  onCancel={() => setConfirmRemoveTreeMember(null)}
                  onConfirm={async () => {
                    const member = confirmRemoveTreeMember
                    setConfirmRemoveTreeMember(null)
                    if (!member) return
                    const { error: removeError } = await removeTreeMember(member.id)
                    if (removeError) setError(removeError)
                  }}
                />
              )}
            </div>
          </>
        ) : (
          <PremiumGate
            title="L’arbre généalogique vivant"
            description="Chaque personne reliée aux autres, avec les recettes qu’elle a transmises — l’histoire gustative de la famille, d’un seul regard."
            openPaywall={() => setPaywallOpen(true)}
          >
            <div className="card-surface card-pad p-5 bg-vert/5">
              <FamilyTree
                recipeCountByMember={recipeCountByMember}
                members={treeMembers}
                generations={generations}
                connectedProfileIds={connectedProfileIds}
                onCreateMember={addTreeMember}
                onUpdateMember={editTreeMember}
              />
            </div>
          </PremiumGate>
        )}
      </section>

      {/* Le carnet familial : le livre (chantier 7) */}
      <section ref={bookSectionRef} aria-labelledby="book-title" className="scroll-mt-20">
        <Card>
          <CardHeader kicker="Le livre" title={`Télécharger le carnet de ${family?.name ?? 'ta famille'}`} />
          <p className="text-encre-doux mb-4">
            Toutes les recettes de la famille réunies en un livre A5 : couverture, sommaire,
            recettes scellées d'abord, index par auteur. {recipes.length} recette{recipes.length > 1 ? 's' : ''} au compteur.
          </p>
          {bookError && (
            <p className="text-tomate font-bold mb-3" role="alert">{bookError}</p>
          )}
          {bookDone && (
            <p className="text-vert font-bold mb-3" role="status">
              Le carnet est dans vos téléchargements. {profile?.display_name} a téléchargé le carnet — la famille le sait.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {/* Aperçu filigrané : toujours gratuit, pour se projeter */}
            <Button
              variant="outline"
              onClick={() => {
                // L'aperçu s'ouvre la page placée au milieu : les
                // informations restent visibles derrière le flou.
                scrollToMiddle()
                setApercuOpen(true)
              }}
              disabled={recipesLoading || recipes.length === 0}
            >
              <Eye size={18} aria-hidden="true" />
              Voir l’aperçu du livre
            </Button>
            <Button
              onClick={handleDownloadBook}
              disabled={bookBusy || recipesLoading || recipes.length === 0}
            >
              <Download size={18} aria-hidden="true" />
              {bookBusy ? 'On relie le carnet…' : 'Télécharger le carnet'}
              {!premium && <Lock size={14} aria-hidden="true" aria-label="Sivia Plus" />}
            </Button>
          </div>
        </Card>
      </section>

      {/* Événements & souvenirs : la chronologie des repas de famille */}
      {premium ? (
        <FamilyEvents />
      ) : (
        <PremiumGate
          title="Les événements de la famille"
          description="Noëls, anniversaires, repas du dimanche : la chronologie des moments où la famille cuisine ensemble."
          openPaywall={() => setPaywallOpen(true)}
        >
          <FamilyEvents />
        </PremiumGate>
      )}

      {/* Sivia Plus : état du plan — affiché pour TOUS les états pour que le
          changement (annulation Stripe, fin d'essai) soit visible immédiatement */}
      {info && (
        <section aria-labelledby="plan-title" className="mb-6">
          <Card>
            <CardHeader kicker="Sivia Plus" title="Abonnement de la famille" />
            <p className="text-sm text-encre-doux mb-4">
              {info.plan === 'actif' && info.stripe_cancel_at
                ? `Annulation programmée le ${new Date(info.stripe_cancel_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} — plus aucun prélèvement. L'accès complet reste jusqu'à cette date.`
                : info.plan === 'actif'
                  ? `Actif jusqu’au ${new Date(info.plan_expires_at ?? '').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} — toute la famille en profite.`
                  : info.plan === 'essai'
                    ? 'Essai en cours — 7 jours, sans carte bancaire, pour profiter du carnet complet.'
                    : info.plan === 'expire'
                      ? `Abonnement terminé${info.plan_expires_at ? ` le ${new Date(info.plan_expires_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''} — le carnet est en lecture seule.`
                      : dejaEssai
                        ? 'Essai déjà utilisé — le carnet est en lecture seule.'
                        : 'Plan gratuit — le carnet est en lecture seule.'}
            </p>
            {planNotice && <p className="text-vert font-bold mb-3" role="status">{planNotice}</p>}
            {planError && <p className="text-tomate font-bold mb-3" role="alert">{planError}</p>}
            {cancelOpen ? (
              <ConfirmDialog
                title="Annuler l’essai / l’abonnement ?"
                message="Le carnet repasse en lecture seule (les recettes restent consultables). Aucun remboursement automatique : contacte-nous si besoin."
                confirmLabel="Oui, annuler"
                onConfirm={() => void handleCancelSubscription()}
                onCancel={() => setCancelOpen(false)}
              />
            ) : (
              <div className="flex flex-wrap gap-2">
                {/* Actif/essai SANS annulation programmée : portail + annulation */}
                {(info.plan === 'actif' || info.plan === 'essai') && !info.stripe_cancel_at && (
                  <>
                    <Button variant="outline" onClick={() => void handlePortal()} disabled={portalLoading || cancelling}>
                      <CreditCard size={18} aria-hidden="true" />
                      {portalLoading ? 'Ouverture…' : 'Changer le mode de paiement'}
                    </Button>
                    <Button variant="ghost" onClick={() => setCancelOpen(true)} disabled={cancelling || portalLoading}>
                      {cancelling ? 'Annulation…' : 'Annuler l’essai / l’abonnement'}
                    </Button>
                  </>
                )}
                {/* Annulation programmée : UNIQUEMENT « Réactiver » (reprise via le portail Stripe) */}
                {(info.plan === 'actif' || info.plan === 'essai') && info.stripe_cancel_at && (
                  <Button variant="primary" onClick={() => void handlePortal()} disabled={portalLoading || cancelling}>
                    {portalLoading ? 'Ouverture…' : 'Réactiver l’abonnement'}
                  </Button>
                )}
                {/* Plan terminé : UNIQUEMENT « Souscrire à Sivia Plus » */}
                {(info.plan === 'expire' || (info.plan === 'gratuit' && dejaEssai)) && (
                  <Button variant="primary" onClick={() => setPaywallOpen(true)}>
                    Souscrire à Sivia Plus
                  </Button>
                )}
              </div>
            )}
          </Card>
        </section>
      )}

      {/* Inviter */}
      <section aria-labelledby="invite-title">
        <Card>
          <CardHeader kicker="Inviter" title="Ouvrir la porte à quelqu’un" />
          <div className="space-y-4">
            {error && <p className="text-tomate font-bold" role="alert">{error}</p>}
            <div>
              <label htmlFor="invite-email" className="block text-sm font-bold text-encre mb-1.5">
                E-mail de ton invité <span className="font-normal text-encre-doux">(facultatif)</span>
              </label>
              <input
                id="invite-email"
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="ex. mamie@exemple.fr"
                autoComplete="email"
                className="w-full min-h-11 rounded-2xl border-2 border-encre-doux/35 bg-carte px-4 text-base focus:border-vert"
              />
              <p className="text-sm text-encre-doux mt-1.5">
                S’il est rempli, l’invitation part aussi par e-mail. Sinon, le lien suffit :
                envoie-le par SMS, mail ou WhatsApp.
              </p>
            </div>
            <div className="flex justify-center">
              <Button onClick={() => void handleInvite()} disabled={submitting}>
                <Link2 size={18} aria-hidden="true" />
                {submitting ? 'On prépare le lien…' : 'Générer un lien d’invitation'}
              </Button>
            </div>
          </div>
          {lastLink && (
            <div className="mt-4 rounded-2xl bg-vert/15 p-4">
              <p className="font-bold mb-2">Lien d’invitation tout frais :</p>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={lastLink}
                  aria-label="Lien d’invitation"
                  className="flex-1 min-h-11 rounded-xl border-2 border-encre-doux/35 bg-carte px-3 text-sm"
                  onFocus={(e) => e.target.select()}
                />
                <Button
                  variant="outline"
                  aria-label="Copier le lien"
                  onClick={async () => {
                    await navigator.clipboard.writeText(lastLink)
                    setCopiedId('last')
                    setTimeout(() => setCopiedId(null), 2000)
                  }}
                >
                  {copiedId === 'last' ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
                </Button>
                <Button
                  variant="outline"
                  aria-label="Partager le lien"
                  onClick={() => {
                    if (lastLink) {
                      navigator
                        .share({
                          title: 'Rejoins notre cuisine sur Sivia',
                          text: 'Voici le lien pour rejoindre la famille sur Sivia — notre carnet de recettes.',
                          url: lastLink,
                        })
                        .catch(() => {})
                    }
                  }}
                >
                  <Share2 size={18} aria-hidden="true" />
                </Button>
              </div>
              <p className="text-sm text-encre-doux mt-2">
                Envoie-le par SMS ou mail. Ton invité n’aura qu’à le suivre pour rejoindre la famille.
              </p>
            </div>
          )}
        </Card>
      </section>

      {/* Invitations en attente */}
      {pending.length > 0 && (
        <section aria-labelledby="pending-title">
          <CardHeader kicker="En attente" title="Ils n’ont pas encore répondu" />
          <ul className="space-y-3">
            {pending.map((invitation) => (
              <li key={invitation.id}>
                <Card>
                  <div className="flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-bold truncate">{invitation.email ?? 'Invitation ouverte'}</p>
                    <p className="text-sm text-encre-doux">Invité le {formatDate(invitation.created_at)}</p>
                  </div>
                  <Button variant="outline" onClick={() => copyLink(invitation)} aria-label={`Copier le lien${invitation.email ? ` pour ${invitation.email}` : ''}`}>
                    {copiedId === invitation.id ? (
                      <Check size={18} aria-hidden="true" />
                    ) : (
                      <Copy size={18} aria-hidden="true" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-tomate"
                    onClick={() => setConfirmCancelId(invitation.id)}
                    aria-label={`Retirer l’invitation${invitation.email ? ` de ${invitation.email}` : ''}`}
                  >
                    <Trash2 size={18} aria-hidden="true" />
                  </Button>
                  </div>
                  {confirmCancelId === invitation.id && (
                    <div className="mt-2 flex justify-end">
                      <ConfirmDialog
                        title="Retirer le lien ?"
                        message="Le lien ne fonctionnera plus pour ton invité."
                        onCancel={() => setConfirmCancelId(null)}
                        onConfirm={() => {
                          void cancelInvitation(invitation)
                          setConfirmCancelId(null)
                        }}
                      />
                    </div>
                  )}
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-center text-encre-doux">
        <Link to="/profil" className="text-tomate font-bold hover:underline">
          Gérer mon profil
        </Link>
      </p>

      {/* Aperçu filigrané du livre — gratuit, sans compte ni carte */}
      <ApercuLivreModal
        open={apercuOpen}
        onClose={() => setApercuOpen(false)}
        familyName={family?.name ?? 'notre famille'}
        recipes={recipes}
        premium={premium}
        onSubscribe={openPaywallFromBook}
        onDownload={handleDownloadBook}
      />

      {/* Sivia Plus : ouvert au moment de fierté (le livre de la famille) */}
      <PaywallModal
        open={paywallOpen}
        onClose={() => setPaywallOpen(false)}
        contexte={`Le livre de ${family?.name ?? 'votre famille'}, à garder et à offrir`}
        onEssaiActif={refetchPlan}
        onRefresh={refetchPlan}
        dejaEssai={dejaEssai}
      />
    </div>
  )
}
