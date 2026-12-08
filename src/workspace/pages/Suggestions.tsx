import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Bug,
  Check,
  CheckSquare,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  Lightbulb,
  RefreshCw,
  Square,
  Trash2,
} from 'lucide-react'
import {
  deleteAdminSuggestion,
  fetchAdminSuggestion,
  suggestionKindLabel,
  suggestionStatusLabel,
  suggestionTargetLabel,
  updateAdminSuggestionStatus,
  type AdminSuggestion,
  type SuggestionKind,
  type SuggestionStatus,
  type SuggestionTarget,
} from '../../lib/suggestions-client'
import { useWorkspace } from '../context'
import {
  Badge,
  Button,
  EmptyState,
  LocalNote,
  Modal,
  PageHeading,
  Panel,
  SearchField,
  WLink,
} from '../ui'

type SuggestionTab = SuggestionStatus
type TargetFilter = 'all' | SuggestionTarget
type KindFilter = 'all' | SuggestionKind

function formatDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date inconnue'
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Douala',
  }).format(date)
}

export function Suggestions() {
  const {
    adminSuggestions,
    suggestionsLoading,
    suggestionsError,
    reloadSuggestions,
    upsertAdminSuggestion,
    removeAdminSuggestion,
    preview,
    toast,
    log,
  } = useWorkspace()

  const [tab, setTab] = useState<SuggestionTab>('pending')
  const [query, setQuery] = useState('')
  const [targetFilter, setTargetFilter] = useState<TargetFilter>('all')
  const [kindFilter, setKindFilter] = useState<KindFilter>('all')
  const [busyId, setBusyId] = useState('')
  const [confirmDelete, setConfirmDelete] = useState<AdminSuggestion | null>(null)

  const pendingCount = useMemo(
    () => adminSuggestions.filter((item) => item.status === 'pending').length,
    [adminSuggestions],
  )
  const doneCount = useMemo(
    () => adminSuggestions.filter((item) => item.status === 'done').length,
    [adminSuggestions],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return adminSuggestions.filter((item) => {
      if (item.status !== tab) return false
      if (targetFilter !== 'all' && item.target !== targetFilter) return false
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false
      if (!q) return true
      return `${item.referenceCode} ${item.description} ${item.proposedSolution}`.toLowerCase().includes(q)
    })
  }, [adminSuggestions, tab, targetFilter, kindFilter, query])

  async function copyPortalLink() {
    const url = `${window.location.origin}/retours`
    try {
      await navigator.clipboard.writeText(url)
      toast(`Lien copié : ${url}`)
    } catch {
      toast(`Partagez ce lien aux testeurs : ${url}`)
    }
  }

  async function setItemStatus(item: AdminSuggestion, nextStatus: SuggestionStatus) {
    if (preview) {
      upsertAdminSuggestion({
        ...item,
        status: nextStatus,
        resolvedAt: nextStatus === 'done' ? new Date().toISOString() : undefined,
      })
      log(
        nextStatus === 'done' ? 'Suggestion archivée (aperçu)' : 'Suggestion réouverte (aperçu)',
        item.referenceCode,
      )
      toast(
        nextStatus === 'done'
          ? 'Suggestion marquée comme faite et déplacée dans Archives.'
          : 'Suggestion replacée dans À traiter.',
      )
      return
    }

    setBusyId(item.id)
    try {
      const updated = await updateAdminSuggestionStatus(item.id, nextStatus)
      upsertAdminSuggestion(updated)
      log(
        nextStatus === 'done' ? 'Suggestion marquée comme faite' : 'Suggestion réouverte',
        item.referenceCode,
      )
      toast(
        nextStatus === 'done'
          ? `« #${item.referenceCode} » déplacée dans Archives.`
          : `« #${item.referenceCode} » replacée dans À traiter.`,
      )
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Mise à jour impossible.')
    } finally {
      setBusyId('')
    }
  }

  async function confirmRemove() {
    if (!confirmDelete) return
    const target = confirmDelete
    if (preview) {
      removeAdminSuggestion(target.id)
      log('Suggestion supprimée (aperçu)', target.referenceCode)
      setConfirmDelete(null)
      toast('Suggestion retirée de l’aperçu.')
      return
    }

    setBusyId(target.id)
    try {
      await deleteAdminSuggestion(target.id)
      removeAdminSuggestion(target.id)
      log('Suggestion supprimée', target.referenceCode)
      setConfirmDelete(null)
      toast(`Suggestion #${target.referenceCode} supprimée définitivement.`)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Suppression impossible.')
      setConfirmDelete(null)
    } finally {
      setBusyId('')
    }
  }

  return (
    <>
      <PageHeading
        title="Suggestions bêta"
        description="Retours des testeurs soumis via le portail public /retours."
      >
        <Button variant="secondary" icon={Copy} onClick={copyPortalLink}>
          Copier /retours
        </Button>
        <a
          href="/retours"
          target="_blank"
          rel="noreferrer"
          className="ws-button secondary"
        >
          <ExternalLink size={17} aria-hidden="true" />
          Ouvrir le portail
        </a>
        {!preview && (
          <Button
            variant="ghost"
            icon={RefreshCw}
            onClick={reloadSuggestions}
            disabled={suggestionsLoading}
          >
            Actualiser
          </Button>
        )}
      </PageHeading>

      {preview && <LocalNote />}
      {suggestionsError && (
        <p className="ws-inline-alert" role="alert">
          {suggestionsError}
        </p>
      )}

      <div className="ws-suggestions-bar">
        <div className="ws-tabs" role="tablist" aria-label="Classement des suggestions">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'pending'}
            onClick={() => setTab('pending')}
          >
            À traiter
            <span>{pendingCount}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'done'}
            onClick={() => setTab('done')}
          >
            Archives
            <span>{doneCount}</span>
          </button>
        </div>

        <div className="ws-suggestions-filters">
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Rechercher par description ou #SUG…"
          />
          <select
            className="ws-select"
            aria-label="Filtrer par cible"
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value as TargetFilter)}
          >
            <option value="all">Toutes les cibles</option>
            <option value="app">App mobile</option>
            <option value="admin">Admin</option>
            <option value="other">Autre</option>
          </select>
          <select
            className="ws-select"
            aria-label="Filtrer par type"
            value={kindFilter}
            onChange={(e) => setKindFilter(e.target.value as KindFilter)}
          >
            <option value="all">Tous les types</option>
            <option value="bug">Bug / Problème</option>
            <option value="improvement">Amélioration</option>
          </select>
        </div>
      </div>

      {suggestionsLoading && !adminSuggestions.length ? (
        <Panel>
          <p className="ws-empty-text">Chargement des suggestions…</p>
        </Panel>
      ) : !filtered.length ? (
        <EmptyState
          title={
            tab === 'pending'
              ? 'Aucune suggestion en attente'
              : 'Aucune suggestion archivée'
          }
          description={
            tab === 'pending'
              ? 'Dès qu’un testeur soumettra un retour sur /retours, il apparaîtra ici.'
              : 'Les suggestions marquées comme faites sont automatiquement rangées ici.'
          }
        />
      ) : (
        <Panel className="ws-suggestions-panel">
          <ul className="ws-suggestions-list">
            {filtered.map((item) => {
              const isBusy = busyId === item.id
              return (
                <li key={item.id} className="ws-suggestion-row">
                  <button
                    type="button"
                    className="ws-suggestion-check"
                    disabled={isBusy}
                    aria-label={
                      item.status === 'pending'
                        ? `Marquer #${item.referenceCode} comme fait`
                        : `Réouvrir #${item.referenceCode}`
                    }
                    title={
                      item.status === 'pending'
                        ? 'Marquer comme fait (archiver)'
                        : 'Replacer dans À traiter'
                    }
                    onClick={() =>
                      setItemStatus(item, item.status === 'pending' ? 'done' : 'pending')
                    }
                  >
                    {item.status === 'done' ? (
                      <CheckSquare size={20} />
                    ) : (
                      <Square size={20} />
                    )}
                  </button>

                  <div className="ws-suggestion-main">
                    <div className="ws-suggestion-meta">
                      <span className="ws-suggestion-ref">#{item.referenceCode}</span>
                      <Badge status={item.kind === 'bug' ? 'Erreur' : 'Publié'}>
                        {item.kind === 'bug' ? <Bug size={12} /> : <Lightbulb size={12} />}
                        {suggestionKindLabel(item.kind)}
                      </Badge>
                      <Badge>{suggestionTargetLabel(item.target)}</Badge>
                      {item.hasImage && (
                        <span className="ws-suggestion-chip">
                          <ImageIcon size={13} />
                          Capture
                        </span>
                      )}
                      {!!item.proposedSolution.trim() && (
                        <span className="ws-suggestion-chip">Solution proposée</span>
                      )}
                      <small>{formatDateTime(item.createdAt)}</small>
                    </div>

                    <WLink to={`/suggestions/${item.id}`} className="ws-suggestion-link">
                      <p className="ws-suggestion-excerpt">{item.description}</p>
                    </WLink>
                  </div>

                  <div className="ws-row-actions">
                    {item.status === 'pending' ? (
                      <Button
                        variant="secondary"
                        icon={Check}
                        disabled={isBusy}
                        onClick={() => setItemStatus(item, 'done')}
                      >
                        {isBusy ? 'En cours…' : 'Marquer fait'}
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant="secondary"
                          icon={ArchiveRestore}
                          disabled={isBusy}
                          onClick={() => setItemStatus(item, 'pending')}
                        >
                          Réouvrir
                        </Button>
                        <button
                          type="button"
                          className="ws-icon"
                          disabled={isBusy}
                          aria-label={`Supprimer #${item.referenceCode}`}
                          onClick={() => setConfirmDelete(item)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </>
                    )}
                    <WLink to={`/suggestions/${item.id}`} className="ws-button ghost">
                      Détails
                    </WLink>
                  </div>
                </li>
              )
            })}
          </ul>
        </Panel>
      )}

      <Modal
        open={!!confirmDelete}
        onClose={() => !busyId && setConfirmDelete(null)}
        title="Supprimer définitivement cette suggestion ?"
        description={
          confirmDelete
            ? `La suggestion #${confirmDelete.referenceCode} et son éventuelle capture d’écran seront supprimées définitivement.`
            : ''
        }
      >
        <div className="ws-modal-actions">
          <Button variant="secondary" disabled={!!busyId} onClick={() => setConfirmDelete(null)}>
            Annuler
          </Button>
          <Button variant="danger" disabled={!!busyId} icon={Trash2} onClick={confirmRemove}>
            {busyId ? 'Suppression…' : 'Supprimer définitivement'}
          </Button>
        </div>
      </Modal>
    </>
  )
}

export function SuggestionDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const {
    adminSuggestions,
    upsertAdminSuggestion,
    removeAdminSuggestion,
    preview,
    toast,
    log,
  } = useWorkspace()

  const cached = adminSuggestions.find((entry) => entry.id === id)
  const [loaded, setLoaded] = useState<AdminSuggestion | undefined>(cached)
  const [loading, setLoading] = useState(!cached && !preview && Boolean(id))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [zoomImage, setZoomImage] = useState(false)

  const item = cached ?? loaded

  useEffect(() => {
    if (cached || preview || !id) return
    const controller = new AbortController()
    void fetchAdminSuggestion(id, controller.signal)
      .then((found) => {
        if (!controller.signal.aborted) {
          setLoaded(found)
          upsertAdminSuggestion(found)
        }
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) setError(err.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [id, cached, preview, upsertAdminSuggestion])

  async function toggleStatus() {
    if (!item || busy) return
    const nextStatus: SuggestionStatus = item.status === 'pending' ? 'done' : 'pending'
    if (preview) {
      const updated: AdminSuggestion = {
        ...item,
        status: nextStatus,
        resolvedAt: nextStatus === 'done' ? new Date().toISOString() : undefined,
      }
      setLoaded(updated)
      upsertAdminSuggestion(updated)
      toast(nextStatus === 'done' ? 'Suggestion archivée.' : 'Suggestion réouverte.')
      return
    }

    setBusy(true)
    try {
      const updated = await updateAdminSuggestionStatus(item.id, nextStatus)
      setLoaded(updated)
      upsertAdminSuggestion(updated)
      log(
        nextStatus === 'done' ? 'Suggestion marquée comme faite' : 'Suggestion réouverte',
        item.referenceCode,
      )
      toast(
        nextStatus === 'done'
          ? 'Suggestion marquée comme faite et déplacée dans Archives.'
          : 'Suggestion replacée dans À traiter.',
      )
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action impossible.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!item || busy) return
    if (preview) {
      removeAdminSuggestion(item.id)
      setConfirmDelete(false)
      toast('Suggestion retirée de l’aperçu.')
      navigate('/suggestions?apercu=1')
      return
    }

    setBusy(true)
    try {
      await deleteAdminSuggestion(item.id)
      removeAdminSuggestion(item.id)
      log('Suggestion supprimée', item.referenceCode)
      setConfirmDelete(false)
      toast(`Suggestion #${item.referenceCode} supprimée.`)
      navigate('/suggestions')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Suppression impossible.')
      setConfirmDelete(false)
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <Panel>
        <p className="ws-empty-text">Chargement du détail de la suggestion…</p>
      </Panel>
    )
  }

  if (!item) {
    return (
      <EmptyState
        title="Suggestion introuvable"
        description={error || 'Cette suggestion n’existe plus ou a déjà été supprimée.'}
      >
        <WLink to="/suggestions" className="ws-button primary">
          <ArrowLeft size={16} />
          Retour aux suggestions
        </WLink>
      </EmptyState>
    )
  }

  return (
    <>
      <PageHeading
        eyebrow={`#${item.referenceCode}`}
        title={suggestionKindLabel(item.kind)}
        description={`Cible : ${suggestionTargetLabel(item.target)} · Soumise le ${formatDateTime(item.createdAt)}`}
      >
        <WLink to="/suggestions" className="ws-button ghost">
          <ArrowLeft size={17} aria-hidden="true" />
          Retour à la liste
        </WLink>
        <Button
          variant={item.status === 'pending' ? 'primary' : 'secondary'}
          icon={item.status === 'pending' ? Archive : ArchiveRestore}
          disabled={busy}
          onClick={toggleStatus}
        >
          {item.status === 'pending' ? 'Marquer comme fait' : 'Réouvrir'}
        </Button>
        <Button
          variant="danger"
          icon={Trash2}
          disabled={busy}
          onClick={() => setConfirmDelete(true)}
        >
          Supprimer
        </Button>
      </PageHeading>

      <div className="ws-suggestion-detail-grid">
        <Panel title="Description">
          <div className="ws-suggestion-badges">
            <Badge status={item.status === 'done' ? 'Publié' : 'En attente'}>
              {suggestionStatusLabel(item.status)}
            </Badge>
            <Badge status={item.kind === 'bug' ? 'Erreur' : 'Publié'}>
              {suggestionKindLabel(item.kind)}
            </Badge>
            <Badge>{suggestionTargetLabel(item.target)}</Badge>
          </div>
          <p className="ws-suggestion-body">{item.description}</p>
          {item.resolvedAt && (
            <p className="ws-field-hint">
              Traitée et archivée le {formatDateTime(item.resolvedAt)}.
            </p>
          )}
        </Panel>

        <Panel title="Solution proposée">
          {item.proposedSolution.trim() ? (
            <p className="ws-suggestion-body">{item.proposedSolution}</p>
          ) : (
            <p className="ws-field-hint">Le testeur n’a pas renseigné de solution proposée.</p>
          )}
        </Panel>

        {item.hasImage && item.imageUrl && (
          <Panel title="Capture d’écran jointe" className="ws-suggestion-media-panel">
            <button
              type="button"
              className="ws-suggestion-image-trigger"
              onClick={() => setZoomImage(true)}
              aria-label="Agrandir la capture d’écran"
            >
              <img src={item.imageUrl} alt={`Capture pour #${item.referenceCode}`} />
            </button>
            <div className="ws-suggestion-image-actions">
              <a
                href={item.imageUrl}
                target="_blank"
                rel="noreferrer"
                className="ws-button secondary"
              >
                <ExternalLink size={16} aria-hidden="true" />
                Ouvrir l’image dans un onglet
              </a>
            </div>
          </Panel>
        )}
      </div>

      <Modal
        open={confirmDelete}
        onClose={() => !busy && setConfirmDelete(false)}
        title="Supprimer définitivement cette suggestion ?"
        description={`#${item.referenceCode} et son image associée sur Cloudflare R2 seront définitivement supprimées.`}
      >
        <div className="ws-modal-actions">
          <Button variant="secondary" disabled={busy} onClick={() => setConfirmDelete(false)}>
            Annuler
          </Button>
          <Button variant="danger" disabled={busy} icon={Trash2} onClick={handleDelete}>
            {busy ? 'Suppression…' : 'Confirmer la suppression'}
          </Button>
        </div>
      </Modal>

      <Modal
        open={zoomImage}
        onClose={() => setZoomImage(false)}
        title={`Capture d’écran · #${item.referenceCode}`}
        wide
      >
        {item.imageUrl && (
          <img
            className="ws-suggestion-zoom"
            src={item.imageUrl}
            alt={`Capture agrandie pour #${item.referenceCode}`}
          />
        )}
      </Modal>
    </>
  )
}
