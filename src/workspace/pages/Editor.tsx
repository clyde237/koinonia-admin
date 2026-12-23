import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Check,
  Eye,
  FileText,
  ImagePlus,
  Save,
  Send,
  Trash2,
  Video,
  X,
} from 'lucide-react'
import {
  deleteAdminBreakfast,
  formatFileSize,
  formatToApi,
  saveAdminBreakfast,
  statusToApi,
  type BreakfastMediaSelection,
} from '../../lib/breakfasts-client'
import { useWorkspace } from '../context'
import { MediaImage, MediaLibraryBrowser } from '../MediaLibraryBrowser'
import { MediaUploadProgressList } from '../MediaUploadProgress'
import type { LibraryMedia } from '../../lib/media-library-client'
import { isUploadTaskActive, type UploadTask } from '../../lib/upload-queue'
import {
  DEFAULT_BREAKFAST_AUTHOR,
  DEFAULT_BREAKFAST_TIME,
  dayISO,
  formatDate,
  isValidCalendarDate,
  resolveBreakfastAuthor,
  scheduledTimestampMs,
  timeNowISO,
  validateBreakfast,
  type Breakfast,
  type PublicationStatus,
} from '../model'
import {
  Badge,
  Button,
  EmptyState,
  LocalNote,
  Modal,
  PageHeading,
  Panel,
  WLink,
} from '../ui'

export function Editor() {
  const { id } = useParams()
  const { breakfasts, catalogueLoading } = useWorkspace()
  const original = breakfasts.find((b) => b.id === id)
  if (id && !original && catalogueLoading)
    return (
      <p role="status" className="ws-loading">
        Chargement du Breakfast…
      </p>
    )
  if (id && !original)
    return (
      <EmptyState
        title="Ce Breakfast est introuvable"
        description="Il a peut-être été retiré de cet espace."
      >
        <WLink to="/breakfasts" className="ws-button primary">
          Revenir aux Breakfasts
        </WLink>
      </EmptyState>
    )
  return <EditorForm key={id ?? 'new'} original={original} />
}

function EditorForm({ original }: { original?: Breakfast }) {
  const [searchParams] = useSearchParams()
  const requestedDate = searchParams.get('date') ?? ''
  const initialDate = isValidCalendarDate(requestedDate) ? requestedDate : dayISO()
  const {
    setData,
    preview,
    toast,
    log,
    user,
    r2Status,
    uploadTasks,
    enqueueMediaUploads,
    cancelMediaUpload,
    dismissMediaUpload,
    upsertCatalogueItem,
    removeCatalogueItem,
  } = useWorkspace()
  const [draft, setDraft] = useState<Breakfast>(() =>
    original
      ? { ...original, tags: [...original.tags] }
      : {
          id: crypto.randomUUID(),
          title: '',
          summary: '',
          text: '',
          prayer: '',
          author: DEFAULT_BREAKFAST_AUTHOR,
          reference: '',
          scriptureText: '',
          dailyVerseRef: '',
          dailyVerseRefEn: '',
          date: initialDate,
          time: DEFAULT_BREAKFAST_TIME,
          status: 'Brouillon',
          format: 'Vidéo + lecture',
          image: '',
          tags: [],
          source: preview ? 'local' : 'catalogue',
        },
  )
  const [dateEdited, setDateEdited] = useState(false)
  const [timeEdited, setTimeEdited] = useState(false)
  const [tab, setTab] = useState('Contenu'),
    [showPreview, setShowPreview] = useState(false),
    [error, setError] = useState(''),
    [dirty, setDirty] = useState(false),
    [saving, setSaving] = useState(false),
    [confirmDelete, setConfirmDelete] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const [picker, setPicker] = useState<'video' | 'pdf' | 'cover' | null>(null)
  const [selectedVideoJobId, setSelectedVideoJobId] = useState<string | undefined>(original?.pendingVideoJob?.id)
  const [selection, setSelection] = useState<Partial<Record<NonNullable<typeof picker>, LibraryMedia>>>({})
  const liveVideoTask = selectedVideoJobId
    ? uploadTasks.find((task) => task.jobId === selectedVideoJobId)
    : undefined
  const video = selection.video ?? (liveVideoTask?.phase === 'completed' ? liveVideoTask.item : undefined)
  const pdf = selection.pdf
  const cover = selection.cover
  const videoUrl = video?.url ?? draft.videoUrl
  const coverUrl = cover?.url ?? draft.coverImage
  const hasPendingVideoJob = Boolean(
    !video && (
      (liveVideoTask && isUploadTaskActive(liveVideoTask)) ||
      (draft.pendingVideoJob && draft.pendingVideoJob.status !== 'failed')
    ),
  )

  function selectMedia(item: LibraryMedia) {
    if (!picker) return
    if (picker === 'video') setSelectedVideoJobId(undefined)
    setSelection(current => ({ ...current, [picker]: item }))
    setDirty(true)
    setPicker(null)
  }

  function selectPendingVideoTask(task: UploadTask) {
    if (task.phase === 'completed' && task.item) {
      setSelectedVideoJobId(undefined)
      setSelection(current => ({ ...current, video: task.item }))
    } else if (task.jobId) {
      setSelection(current => ({ ...current, video: undefined }))
      setSelectedVideoJobId(task.jobId)
    }
    setDirty(true)
    setPicker(null)
  }
  const [tagsText, setTagsText] = useState(draft.tags.join(', '))
  const navigate = useNavigate()

  const canSchedule = user.permissions.includes('breakfasts:schedule')
  const canPublish = user.permissions.includes('breakfasts:publish')
  const isEditingPublished = original?.status === 'Publié'

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty && !saving) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, saving])

  const patch = (data: Partial<Breakfast>) => {
    setDraft((d) => ({ ...d, ...data }))
    setDirty(true)
    if (data.date !== undefined) setDateEdited(true)
    if (data.time !== undefined) setTimeEdited(true)
    if (data.date !== undefined || data.time !== undefined) setNowMs(Date.now())
  }

  async function submitWithStatus(e: FormEvent, targetStatus: PublicationStatus) {
    e.preventDefault()
    if (saving) return
    setError('')

    const tags = tagsText
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean)

    const isFreshPublication = targetStatus === 'Publié' && (!original || original.status !== 'Publié')
    const effectiveDate = isFreshPublication && !dateEdited ? dayISO() : draft.date
    const effectiveTime = isFreshPublication && !timeEdited ? timeNowISO() : (draft.time || DEFAULT_BREAKFAST_TIME)

    const candidate: Breakfast = {
      ...draft,
      author: resolveBreakfastAuthor(draft.author),
      date: effectiveDate,
      time: effectiveTime,
      tags,
      status: targetStatus,
    }

    const problem = validateBreakfast(candidate)
    if (problem) {
      setError(problem)
      return
    }

    if (
      (draft.format === 'Vidéo' || draft.format === 'Vidéo + lecture') &&
      targetStatus === 'Publié' &&
      !video &&
      !draft.hasVideo &&
      !draft.videoUrl &&
      hasPendingVideoJob
    ) {
      setError('La vidéo est encore en cours de traitement. Enregistrez en brouillon ou cliquez sur « Programmer la publication » : elle se publiera automatiquement dès qu’elle sera prête.')
      return
    }

    if (
      (draft.format === 'Vidéo' || draft.format === 'Vidéo + lecture') &&
      (targetStatus === 'Publié' || targetStatus === 'Programmé') &&
      !video &&
      !draft.hasVideo &&
      !draft.videoUrl &&
      !hasPendingVideoJob
    ) {
      setError('Ajoutez ou lancez l’import d’un fichier vidéo dans l’onglet « Vidéo & documents » avant de publier au format vidéo.')
      return
    }

    if (preview) {
      const stamp = new Date().toISOString()
      const localItem: Breakfast = {
        ...candidate,
        id: original?.source === 'catalogue' ? crypto.randomUUID() : draft.id,
        source: 'local',
        createdAt: original?.createdAt ?? stamp,
        updatedAt: stamp,
      }
      setData((d) => ({
        ...d,
        breakfasts: [localItem, ...d.breakfasts.filter((b) => b.id !== localItem.id)],
      }))
      log(
        targetStatus === 'Programmé'
          ? 'Programmation préparée'
          : targetStatus === 'Publié'
            ? 'Breakfast publié (aperçu)'
            : 'Brouillon enregistré',
        localItem.title,
      )
      setDirty(false)
      toast(
        targetStatus === 'Programmé'
          ? 'La programmation est préparée en aperçu.'
          : 'Votre modification est enregistrée en mode aperçu.',
      )
      navigate('/breakfasts?apercu=1')
      return
    }

    setSaving(true)
    try {
      const references: BreakfastMediaSelection = Object.fromEntries(Object.entries(selection).map(([field, item]) => [field, item.key]))
      if (video && !references.video) references.video = video.key
      const attachedJobId = !references.video && hasPendingVideoJob ? (selectedVideoJobId ?? draft.pendingVideoJob?.id) : undefined
      const { item, facebookSummary } = await saveAdminBreakfast(
        original?.id,
        !original,
        {
          title: draft.title,
          summary: draft.summary,
          text: draft.text,
          prayer: draft.prayer,
          author: candidate.author,
          scriptureRef: draft.reference,
          scriptureText: draft.scriptureText,
          dailyVerseRef: draft.dailyVerseRef,
          dailyVerseRefEn: draft.dailyVerseRefEn,
          tags,
          format: formatToApi(draft.format),
          status: statusToApi(targetStatus),
          publishedOn: effectiveDate || null,
          publishTime: effectiveTime,
        },
        references,
        attachedJobId,
      )

      upsertCatalogueItem(item)
      log(
        isEditingPublished
          ? 'Breakfast modifié'
          : targetStatus === 'Publié'
            ? 'Breakfast publié'
            : targetStatus === 'Programmé'
              ? 'Breakfast programmé'
              : original
                ? 'Breakfast modifié'
                : 'Breakfast créé',
        item.title,
      )
      setDirty(false)

      const publishedFbCount = facebookSummary?.publications.filter((p) => p.status === 'published').length ?? 0
      const failedFbCount = facebookSummary?.publications.filter((p) => p.status === 'failed').length ?? 0
      let actionLabel = isEditingPublished
        ? 'Modifications enregistrées dans l’application'
        : targetStatus === 'Publié'
          ? 'Breakfast publié dans l’application'
          : targetStatus === 'Programmé'
            ? (hasPendingVideoJob
                ? 'Breakfast programmé · la vidéo en cours sera rattachée automatiquement à la fin du traitement'
                : 'Breakfast programmé dans l’app et pour diffusion Facebook à l’échéance')
            : 'Breakfast enregistré'

      if (targetStatus === 'Publié' && !isEditingPublished) {
        if (publishedFbCount > 0 && failedFbCount === 0) {
          actionLabel = `Breakfast publié sur l’application et sur Facebook (${publishedFbCount} format${publishedFbCount > 1 ? 's' : ''})`
        } else if (publishedFbCount > 0 && failedFbCount > 0) {
          actionLabel = 'Breakfast publié sur l’app · Diffusion Facebook partielle (vérifiez Diffusion Facebook)'
        } else if (facebookSummary?.skippedReason === 'not_configured') {
          actionLabel = 'Breakfast publié dans l’application (service Facebook non configuré)'
        } else if (failedFbCount > 0 || facebookSummary?.message) {
          actionLabel = `Breakfast publié dans l’app · Facebook en échec (${facebookSummary?.message || 'vérifiez la diffusion Facebook'})`
        }
      }
      toast(actionLabel)
      navigate('/breakfasts')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’enregistrer ce Breakfast.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!original || saving) return
    if (preview) {
      setData((d) => ({
        ...d,
        breakfasts: d.breakfasts.filter((b) => b.id !== original.id),
      }))
      log('Breakfast supprimé (aperçu)', original.title)
      setConfirmDelete(false)
      toast('Le Breakfast a été retiré de l’aperçu.')
      navigate('/breakfasts?apercu=1')
      return
    }

    setSaving(true)
    try {
      await deleteAdminBreakfast(original.id)
      removeCatalogueItem(original.id)
      log('Breakfast supprimé', original.title)
      setConfirmDelete(false)
      setDirty(false)
      toast('Le Breakfast a été supprimé. Ses fichiers restent dans la médiathèque.')
      navigate('/breakfasts')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible.')
      setConfirmDelete(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <WLink to="/breakfasts" className="ws-back">
        <ArrowLeft size={16} />
        Tous les Breakfasts
      </WLink>
      <PageHeading
        title={original ? 'Modifier le Breakfast' : 'Créer un Breakfast'}
        description="Rédigez la méditation et associez les médias de la publication."
      >
        <Button
          variant="secondary"
          icon={Eye}
          disabled={saving}
          onClick={() => setShowPreview((v) => !v)}
        >
          {showPreview ? 'Revenir à l’édition' : 'Prévisualiser'}
        </Button>
        {isEditingPublished ? (
          <Button
            variant="secondary"
            icon={X}
            disabled={saving}
            onClick={() => {
              setDirty(false)
              navigate(preview ? '/breakfasts?apercu=1' : '/breakfasts')
            }}
          >
            Annuler
          </Button>
        ) : (
          <Button
            variant="secondary"
            icon={Save}
            disabled={saving}
            onClick={(e) => submitWithStatus(e, 'Brouillon')}
          >
            {saving
              ? 'Enregistrement…'
              : original?.status === 'Programmé'
                ? 'Repasser en brouillon'
                : 'Enregistrer en brouillon'}
          </Button>
        )}
        {canPublish && (
          <Button
            icon={isEditingPublished ? Save : Send}
            disabled={saving}
            onClick={(e) => submitWithStatus(e, 'Publié')}
          >
            {saving && video
              ? 'Compression & envoi…'
              : saving
                ? (isEditingPublished ? 'Enregistrement…' : 'Publication…')
                : (isEditingPublished ? 'Enregistrer les modifications' : 'Publier maintenant')}
          </Button>
        )}
      </PageHeading>

      {preview ? (
        <LocalNote>
          Mode aperçu actif : vos modifications restent locales à ce navigateur.
        </LocalNote>
      ) : (
        <p className="ws-field-hint" style={{ marginBottom: 14 }}>
          Système connecté ·{' '}
          {r2Status?.configured
            ? `Stockage média actif (${formatFileSize(r2Status.totalBytes)} / 10 Go)`
            : 'Stockage média externe en attente de configuration (stockage serveur local utilisé)'}
        </p>
      )}

      {error && (
        <p className="ws-inline-alert" role="alert">
          {error}
        </p>
      )}

      {showPreview ? (
        <article className="ws-reading-preview">
          {coverUrl && <img src={coverUrl} alt="Couverture de lecture" />}
          <div>
            <span className="ws-eyebrow">BREAKFAST · {draft.author}</span>
            <h1>{draft.title || 'Le titre de votre méditation'}</h1>
            <p className="ws-reading-intro">{draft.summary}</p>
            <blockquote>{draft.reference || 'Référence biblique'}</blockquote>
            {draft.dailyVerseRef && (
              <p><strong>Verset du jour (FR) :</strong> {draft.dailyVerseRef}</p>
            )}
            {draft.dailyVerseRefEn && (
              <p><strong>Verset du jour (EN · NKJV) :</strong> {draft.dailyVerseRefEn}</p>
            )}
            {draft.scriptureText && <p><em>{draft.scriptureText}</em></p>}
            {(draft.text || 'Votre texte prendra place ici.')
              .split('\n')
              .map((p, i) => (
                <p key={i}>{p}</p>
              ))}
            {draft.prayer && (
              <>
                <h3>Prière du jour</h3>
                <p>{draft.prayer}</p>
              </>
            )}
          </div>
        </article>
      ) : (
        <div className="ws-editor-grid">
          <Panel className="ws-editor-main">
            <div
              className="ws-tabs"
              role="tablist"
              aria-label="Formats du Breakfast"
            >
              {['Contenu', 'Vidéo & documents'].map((label) => (
                <button
                  role="tab"
                  aria-selected={tab === label}
                  key={label}
                  onClick={() => setTab(label)}
                >
                  {label === 'Contenu' ? (
                    <BookOpen size={16} />
                  ) : (
                    <Video size={16} />
                  )}
                  {label}
                </button>
              ))}
            </div>
            {tab === 'Contenu' ? (
              <div className="ws-form">
                <label>
                  Titre du Breakfast
                  <input
                    value={draft.title}
                    maxLength={160}
                    onChange={(e) => patch({ title: e.target.value })}
                    placeholder="Une Parole pour aujourd’hui…"
                    required
                  />
                </label>
                <label>
                  Introduction / Résumé
                  <textarea
                    rows={3}
                    value={draft.summary}
                    onChange={(e) => patch({ summary: e.target.value })}
                    placeholder="Quelques lignes pour inviter à la méditation."
                  />
                </label>
                <div className="ws-form-row">
                  <label>
                    Auteur
                    <input
                      value={draft.author}
                      onChange={(e) => patch({ author: e.target.value })}
                    />
                  </label>
                  <label>
                    Référence biblique
                    <input
                      value={draft.reference}
                      onChange={(e) => patch({ reference: e.target.value })}
                      placeholder="Ex. 2 Cor 5:10-21"
                    />
                  </label>
                </div>
                <div className="ws-form-row">
                  <label>
                    Verset du jour (français, LSG 1910)
                    <input
                      value={draft.dailyVerseRef ?? ''}
                      maxLength={120}
                      onChange={(e) => patch({ dailyVerseRef: e.target.value })}
                      placeholder="Ex. 2 Cor 5:17"
                    />
                    <small className="ws-field-hint">
                      Référence affichée en français sur l’accueil (distincte de la référence du passage ci-dessus).
                    </small>
                  </label>
                  <label>
                    Verset du jour (anglais, NKJV)
                    <input
                      value={draft.dailyVerseRefEn ?? ''}
                      maxLength={120}
                      onChange={(e) => patch({ dailyVerseRefEn: e.target.value })}
                      placeholder="Ex. 2 Cor 5:17"
                    />
                    <small className="ws-field-hint">
                      Référence résolue dans la Bible anglaise NKJV lorsque l’application est en anglais.
                    </small>
                  </label>
                </div>
                <label>
                  Texte de la méditation
                  <textarea
                    className="ws-writing-area"
                    rows={12}
                    value={draft.text}
                    onChange={(e) => patch({ text: e.target.value })}
                    placeholder="Prenez le temps de développer votre méditation…"
                  />
                </label>
                <label>
                  Prière du jour (optionnel)
                  <textarea
                    rows={3}
                    value={draft.prayer ?? ''}
                    onChange={(e) => patch({ prayer: e.target.value })}
                    placeholder="Seigneur, merci pour ta Parole aujourd’hui…"
                  />
                </label>
                <p className="ws-field-hint">
                  {draft.text.trim()
                    ? draft.text.trim().split(/\s+/).length
                    : 0}{' '}
                  mots · Paragraphes séparés par un retour à la ligne
                </p>
              </div>
            ) : (
              <div className="ws-form">
                <div className="ws-upload">
                  <Video size={28} />
                  <h3>Vidéo du Breakfast</h3>
                  <p>La miniature et l’audio sont extraits automatiquement. Vous pouvez programmer sans attendre la fin du traitement.</p>
                  <div className="ws-row-actions" style={{ justifyContent: 'center' }}>
                    <Button variant="secondary" disabled={saving} onClick={() => setPicker('video')}>
                      {videoUrl || hasPendingVideoJob ? 'Remplacer la vidéo' : 'Choisir dans la médiathèque'}
                    </Button>
                    {!preview && (
                      <label className="ws-button secondary" style={{ cursor: 'pointer' }}>
                        Importer une vidéo
                        <input
                          type="file"
                          accept=".mp4,.mov,.webm,.m4v"
                          hidden
                          disabled={saving}
                          onChange={(e) => {
                            const files = e.currentTarget.files
                            if (!files?.length) return
                            void enqueueMediaUploads(Array.from(files), 'video').then((tasks) => {
                              if (tasks[0]) selectPendingVideoTask(tasks[0])
                            }).finally(() => {
                              e.target.value = ''
                            })
                          }}
                        />
                      </label>
                    )}
                  </div>
                  {video ? <small>{video.name} · {formatFileSize(video.size)}</small>
                    : hasPendingVideoJob && liveVideoTask ? <small>En cours : {liveVideoTask.fileName} ({liveVideoTask.totalProgress}%)</small>
                    : draft.pendingVideoJob ? <small>Traitement vidéo serveur : {draft.pendingVideoJob.stageLabel} ({draft.pendingVideoJob.progress}%)</small>
                    : draft.hasVideo && <small>Vidéo associée · {formatFileSize(draft.videoSizeBytes ?? 0)}</small>}
                </div>
                {draft.pendingVideoJob?.status === 'failed' && !liveVideoTask && (
                  <p className="ws-inline-alert" role="alert">
                    Le traitement de la vidéo a échoué : {draft.pendingVideoJob.errorMessage || 'réessayez d’importer la vidéo.'}
                  </p>
                )}
                {uploadTasks.some((t) => t.kind === 'video') && (
                  <MediaUploadProgressList
                    tasks={uploadTasks.filter((t) => t.kind === 'video')}
                    onCancel={cancelMediaUpload}
                    onDismiss={dismissMediaUpload}
                    selectedJobId={selectedVideoJobId}
                    onUseTask={selectPendingVideoTask}
                  />
                )}
                {videoUrl && <video
                  key={videoUrl}
                  className="ws-library-video"
                  aria-label="Aperçu de la vidéo du Breakfast"
                  controls
                  preload="metadata"
                  src={videoUrl}
                  poster={video?.thumbnailUrl ? `${video.thumbnailUrl}&generate=1` : draft.thumbnailImage}
                />}
                <div className="ws-upload">
                  <FileText size={24} />
                  <h3>Document PDF</h3>
                  <p>Sans fichier associé, Koinonia génère le PDF à partir du texte de la méditation.</p>
                  <Button variant="secondary" disabled={saving} onClick={() => setPicker('pdf')}>
                    {pdf || draft.hasPdf ? 'Remplacer le PDF' : 'Choisir un PDF'}
                  </Button>
                  {(pdf?.url ?? draft.pdfUrl) && <a className="ws-inline-link" href={pdf?.url ?? draft.pdfUrl} target="_blank" rel="noreferrer">
                    {pdf?.name ?? 'Ouvrir le PDF associé'}
                  </a>}
                </div>
              </div>
            )}
          </Panel>
          <aside className="ws-editor-aside">
            <Panel title="Publication">
              <Badge status={original?.status ?? 'Brouillon'} />
              <div className="ws-form">
                <label>
                  Date de publication
                  <input
                    type="date"
                    value={draft.date}
                    onChange={(e) => patch({ date: e.target.value })}
                  />
                </label>
                <label>
                  Heure · Douala (UTC+1)
                  <input
                    type="time"
                    value={draft.time}
                    onChange={(e) => patch({ time: e.target.value })}
                  />
                </label>
                <label>
                  Formats
                  <select
                    value={draft.format}
                    onChange={(e) =>
                      patch({ format: e.target.value as Breakfast['format'] })
                    }
                  >
                    <option>Vidéo + lecture</option>
                    <option>Vidéo</option>
                    <option>Lecture</option>
                  </select>
                </label>
                {canSchedule && !isEditingPublished && (
                  <>
                    <Button
                      variant="secondary"
                      icon={CalendarDays}
                      disabled={saving}
                      onClick={(e) => submitWithStatus(e, 'Programmé')}
                    >
                      {original?.status === 'Programmé'
                        ? 'Mettre à jour la programmation'
                        : 'Programmer la publication'}
                    </Button>
                    <p className="ws-field-hint">
                      {(() => {
                        const scheduledTime = draft.time || DEFAULT_BREAKFAST_TIME
                        const targetMs = scheduledTimestampMs(draft.date, scheduledTime)
                        if (targetMs && targetMs > nowMs) {
                          return `Publication automatique prévue le ${formatDate(draft.date, true)} à ${scheduledTime} (Douala, UTC+1).`
                        }
                        return 'Choisissez une date et une heure futures (même à 1 mois ou plus).'
                      })()}
                    </p>
                  </>
                )}
              </div>
            </Panel>

            <Panel title="Couverture de lecture">
              <MediaImage
                className="ws-cover-preview"
                src={coverUrl}
                alt="Image de couverture sélectionnée"
                fallback={<><ImagePlus size={24} /><small>Aucune couverture sélectionnée</small></>}
              />
              <Button variant="secondary" icon={ImagePlus} disabled={saving} onClick={() => setPicker('cover')}>
                {coverUrl ? 'Remplacer la couverture' : 'Choisir une couverture'}
              </Button>
              {cover && <p className="ws-field-hint">{cover.name}</p>}
            </Panel>

            <Panel title="Thèmes">
              <label className="ws-field-label">
                Séparer les thèmes par des virgules
                <input
                  value={tagsText}
                  onChange={(e) => {
                    setTagsText(e.target.value)
                    setDirty(true)
                  }}
                  placeholder="Foi, prière, communion"
                />
              </label>
            </Panel>

            {original && (
              <Panel title="Zone de suppression">
                <p className="ws-field-hint" style={{ marginBottom: 10 }}>
                  Supprime définitivement ce Breakfast. Ses fichiers restent disponibles dans la médiathèque.
                </p>
                <Button
                  variant="danger"
                  icon={Trash2}
                  disabled={saving}
                  onClick={() => setConfirmDelete(true)}
                  style={{ width: '100%', justifyContent: 'center' }}
                >
                  Supprimer ce Breakfast
                </Button>
              </Panel>
            )}
          </aside>
        </div>
      )}

      <div className="ws-editor-status">
        <Check size={15} />
        {saving
          ? 'Traitement et synchronisation en cours…'
          : dirty
            ? 'Modifications à enregistrer'
            : 'Synchronisé avec le serveur'}
      </div>

      <Modal
        open={picker !== null}
        onClose={() => setPicker(null)}
        title={picker === 'video' ? 'Choisir une vidéo' : picker === 'pdf' ? 'Choisir un document PDF' : 'Choisir une couverture'}
        description="Sélectionnez un fichier dans la médiathèque ou importez-en un ou plusieurs depuis votre machine."
        wide
      >
        {picker && (
          <MediaLibraryBrowser
            key={picker}
            kind={picker === 'cover' ? 'image' : picker}
            onSelect={selectMedia}
            selectedJobId={picker === 'video' ? selectedVideoJobId : undefined}
            onSelectPendingVideo={picker === 'video' ? selectPendingVideoTask : undefined}
          />
        )}
      </Modal>
      <Modal
        open={confirmDelete}
        onClose={() => !saving && setConfirmDelete(false)}
        title="Supprimer définitivement ce Breakfast ?"
        description="La méditation disparaîtra de l’application. Ses fichiers resteront disponibles dans la médiathèque."
      >
        <div className="ws-modal-actions">
          <Button variant="secondary" disabled={saving} onClick={() => setConfirmDelete(false)}>
            Annuler
          </Button>
          <Button variant="danger" icon={Trash2} disabled={saving} onClick={handleDelete}>
            {saving ? 'Suppression…' : 'Confirmer la suppression'}
          </Button>
        </div>
      </Modal>
    </>
  )
}
