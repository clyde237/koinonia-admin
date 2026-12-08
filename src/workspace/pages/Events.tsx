import { useState, type FormEvent } from 'react'
import {
  Archive,
  ArchiveRestore,
  CalendarDays,
  Clock3,
  FolderOpen,
  ImagePlus,
  MapPin,
  Pencil,
  Plus,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react'
import {
  archiveAdminEvent,
  createAdminEvent,
  deleteAdminEvent,
  eventStatusLabel,
  restoreAdminEvent,
  setAdminEventFeatured,
  updateAdminEvent,
  type AdminEvent,
  type EventStatus,
} from '../../lib/events-client'
import { importLibraryMedia } from '../../lib/media-library-client'
import { MediaImage, MediaLibraryBrowser } from '../MediaLibraryBrowser'
import { useWorkspace } from '../context'
import { dayISO, formatDate } from '../model'
import {
  Badge,
  Button,
  EmptyState,
  LocalNote,
  Modal,
  PageHeading,
  Panel,
  SearchField,
} from '../ui'

type EventFilter = 'all' | EventStatus

function EventFormModal({
  open,
  editing,
  onClose,
  onSaved,
}: {
  open: boolean
  editing: AdminEvent | null
  onClose: () => void
  onSaved: (event: AdminEvent, isNew: boolean) => void
}) {
  const { toast, user, adminCommunities } = useWorkspace()
  const global = user.permissions.includes('communities:manage')
  const canFeature = user.permissions.includes('events:feature')
  const [communityId, setCommunityId] = useState(editing?.communityId ?? (!global && adminCommunities.length === 1 ? adminCommunities[0].id : ''))
  const [title, setTitle] = useState(editing?.title ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [eventDate, setEventDate] = useState(editing?.eventDate ?? dayISO())
  const [eventTime, setEventTime] = useState(editing?.eventTime ?? '09:00')
  const [location, setLocation] = useState(editing?.location ?? '')
  const [status, setStatus] = useState<'draft' | 'published'>(
    editing?.status === 'published' ? 'published' : 'draft',
  )
  const [featured, setFeatured] = useState(editing?.featured ?? false)
  const [imageSelection, setImageSelection] = useState<string | null | undefined>(undefined)
  const [imagePreview, setImagePreview] = useState(editing?.imageUrl ?? '')
  const [uploadingImage, setUploadingImage] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function uploadPoster(file: File) {
    setError('')
    setUploadingImage(true)
    try {
      const { item } = await importLibraryMedia(file, 'image')
      setImageSelection(item.key)
      setImagePreview(item.url)
      toast('Affiche enregistrée dans la médiathèque.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import de l’affiche impossible.')
    } finally {
      setUploadingImage(false)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      const nextFeatured = status === 'published' ? featured : false
      const payload = {
        title: title.trim(),
        description: description.trim(),
        eventDate,
        eventTime,
        location: location.trim(),
        status,
        ...(canFeature ? { featured: nextFeatured } : {}),
        ...(!editing || global ? { communityId: communityId || null } : {}),
        ...(imageSelection !== undefined ? { image: imageSelection } : {}),
      }
      const saved = editing
        ? await updateAdminEvent(editing.id, payload)
        : await createAdminEvent(payload)
      onSaved(saved, !editing)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={editing ? `Modifier « ${editing.title} »` : 'Créer un événement'}
      >
        <form className="ws-form" onSubmit={submit}>
          {error && <p className="ws-inline-alert" role="alert">{error}</p>}

          <div className="ws-event-poster-field">
            <span>Affiche de l’événement (facultatif)</span>
            <div className="ws-community-photo-row">
              <div className="ws-event-poster-preview">
                {imagePreview ? (
                  <MediaImage src={imagePreview} alt={title || 'Affiche'} />
                ) : (
                  <CalendarDays size={22} />
                )}
              </div>
              <div className="ws-community-photo-actions">
                <label className={`ws-button secondary ${uploadingImage ? 'is-disabled' : ''}`}>
                  <ImagePlus size={16} />
                  {uploadingImage ? 'Import en cours…' : 'Importer une image'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingImage || saving}
                    style={{ display: 'none' }}
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0]
                      event.currentTarget.value = ''
                      if (file) void uploadPoster(file)
                    }}
                  />
                </label>
                <Button
                  type="button"
                  variant="secondary"
                  icon={FolderOpen}
                  disabled={uploadingImage || saving}
                  onClick={() => setLibraryOpen(true)}
                >
                  Médiathèque
                </Button>
                {imagePreview && (
                  <Button
                    type="button"
                    variant="ghost"
                    icon={X}
                    disabled={uploadingImage || saving}
                    onClick={() => {
                      setImageSelection(null)
                      setImagePreview('')
                    }}
                  >
                    Retirer
                  </Button>
                )}
              </div>
            </div>
          </div>

          {(!editing || global) && (
            <label>
              Communauté
              <select className="ws-select" value={communityId} onChange={event => setCommunityId(event.target.value)} required={!global}>
                <option value="">{global ? 'Événement de la plateforme' : 'Choisir une communauté affectée'}</option>
                {adminCommunities.map(community => <option key={community.id} value={community.id}>{community.name}</option>)}
              </select>
            </label>
          )}

          <label>
            Titre
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={3}
              maxLength={140}
              placeholder="Veillée de prière et de louange"
            />
          </label>

          <label>
            Description
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              maxLength={4000}
              placeholder="Détails du programme, intervenants et thème de la rencontre."
            />
          </label>

          <div className="ws-form-row">
            <label>
              Date
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                required
              />
            </label>
            <label>
              Heure (Douala)
              <input
                type="time"
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                required
              />
            </label>
          </div>

          <label>
            Lieu ou lien de rencontre
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
              maxLength={240}
              placeholder="Douala · Salle Koinonia ou lien Zoom/YouTube"
            />
          </label>

          <div className="ws-form-row">
            <label>
              Statut
              <select
                className="ws-select"
                value={status}
                onChange={(e) => {
                  const next = e.target.value as 'draft' | 'published'
                  setStatus(next)
                  if (next !== 'published') setFeatured(false)
                }}
              >
                <option value="published">Publié (visible dans l’app)</option>
                <option value="draft">Brouillon (en préparation)</option>
              </select>
            </label>

            {canFeature && <label className="ws-checkbox-card">
              <input
                type="checkbox"
                checked={featured}
                disabled={status !== 'published'}
                onChange={(e) => setFeatured(e.target.checked)}
              />
              <span>
                <strong>Mettre à la une</strong>
                <small>
                  {status === 'published'
                    ? 'Remplace l’événement actuel « À la une » dans l’app.'
                    : 'Disponible uniquement pour un événement publié.'}
                </small>
              </span>
            </label>}
          </div>

          <div className="ws-modal-actions">
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
              Annuler
            </Button>
            <Button type="submit" disabled={saving || uploadingImage}>
              {saving ? 'Enregistrement…' : editing ? 'Enregistrer' : status === 'published' ? 'Publier l’événement' : 'Enregistrer le brouillon'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={libraryOpen} onClose={() => setLibraryOpen(false)} title="Choisir une affiche dans la médiathèque">
        <MediaLibraryBrowser
          kind="image"
          onSelect={(item) => {
            setImageSelection(item.key)
            setImagePreview(item.url)
            setLibraryOpen(false)
          }}
        />
      </Modal>
    </>
  )
}

export function Events() {
  const {
    user,
    adminCommunities,
    preview,
    data,
    setData,
    adminEvents,
    eventsLoading,
    eventsError,
    reloadEvents,
    upsertAdminEvent,
    removeAdminEvent,
    toast,
    log,
  } = useWorkspace()

  const canFeature = user.permissions.includes('events:feature')
  const canDelete = user.permissions.includes('events:delete')
  const canCreate = user.permissions.includes('communities:manage') || adminCommunities.length > 0
  const communityNames = new Map(adminCommunities.map(community => [community.id, community.name]))

  const [filter, setFilter] = useState<EventFilter>('all')
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AdminEvent | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<AdminEvent | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  if (preview) {
    return (
      <>
        <PageHeading
          title="Événements"
          description="Créer des rendez-vous pour vivre la communion."
        >
          <Button icon={Plus} onClick={() => setModalOpen(true)}>
            Préparer un événement
          </Button>
        </PageHeading>
        <div className="ws-events-grid">
          {data.events.map((event) => (
            <article className="ws-event-card" key={event.id}>
              <div className="ws-event-date">
                <CalendarDays size={25} />
                <strong>{event.date.slice(-2)}</strong>
                <span>
                  {new Date(event.date + 'T12:00').toLocaleDateString('fr-FR', { month: 'long' })}
                </span>
              </div>
              <div>
                <Badge status={event.status} />
                <h2>{event.title}</h2>
                <p>{event.description}</p>
                <div className="ws-event-meta">
                  <span><Clock3 size={15} />{event.time} · Douala</span>
                  <span><MapPin size={15} />{event.location}</span>
                </div>
              </div>
            </article>
          ))}
        </div>
        <LocalNote />
        <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Préparer un événement (aperçu)">
          <form
            className="ws-form"
            onSubmit={(e) => {
              e.preventDefault()
              const f = new FormData(e.currentTarget)
              setData((d) => ({
                ...d,
                events: [
                  {
                    id: crypto.randomUUID(),
                    title: String(f.get('title')),
                    description: String(f.get('description')),
                    date: String(f.get('date')),
                    time: String(f.get('time')),
                    location: String(f.get('location')),
                    status: 'Brouillon' as const,
                  },
                  ...d.events,
                ],
              }))
              setModalOpen(false)
              toast('Événement enregistré localement (mode aperçu).')
            }}
          >
            <label>Titre<input name="title" required minLength={3} /></label>
            <label>Description<textarea rows={3} name="description" required /></label>
            <div className="ws-form-row">
              <label>Date<input name="date" type="date" defaultValue={dayISO()} required /></label>
              <label>Heure<input name="time" type="time" defaultValue="09:00" required /></label>
            </div>
            <label>Lieu<input name="location" required /></label>
            <div className="ws-modal-actions">
              <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Annuler</Button>
              <Button type="submit">Enregistrer</Button>
            </div>
          </form>
        </Modal>
      </>
    )
  }

  const query = search.trim().toLowerCase()
  const filteredEvents = adminEvents.filter((event) => {
    if (filter !== 'all' && event.status !== filter) return false
    if (!query) return true
    return (
      event.title.toLowerCase().includes(query) ||
      event.location.toLowerCase().includes(query) ||
      event.description.toLowerCase().includes(query)
    )
  })

  const counts = {
    all: adminEvents.length,
    published: adminEvents.filter((e) => e.status === 'published').length,
    draft: adminEvents.filter((e) => e.status === 'draft').length,
    archived: adminEvents.filter((e) => e.status === 'archived').length,
  }

  async function runAction(id: string, action: () => Promise<AdminEvent>, successMessage: string, logAction: string) {
    setBusyId(id)
    try {
      const updated = await action()
      upsertAdminEvent(updated)
      log(logAction, updated.title)
      toast(successMessage)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action impossible.')
    } finally {
      setBusyId(null)
    }
  }

  async function confirmRemoval() {
    if (!confirmDelete) return
    const target = confirmDelete
    setBusyId(target.id)
    try {
      await deleteAdminEvent(target.id)
      removeAdminEvent(target.id)
      log('Événement supprimé', target.title)
      toast(`« ${target.title} » a été supprimé définitivement.`)
      setConfirmDelete(null)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Suppression impossible.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <PageHeading
        title="Événements"
        description="Créer, publier, mettre à la une, archiver et organiser les rendez-vous Koinonia."
      >
        <Button
          icon={Plus}
          disabled={!canCreate}
          onClick={() => {
            setEditing(null)
            setModalOpen(true)
          }}
        >
          Créer un événement
        </Button>
      </PageHeading>

      {!canCreate && <p className="ws-field-hint">Un administrateur doit vous affecter à une communauté pour créer un événement.</p>}

      <div className="ws-toolbar">
        <div className="ws-filter-tabs" role="tablist" aria-label="Filtrer par statut">
          {(
            [
              ['all', `Tous (${counts.all})`],
              ['published', `Publiés (${counts.published})`],
              ['draft', `Brouillons (${counts.draft})`],
              ['archived', `Archivés (${counts.archived})`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={filter === value}
              className={`ws-filter-tab ${filter === value ? 'active' : ''}`}
              onClick={() => setFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Rechercher un événement ou un lieu…"
        />
      </div>

      {eventsError && (
        <Panel>
          <p className="ws-inline-alert" role="alert">{eventsError}</p>
          <Button variant="secondary" onClick={reloadEvents}>Réessayer</Button>
        </Panel>
      )}

      {eventsLoading && !adminEvents.length ? (
        <Panel>
          <p style={{ color: 'var(--ws-muted)' }}>Chargement des événements…</p>
        </Panel>
      ) : filteredEvents.length ? (
        <div className="ws-events-grid">
          {filteredEvents.map((event) => {
            const busy = busyId === event.id
            const statusText = eventStatusLabel(event.status)
            return (
              <article
                className={`ws-event-card ${event.featured ? 'is-featured' : ''}`}
                key={event.id}
              >
                <div className="ws-event-visual">
                  {event.imageUrl ? (
                    <div className="ws-event-cover">
                      <MediaImage src={event.imageUrl} alt={event.title} />
                    </div>
                  ) : (
                    <div className="ws-event-date">
                      <CalendarDays size={24} />
                      <strong>{event.eventDate.slice(-2)}</strong>
                      <span>
                        {new Date(event.eventDate + 'T12:00').toLocaleDateString('fr-FR', {
                          month: 'long',
                        })}
                      </span>
                    </div>
                  )}
                </div>

                <div>
                  <div className="ws-event-badges">
                    <Badge status={statusText} />
                    {event.featured && (
                      <span className="ws-featured-pill">
                        <Star size={12} fill="currentColor" />
                        À la une
                      </span>
                    )}
                  </div>

                  <h2>{event.title}</h2>
                  <p>{event.description}</p>

                  <div className="ws-event-meta">
                    <span>
                      <CalendarDays size={15} />
                      {formatDate(event.eventDate, true)}
                    </span>
                    <span>
                      <Clock3 size={15} />
                      {event.eventTime} · Douala
                    </span>
                    <span>
                      <MapPin size={15} />
                      {event.location}
                    </span>
                  </div>

                  <p className="ws-muted">{event.communityId ? communityNames.get(event.communityId) : 'Événement de la plateforme'}</p>
                  <div className="ws-event-actions">
                    <Button
                      variant="secondary"
                      icon={Pencil}
                      disabled={busy}
                      onClick={() => {
                        setEditing(event)
                        setModalOpen(true)
                      }}
                    >
                      Modifier
                    </Button>

                    {event.status === 'draft' && (
                      <Button
                        icon={Send}
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            event.id,
                            () => updateAdminEvent(event.id, { status: 'published' }),
                            `« ${event.title} » est publié dans l’application.`,
                            'Événement publié',
                          )
                        }
                      >
                        Publier
                      </Button>
                    )}

                    {canFeature && event.status === 'published' && (
                      <Button
                        variant={event.featured ? 'primary' : 'secondary'}
                        icon={Star}
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            event.id,
                            () => setAdminEventFeatured(event.id, !event.featured),
                            !event.featured
                              ? `« ${event.title} » est maintenant À la une.`
                              : `« ${event.title} » a été retiré de la une.`,
                            !event.featured ? 'Événement mis à la une' : 'Événement retiré de la une',
                          )
                        }
                      >
                        {event.featured ? 'Retirer de la une' : 'Mettre à la une'}
                      </Button>
                    )}

                    {event.status === 'published' && (
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            event.id,
                            () => updateAdminEvent(event.id, { status: 'draft', featured: false }),
                            `« ${event.title} » a été remis en brouillon.`,
                            'Événement remis en brouillon',
                          )
                        }
                      >
                        Brouillon
                      </Button>
                    )}

                    {event.status !== 'archived' ? (
                      <Button
                        variant="ghost"
                        icon={Archive}
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            event.id,
                            () => archiveAdminEvent(event.id),
                            `« ${event.title} » a été archivé.`,
                            'Événement archivé',
                          )
                        }
                      >
                        Archiver
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        icon={ArchiveRestore}
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            event.id,
                            () => restoreAdminEvent(event.id, 'draft'),
                            `« ${event.title} » a été restauré en brouillon.`,
                            'Événement restauré',
                          )
                        }
                      >
                        Restaurer
                      </Button>
                    )}

                    {canDelete && <Button
                      variant="ghost"
                      icon={Trash2}
                      disabled={busy}
                      onClick={() => setConfirmDelete(event)}
                    >
                      Supprimer
                    </Button>}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <Panel>
          <EmptyState
            title={adminEvents.length ? 'Aucun événement ne correspond à ce filtre' : 'Aucun événement enregistré'}
            description={
              adminEvents.length
                ? 'Modifiez la recherche ou le filtre de statut pour voir vos événements.'
                : 'Créez un premier rendez-vous et publiez-le pour l’afficher dans Koinonia.'
            }
          >
            {!adminEvents.length && (
              <Button
                icon={Plus}
                onClick={() => {
                  setEditing(null)
                  setModalOpen(true)
                }}
              >
                Créer un événement
              </Button>
            )}
          </EmptyState>
        </Panel>
      )}

      {modalOpen && (
        <EventFormModal
          key={editing?.id ?? 'new'}
          open={modalOpen}
          editing={editing}
          onClose={() => {
            setModalOpen(false)
            setEditing(null)
          }}
          onSaved={(saved, isNew) => {
            upsertAdminEvent(saved)
            log(isNew ? 'Événement créé' : 'Événement modifié', saved.title)
            toast(
              isNew
                ? saved.status === 'published'
                  ? `« ${saved.title} » a été publié.`
                  : `Brouillon « ${saved.title} » enregistré.`
                : `« ${saved.title} » a été mis à jour.`,
            )
            setModalOpen(false)
            setEditing(null)
          }}
        />
      )}

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Supprimer définitivement l’événement"
      >
        <p style={{ marginBottom: 18 }}>
          Voulez-vous vraiment supprimer <strong>{confirmDelete?.title}</strong> ? Cette action est irréversible.
        </p>
        <div className="ws-modal-actions">
          <Button variant="secondary" onClick={() => setConfirmDelete(null)} disabled={Boolean(busyId)}>
            Annuler
          </Button>
          <Button variant="danger" onClick={() => void confirmRemoval()} disabled={Boolean(busyId)}>
            {busyId ? 'Suppression…' : 'Supprimer définitivement'}
          </Button>
        </div>
      </Modal>
    </>
  )
}
