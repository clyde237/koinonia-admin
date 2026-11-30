import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FileText, Film, Image, Music, Upload } from 'lucide-react'
import { formatFileSize } from '../lib/breakfasts-client'
import { importLibraryMedia, listLibraryMedia, mediaAccept, mediaLabels, type LibraryMedia, type MediaKind } from '../lib/media-library-client'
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

export function MediaLibraryBrowser({ kind, onSelect, onUploadState }: {
  kind?: MediaKind
  onSelect?: (item: LibraryMedia) => void
  onUploadState?: (busy: boolean) => void
}) {
  const { preview, toast } = useWorkspace()
  const input = useRef<HTMLInputElement>(null)
  const uploading = useRef(false)
  const [items, setItems] = useState<LibraryMedia[]>([])
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<MediaKind | ''>(kind ?? '')
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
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
  }, [preview, revision])

  const activeKind = kind ?? category
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr')
  const query = normalize(search.trim())
  const shown = items.filter(item =>
    (!activeKind || activeKind === item.kind) &&
    (kind !== 'video' || /\.mp4$/i.test(item.key)) &&
    (normalize(item.name).includes(query) || normalize(item.key).includes(query)),
  )

  async function upload(file: File | undefined) {
    if (!file || uploading.current || preview) return
    uploading.current = true
    setError('')
    setBusy(true)
    onUploadState?.(true)
    try {
      const { item, compression } = await importLibraryMedia(file, kind)
      setSearch('')
      setCategory(kind ?? item.kind)
      setItems(current => [item, ...current.filter(previous => previous.key !== item.key)])
      toast(compression
        ? `Vidéo et miniature ajoutées à la médiathèque (${formatFileSize(item.size)}).`
        : `« ${item.name} » ajouté à la médiathèque.`)
      if (kind) onSelect?.(item)
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Import impossible.')
    } finally {
      uploading.current = false
      setBusy(false)
      onUploadState?.(false)
    }
  }

  return <div className="ws-library-browser" aria-busy={busy || loading}>
    <div className="ws-list-toolbar ws-library-toolbar">
      <SearchField value={search} onChange={setSearch} placeholder="Rechercher un fichier…" />
      {!kind && <select className="ws-select" value={category} onChange={event => setCategory(event.target.value as MediaKind | '')} aria-label="Catégorie de médias">
        <option value="">Tous les fichiers</option>
        {Object.entries(mediaLabels).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>}
      <input ref={input} type="file" aria-label="Fichier de la machine" accept={kind ? mediaAccept[kind] : Object.values(mediaAccept).join(',')} hidden
        onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          void upload(file)
        }}
      />
      <Button icon={Upload} disabled={busy || loading || preview} onClick={() => input.current?.click()}>
        {busy ? 'Import en cours…' : 'Importer depuis la machine'}
      </Button>
    </div>
    {busy && <p role="status" className="ws-field-hint">Envoi vers Cloudflare R2. Le traitement d’une vidéo peut prendre quelques minutes.</p>}
    {preview && <p className="ws-field-hint">Connectez-vous pour consulter et importer les fichiers de votre médiathèque R2.</p>}
    {error && <p className="ws-inline-alert" role="alert">{error}</p>}
    {loadError && <div className="ws-inline-alert" role="alert">{loadError} <Button variant="secondary" onClick={() => {
      setLoadError('')
      setLoading(true)
      setRevision(value => value + 1)
    }}>Réessayer</Button></div>}
    {loading && <p className="ws-loading" role="status">Chargement des médias…</p>}
    {!loading && !loadError && !shown.length && !preview && <EmptyState title="Aucun fichier trouvé" description="Modifiez la recherche ou importez un fichier depuis votre machine." />}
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
          ? <button {...attributes} key={item.key} type="button" disabled={busy} onClick={() => onSelect?.(item)}>{content}</button>
          : <a {...attributes} key={item.key} href={item.url} target="_blank" rel="noreferrer">{content}</a>
      })}
    </div>
  </div>
}
