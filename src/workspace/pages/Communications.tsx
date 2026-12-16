import { useEffect, useState, type FormEvent } from 'react'
import {
  Ban,
  Bell,
  Clock,
  ExternalLink,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
} from 'lucide-react'
import {
  cancelFacebookPublication,
  deleteFacebookPublication,
  fetchFacebookPublications,
  fetchFacebookStatus,
  formatBreakfastFacebookDraft,
  publishFacebookPost,
  selectFacebookPage,
  type FacebookDiscoveryStatus,
  type FacebookPublicationRecord,
} from '../../lib/facebook-client'
import { useWorkspace } from '../context'
import { dayISO, formatDate } from '../model'
import {
  Badge,
  Button,
  EmptyState,
  LocalNote,
  PageHeading,
  Panel,
} from '../ui'

export function Notifications() {
  const { data, setData, toast, log } = useWorkspace()
  const [title, setTitle] = useState(''),
    [body, setBody] = useState(''),
    [target, setTarget] = useState('Tous les membres')
  function save(e: FormEvent) {
    e.preventDefault()
    if (!title.trim() || !body.trim()) return
    setData((d) => ({
      ...d,
      notifications: [
        {
          id: crypto.randomUUID(),
          title: title.trim(),
          body: body.trim(),
          target,
          date: dayISO(),
          status: 'Brouillon',
        },
        ...d.notifications,
      ],
    }))
    log('Notification préparée', title)
    setTitle('')
    setBody('')
    toast(
      'Le message est enregistré en brouillon. Aucune notification envoyée.',
    )
  }
  return (
    <>
      <PageHeading
        title="Notifications"
        description="Une attention juste, au bon moment."
      />
      <div className="ws-notification-grid">
        <Panel
          title="Préparer un message"
          description="Un titre clair, quelques mots essentiels."
        >
          <form className="ws-form" onSubmit={save}>
            <label>
              Destinataires
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option>Tous les membres</option>
                {data.communities.map((g) => (
                  <option key={g.id}>{g.name}</option>
                ))}
              </select>
            </label>
            <label>
              Titre de la notification
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={80}
                placeholder="Votre Breakfast vous attend"
                required
              />
            </label>
            <label>
              Message
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={5}
                maxLength={240}
                placeholder="Prenez un moment pour nourrir votre foi aujourd’hui."
                required
              />
            </label>
            <small className="ws-field-hint">
              {body.length}/240 caractères
            </small>
            <LocalNote>
              Ce message sera conservé en brouillon sur cet appareil. Aucun
              envoi n’est déclenché.
            </LocalNote>
            <Button icon={Send} type="submit">
              Enregistrer le message
            </Button>
          </form>
        </Panel>
        <section className="ws-phone-preview">
          <div className="ws-phone-time">
            09:41
            <Smartphone size={16} />
          </div>
          <div className="ws-push">
            <div>
              <span className="ws-push-logo">K</span>
              <strong>KOINONIA</strong>
              <small>maintenant</small>
            </div>
            <h3>{title || 'Votre Breakfast vous attend'}</h3>
            <p>
              {body || 'Prenez un moment pour nourrir votre foi aujourd’hui.'}
            </p>
          </div>
          <span className="ws-preview-caption">Aperçu de la notification</span>
        </section>
      </div>
      <Panel
        title="Messages préparés"
        description="Vos brouillons de communication."
      >
        {data.notifications.length ? (
          data.notifications.map((n) => (
            <div className="ws-request-row" key={n.id}>
              <span className="ws-task-icon mint">
                <Bell size={20} />
              </span>
              <div>
                <strong>{n.title}</strong>
                <p>{n.body}</p>
                <small>
                  {n.target} · {formatDate(n.date)}
                </small>
              </div>
              <Badge status={n.status} />
            </div>
          ))
        ) : (
          <EmptyState
            title="Aucun message préparé"
            description="Votre premier brouillon apparaîtra ici."
          />
        )}
      </Panel>
    </>
  )
}
export function Facebook() {
  const { breakfasts, preview, toast, log } = useWorkspace()
  const [selected, setSelected] = useState('')
  const [message, setMessage] = useState('')
  const [publishBothFormats, setPublishBothFormats] = useState(true)
  const [scheduleEnabled, setScheduleEnabled] = useState(false)
  const [scheduledDate, setScheduledDate] = useState(() => dayISO())
  const [scheduledTime, setScheduledTime] = useState('06:30')

  const [fbStatus, setFbStatus] = useState<FacebookDiscoveryStatus | null>(null)
  const [publications, setPublications] = useState<FacebookPublicationRecord[]>([])
  const [loading, setLoading] = useState(!preview)
  const [statusError, setStatusError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [switchingPage, setSwitchingPage] = useState(false)
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const b = breakfasts.find((item) => item.id === selected)

  useEffect(() => {
    if (preview) return
    const controller = new AbortController()
    Promise.all([
      fetchFacebookStatus(false, controller.signal),
      fetchFacebookPublications(controller.signal),
    ])
      .then(([status, pubs]) => {
        setFbStatus(status)
        setPublications(pubs)
        setStatusError('')
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setStatusError(err instanceof Error ? err.message : 'Impossible de joindre le service de diffusion Facebook.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [preview])

  async function refreshConnection(refreshPages = true) {
    if (preview) return
    setLoading(true)
    setStatusError('')
    try {
      const [status, pubs] = await Promise.all([
        fetchFacebookStatus(refreshPages),
        fetchFacebookPublications(),
      ])
      setFbStatus(status)
      setPublications(pubs)
      toast(status.connected ? 'Connexion Facebook actualisée.' : 'Statut Facebook actualisé.')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Impossible de joindre le service de diffusion Facebook.'
      setStatusError(msg)
      toast(msg)
    } finally {
      setLoading(false)
    }
  }

  async function handlePageChange(nextPageId: string) {
    if (!fbStatus?.selectedAccount || !nextPageId) return
    setSwitchingPage(true)
    try {
      const saved = await selectFacebookPage(fbStatus.selectedAccount.accountId, nextPageId)
      setFbStatus((prev) => prev ? {
        ...prev,
        selectedPageId: saved.pageId,
        selectedPageName: saved.pageName,
      } : prev)
      toast(`Page Facebook sélectionnée : ${saved.pageName || saved.pageId}`)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Impossible de changer la page Facebook.')
    } finally {
      setSwitchingPage(false)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (preview) {
      toast('En mode aperçu, aucune publication réelle n’est envoyée vers Facebook.')
      return
    }
    if (!fbStatus?.configured || !fbStatus.connected) {
      toast('Configurez d’abord le service de diffusion et connectez votre page Facebook.')
      return
    }

    const canSendDualBreakfast = Boolean(b && b.status === 'Publié' && b.format === 'Vidéo + lecture' && publishBothFormats)
    if (!canSendDualBreakfast && !message.trim()) {
      toast('Rédigez un message avant de publier sur Facebook.')
      return
    }

    setSubmitting(true)
    try {
      const scheduledFor = scheduleEnabled && !canSendDualBreakfast
        ? `${scheduledDate}T${scheduledTime || '06:30'}:00`
        : undefined
      const result = await publishFacebookPost({
        ...(canSendDualBreakfast ? { breakfastId: b!.id, publishBothFormats: true } : { content: message.trim() }),
        ...(b && !canSendDualBreakfast ? { breakfastId: b.id } : {}),
        ...(fbStatus.selectedPageId ? { pageId: fbStatus.selectedPageId } : {}),
        ...(scheduledFor ? { scheduledFor } : {}),
      })
      setPublications((prev) => [
        ...result.publications,
        ...prev.filter((item) => !result.publications.some((created) => created.id === item.id)),
      ])
      log(
        scheduledFor ? 'Publication Facebook programmée' : 'Publication Facebook envoyée',
        b?.title || message.trim().slice(0, 60),
      )
      const okCount = result.publications.filter((p) => p.status === 'published' || p.status === 'scheduled').length
      toast(
        scheduledFor
          ? 'Publication programmée sur Facebook.'
          : `${okCount} publication(s) diffusée(s) sur la page Facebook.`,
      )
      if (!b) setMessage('')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Échec de publication sur Facebook.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleCancelPublication(pub: FacebookPublicationRecord) {
    if (preview) {
      toast('Mode aperçu : aucune diffusion modifiée.')
      return
    }
    setCancellingId(pub.id)
    try {
      const updated = await cancelFacebookPublication(pub.id)
      setPublications((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      log('Diffusion Facebook désactivée', pub.breakfastTitle || pub.content.slice(0, 60))
      toast('Diffusion désactivée.')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Impossible de désactiver la diffusion.')
      fetchFacebookPublications().then(setPublications).catch(() => undefined)
    } finally {
      setCancellingId((current) => (current === pub.id ? null : current))
    }
  }

  async function handleDeletePublication(pub: FacebookPublicationRecord) {
    if (preview) {
      toast('Mode aperçu : aucune diffusion supprimée.')
      return
    }
    setDeletingId(pub.id)
    try {
      await deleteFacebookPublication(pub.id)
      setPublications((prev) => prev.filter((item) => item.id !== pub.id))
      log('Diffusion Facebook supprimée', pub.breakfastTitle || pub.content.slice(0, 60))
      toast('Diffusion supprimée.')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Impossible de supprimer la diffusion.')
    } finally {
      setDeletingId((current) => (current === pub.id ? null : current))
    }
  }

  const pageLabel = preview
    ? 'Koinonia Officiel (Aperçu)'
    : fbStatus?.selectedPageName || fbStatus?.selectedAccount?.displayName || fbStatus?.selectedAccount?.username || 'Page Facebook'

  const connectionBadge = preview
    ? 'Aperçu'
    : loading
      ? 'Vérification…'
      : fbStatus?.connected
        ? 'Connecté'
        : fbStatus?.configured
          ? 'Page manquante'
          : 'Non connecté'

  const showDualCheckbox = Boolean(b && b.status === 'Publié' && b.format === 'Vidéo + lecture')

  return (
    <>
      <PageHeading
        title="Diffusion Facebook"
        description="Publiez directement sur votre page Facebook connectée et suivez vos diffusions."
      >
        {!preview && (
          <Button
            variant="secondary"
            icon={RefreshCw}
            disabled={loading}
            onClick={() => { void refreshConnection(true) }}
          >
            Actualiser la connexion
          </Button>
        )}
      </PageHeading>

      <div className="ws-summary-strip">
        <span className="ws-facebook-mark">f</span>
        <div>
          <strong>
            {fbStatus?.connected
              ? `Page connectée : ${pageLabel}`
              : fbStatus?.configured
                ? 'Service configuré · Aucune page Facebook liée'
                : 'Connexion de la page Facebook'}
          </strong>
          <p>
            {preview
              ? 'Mode aperçu actif. La connexion réelle utilise la configuration serveur Facebook.'
              : statusError
                ? statusError
                : fbStatus?.connected
                  ? 'Chaque Breakfast publié ou arrivé à échéance est diffusé automatiquement sur cette page dans ses formats disponibles.'
                  : fbStatus?.configured
                    ? 'Liez votre page Facebook depuis votre passerelle de diffusion puis cliquez sur Actualiser.'
                    : 'Configurez la passerelle de diffusion Facebook sur le serveur pour activer la publication et l’analyse.'}
          </p>
        </div>
        <Badge status={connectionBadge} />
      </div>

      {!preview && fbStatus?.connected && fbStatus.pages.length > 0 && (
        <Panel title="Page cible Facebook">
          <div className="ws-fb-page-picker">
            <label className="ws-field-label">
              Page Facebook sélectionnée
              <select
                value={fbStatus.selectedPageId ?? ''}
                disabled={switchingPage}
                onChange={(e) => { void handlePageChange(e.target.value) }}
              >
                {fbStatus.pages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}{typeof p.fanCount === 'number' ? ` · ${p.fanCount} abonnés` : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Panel>
      )}

      <div className="ws-editor-grid">
        <Panel
          title="Publier sur Facebook"
          description="Rédigez une publication libre ou diffusez un Breakfast existant."
        >
          <form className="ws-form" onSubmit={handleSubmit}>
            <label className="ws-field-label">
              Breakfast associé (optionnel)
              <select
                value={selected}
                onChange={(e) => {
                  const id = e.target.value
                  setSelected(id)
                  const picked = breakfasts.find((item) => item.id === id)
                  if (picked) {
                    setMessage(formatBreakfastFacebookDraft(picked))
                  }
                }}
              >
                <option value="">Publication libre sans Breakfast</option>
                {breakfasts.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} ({item.format} · {item.status})
                  </option>
                ))}
              </select>
            </label>

            {showDualCheckbox && (
              <label className="ws-switch-row" style={{ cursor: 'pointer' }}>
                <div>
                  <strong>Diffuser les deux formats (Vidéo + Lecture)</strong>
                  <p>Publie automatiquement le post vidéo ET le post lecture/couverture sur la page.</p>
                </div>
                <input
                  type="checkbox"
                  checked={publishBothFormats}
                  onChange={(e) => setPublishBothFormats(e.target.checked)}
                />
              </label>
            )}

            {(!showDualCheckbox || !publishBothFormats) && (
              <>
                <label className="ws-field-label">
                  Message Facebook
                  <textarea
                    rows={6}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Partagez un Breakfast ou annoncez un temps fort de la communauté…"
                  />
                </label>

                <label className="ws-switch-row" style={{ cursor: 'pointer' }}>
                  <div>
                    <strong>Programmer la publication Facebook</strong>
                    <p>Sinon la publication part immédiatement (heure Douala, UTC+1).</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={scheduleEnabled}
                    onChange={(e) => setScheduleEnabled(e.target.checked)}
                  />
                </label>

                {scheduleEnabled && (
                  <div className="ws-inline-fields">
                    <label className="ws-field-label">
                      Date
                      <input
                        type="date"
                        value={scheduledDate}
                        onChange={(e) => setScheduledDate(e.target.value)}
                      />
                    </label>
                    <label className="ws-field-label">
                      Heure (Douala)
                      <input
                        type="time"
                        value={scheduledTime}
                        onChange={(e) => setScheduledTime(e.target.value)}
                      />
                    </label>
                  </div>
                )}
              </>
            )}

            <Button
              type="submit"
              icon={scheduleEnabled && !(showDualCheckbox && publishBothFormats) ? Clock : Send}
              disabled={submitting || (!preview && (!fbStatus?.configured || !fbStatus?.connected))}
            >
              {submitting
                ? 'Diffusion en cours…'
                : showDualCheckbox && publishBothFormats
                  ? 'Diffuser les 2 formats sur Facebook'
                  : scheduleEnabled
                    ? 'Programmer sur Facebook'
                    : 'Publier sur Facebook'}
            </Button>
          </form>
        </Panel>

        <Panel
          title="Aperçu Facebook"
          description="Rendu indicatif de la publication sur la page."
        >
          <div className="ws-social-preview">
            <div>
              <span className="ws-facebook-mark">f</span>
              <div>
                <strong>{pageLabel}</strong>
                <small>Page Facebook connectée</small>
              </div>
            </div>
            {(b?.coverImage || b?.image) && (
              <img src={b.coverImage || b.image} alt={b.title} />
            )}
            <p>
              {showDualCheckbox && publishBothFormats && b
                ? `2 publications préparées :\n1) Vidéo : 🎥 ${b.title}\n2) Lecture${b.coverImage ? ' + couverture' : ''} : 🥐 ${b.title}`
                : message || 'Sélectionnez un Breakfast ou écrivez votre message…'}
            </p>
          </div>
        </Panel>
      </div>

      {!preview && (
        <Panel
          title="Historique des diffusions Facebook"
          description="Suivi des publications manuelles, automatiques et programmées."
        >
          {publications.length ? (
            <div className="ws-table-wrap">
              <table className="ws-table">
                <thead>
                  <tr>
                    <th>Contenu</th>
                    <th>Format</th>
                    <th>Statut</th>
                    <th>Date</th>
                    <th>Lien</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {publications.map((pub) => {
                    const statusLabel =
                      pub.status === 'published'
                        ? 'Publié'
                        : pub.status === 'scheduled'
                          ? 'Programmé'
                          : pub.status === 'failed'
                            ? 'Erreur'
                            : pub.status === 'cancelled'
                              ? 'Désactivé'
                              : 'En attente'
                    const canDisable = pub.status === 'scheduled' || pub.status === 'pending'
                    const canDelete = pub.status === 'failed' || pub.status === 'cancelled'
                    const isBusy = cancellingId === pub.id || deletingId === pub.id
                    const kindLabel =
                      pub.formatKind === 'video'
                        ? 'Vidéo Breakfast'
                        : pub.formatKind === 'reading'
                          ? 'Lecture Breakfast'
                          : 'Manuel'
                    const dateIso = pub.publishedAt || pub.scheduledFor || pub.createdAt
                    return (
                      <tr key={pub.id}>
                        <td>
                          <strong>{pub.breakfastTitle || pub.content.slice(0, 72) || 'Publication Facebook'}</strong>
                          {pub.errorMessage && (
                            <small style={{ display: 'block', color: 'var(--ws-danger, #b42318)' }}>
                              {pub.errorMessage}
                            </small>
                          )}
                        </td>
                        <td>{kindLabel}</td>
                        <td><Badge status={statusLabel} /></td>
                        <td>{formatDate(dateIso.slice(0, 10), true)}</td>
                        <td>
                          {pub.platformPostUrl ? (
                            <a
                              href={pub.platformPostUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="ws-inline-link"
                            >
                              Voir <ExternalLink size={14} />
                            </a>
                          ) : (
                            <span className="ws-muted">—</span>
                          )}
                        </td>
                        <td>
                          {canDisable ? (
                            <Button
                              variant="ghost"
                              icon={Ban}
                              disabled={isBusy}
                              onClick={() => void handleCancelPublication(pub)}
                            >
                              {cancellingId === pub.id ? 'Désactivation…' : 'Désactiver'}
                            </Button>
                          ) : canDelete ? (
                            <Button
                              variant="ghost"
                              icon={Trash2}
                              disabled={isBusy}
                              onClick={() => void handleDeletePublication(pub)}
                            >
                              {deletingId === pub.id ? 'Suppression…' : 'Supprimer'}
                            </Button>
                          ) : (
                            <span className="ws-muted">—</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              title="Aucune diffusion enregistrée"
              description="Vos publications directes, automatiques et programmées sur Facebook apparaîtront ici."
            />
          )}
        </Panel>
      )}
    </>
  )
}
