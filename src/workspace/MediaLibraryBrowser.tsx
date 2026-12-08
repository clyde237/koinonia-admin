import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FileText, Film, Image, Music, Upload } from 'lucide-react'
import { formatFileSize } from '../lib/breakfasts-client'
import {
  listLibraryMedia,
  mediaAccept,
  mediaLabels,
  type LibraryMedia,
  type MediaKind,
} from '../lib/media-library-client'
import { isUploadTaskActive, type UploadTask } from '../lib/upload-queue'
import { MediaUploadProgressList } from './MediaUploadProgress'
import { useWorkspace } from './context'
import { formatDate } from './model'
import { Button, EmptyState, SearchField } from './ui'

const icons = { image: Image, video: Film, pdf: FileText, audio: Music }

export function MediaImage({ src, alt = '', className, fallback }: {
  src?: string
  alt?: string
  className?: string
  fallback?: ReactNode
}) {
  const [failedUrl, setFailedUrl] = useState('')
  return src && failedUrl !== src
    ? <img className={className} src={src} alt={alt} loading="lazy" onError={() => setFailedUrl(src)} />
    : <span className={`ws-media-placeholder ${className ?? ''}`} aria-hidden="true">{fallback ?? <Image size={19} />}</span>
}

export function MediaLibraryBrowser({
  kind,
  onSelect,
  onSelectPendingVideo,
  selectedJobId,
}: {
  kind?: MediaKind
  onSelect?: (item: LibraryMedia) => void
  onSelectPendingVideo?: (task: UploadTask) => void
  selectedJobId?: string
}) {
  const {
    preview,
    uploadTasks,
    libraryRevision,
    enqueueMediaUploads,
    cancelMediaUpload,
    dismissMediaUpload,
  } = useWorkspace()
  const input = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<LibraryMedia[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<MediaKind | ''>(kind ?? '')
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(!preview)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    if (preview) return
    const controller = new AbortController()
    void listLibraryMedia(controller.signal).then(rows => {
      if (!controller.signal.aborted) setItems(rows)
    }).catch((issue: Error) => {
      if (!controller.signal.aborted) setLoadError(issue.message)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [preview, revision, libraryRevision])

  const activeKind = kind ?? category
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr')
  const query = normalize(search.trim())
  const shown = items.filter(item =>
    (!activeKind || activeKind === item.kind) &&
    (kind !== 'video' || /\.mp4$/i.test(item.key)) &&
    (normalize(item.name).includes(query) || normalize(item.key).includes(query)),
  )

  const relevantTasks = uploadTasks.filter((task) => !kind || task.kind === kind)
  const hasActiveTasks = relevantTasks.some(isUploadTaskActive)

  async function uploadMultiple(fileList: FileList | null) {
    if (!fileList?.length || preview) return
    const files = Array.from(fileList)
    const created = await enqueueMediaUploads(files, kind)
    setSearch('')
    if (kind === 'video' && created[0]?.jobId && onSelectPendingVideo) {
      onSelectPendingVideo(created[0])
    } else if (!kind && created[0]) {
      setCategory(created[0].kind)
    }
  }

  return <div className="ws-library-browser" aria-busy={loading}>
    <div className="ws-list-toolbar ws-library-toolbar">
      <SearchField value={search} onChange={setSearch} placeholder="Rechercher un fichier…" />
      {!kind && <select className="ws-select" value={category} onChange={event => setCategory(event.target.value as MediaKind | '')} aria-label="Catégorie de médias">
        <option value="">Tous les fichiers</option>
        {Object.entries(mediaLabels).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>}
      <input
        ref={input}
        type="file"
        multiple
        aria-label="Fichiers de la machine"
        accept={kind ? mediaAccept[kind] : Object.values(mediaAccept).join(',')}
        hidden
        onChange={event => {
          const files = event.currentTarget.files
          void uploadMultiple(files).finally(() => {
            event.target.value = ''
          })
        }}
      />
      <Button icon={Upload} disabled={preview} onClick={() => input.current?.click()}>
        {hasActiveTasks ? 'Ajouter d’autres fichiers' : 'Importer depuis la machine'}
      </Button>
    </div>

    {relevantTasks.length > 0 && (
      <div className="ws-library-uploads">
        <p className="ws-field-hint" style={{ marginBottom: 8 }}>
          {kind === 'video'
            ? 'Les imports continuent en arrière-plan même si vous fermez cette fenêtre ou changez de page. Vous pouvez utiliser une vidéo en cours dès maintenant.'
            : 'Les imports continuent en arrière-plan même si vous changez de page.'}
        </p>
        <MediaUploadProgressList
          tasks={relevantTasks}
          onCancel={cancelMediaUpload}
          onDismiss={dismissMediaUpload}
          selectedJobId={selectedJobId}
          onUseTask={
            kind === 'video'
              ? (task) => {
                  if (task.phase === 'completed' && task.item) {
                    onSelect?.(task.item)
                  } else if (onSelectPendingVideo) {
                    onSelectPendingVideo(task)
                  }
                }
              : undefined
          }
        />
      </div>
    )}

    {preview && <p className="ws-field-hint">Connectez-vous pour consulter et importer des fichiers dans votre médiathèque.</p>}
    {loadError && <div className="ws-inline-alert" role="alert">{loadError} <Button variant="secondary" onClick={() => {
      setLoadError('')
      setLoading(true)
      setRevision(value => value + 1)
    }}>Réessayer</Button></div>}
    {loading && <p className="ws-loading" role="status">Chargement des médias…</p>}
    {!loading && !loadError && !shown.length && !preview && <EmptyState title="Aucun fichier trouvé" description="Modifiez la recherche ou importez un ou plusieurs fichiers depuis votre machine." />}
    <div className="ws-media-grid">
      {shown.map(item => {
        const Icon = icons[item.kind]
        const attributes = { className: 'ws-media-card' }
        const content = <>
          <div>
            <MediaImage src={item.kind === 'image' ? item.url : item.thumbnailUrl} fallback={<Icon size={34} />} />
            <span>{mediaLabels[item.kind]}</span>
          </div>
          <strong>{item.name}</strong>
          <small>{formatFileSize(item.size)}{item.modifiedAt ? ' · ' + formatDate(item.modifiedAt) : ''}</small>
        </>
        return kind
          ? <button {...attributes} key={item.key} type="button" onClick={() => onSelect?.(item)}>{content}</button>
          : <a {...attributes} key={item.key} href={item.url} target="_blank" rel="noreferrer">{content}</a>
      })}
    </div>
  </div>
}
