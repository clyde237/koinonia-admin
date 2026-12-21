import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import {
  ChevronRight,
  FileText,
  Film,
  Folder,
  FolderInput,
  FolderPlus,
  Home,
  Image,
  Music,
  Pencil,
  Trash2,
  Upload,
} from 'lucide-react'
import { formatFileSize } from '../lib/breakfasts-client'
import {
  buildFolderBreadcrumbs,
  buildFolderPathLabel,
  countDirectFolderContents,
  filterMediaBrowserView,
  flattenFolderTreeOptions,
} from '../lib/media-folders'
import {
  createMediaFolder,
  deleteMediaFolder,
  fetchMediaCatalogue,
  mediaAccept,
  mediaLabels,
  moveMediaItems,
  renameMediaFolder,
  type LibraryMedia,
  type MediaFolder,
  type MediaKind,
} from '../lib/media-library-client'
import { isUploadTaskActive, type UploadTask } from '../lib/upload-queue'
import { MediaUploadProgressList } from './MediaUploadProgress'
import { useWorkspace } from './context'
import { formatDate } from './model'
import { Button, EmptyState, Modal, SearchField } from './ui'

const icons = { image: Image, video: Film, pdf: FileText, audio: Music }

type FolderModalState =
  | { mode: 'create' }
  | { mode: 'rename'; folder: MediaFolder }
  | { mode: 'delete'; folder: MediaFolder }
  | { mode: 'move' }
  | null

function formatFolderSummary(subfolderCount: number, itemCount: number): string {
  const parts: string[] = []
  if (subfolderCount > 0) parts.push(`${subfolderCount} dossier${subfolderCount > 1 ? 's' : ''}`)
  if (itemCount > 0) parts.push(`${itemCount} fichier${itemCount > 1 ? 's' : ''}`)
  return parts.length > 0 ? parts.join(' · ') : 'Dossier vide'
}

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
    user,
    preview,
    toast,
    uploadTasks,
    libraryRevision,
    enqueueMediaUploads,
    cancelMediaUpload,
    dismissMediaUpload,
  } = useWorkspace()

  const canManageFolders = !preview && (
    user.permissions.includes('breakfasts:write') ||
    user.role === 'owner' ||
    user.role === 'administrator'
  )

  const input = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<LibraryMedia[]>([])
  const [folders, setFolders] = useState<MediaFolder[]>([])
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null)
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set())
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<MediaKind | ''>(kind ?? '')
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(!preview)
  const [revision, setRevision] = useState(0)

  const [folderModal, setFolderModal] = useState<FolderModalState>(null)
  const [folderNameInput, setFolderNameInput] = useState('')
  const [targetParentId, setTargetParentId] = useState<string | null>(null)
  const [folderSaving, setFolderSaving] = useState(false)
  const [folderModalError, setFolderModalError] = useState('')
  const [isDraggingFiles, setIsDraggingFiles] = useState(false)
  const dragDepth = useRef(0)

  useEffect(() => {
    if (preview) return
    const controller = new AbortController()
    void fetchMediaCatalogue(controller.signal).then((catalogue) => {
      if (controller.signal.aborted) return
      setItems(catalogue.items)
      setFolders(catalogue.folders)
      setLoadError('')
    }).catch((issue: Error) => {
      if (!controller.signal.aborted) setLoadError(issue.message)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [preview, revision, libraryRevision])

  const activeFolderId = useMemo(
    () => (currentFolderId && folders.some((folder) => folder.id === currentFolderId) ? currentFolderId : null),
    [currentFolderId, folders],
  )

  const breadcrumbs = useMemo(
    () => buildFolderBreadcrumbs(folders, activeFolderId),
    [folders, activeFolderId],
  )

  const activeKind = kind ?? category
  const { isSearching, visibleFolders, visibleItems } = useMemo(
    () =>
      filterMediaBrowserView(items, folders, {
        currentFolderId: activeFolderId,
        activeKind,
        videoMp4Only: kind === 'video',
        searchQuery: search,
      }),
    [items, folders, activeFolderId, activeKind, kind, search],
  )

  const validSelectedKeys = useMemo(() => {
    if (!selectedKeys.size) return selectedKeys
    const existing = new Set(items.map((item) => item.key))
    const filtered = new Set<string>()
    for (const key of selectedKeys) {
      if (existing.has(key)) filtered.add(key)
    }
    return filtered
  }, [items, selectedKeys])

  const selectedItems = useMemo(
    () => items.filter((item) => validSelectedKeys.has(item.key)),
    [items, validSelectedKeys],
  )
  const hasSelectedInFolder = selectedItems.some((item) => Boolean(item.folderId))

  const relevantTasks = uploadTasks.filter((task) => !kind || task.kind === kind)
  const hasActiveTasks = relevantTasks.some(isUploadTaskActive)
  const currentLocationLabel = activeFolderId ? buildFolderPathLabel(folders, activeFolderId) : 'Racine'

  function refreshCatalogue() {
    setRevision((value) => value + 1)
  }

  function navigateToFolder(folderId: string | null) {
    setCurrentFolderId(folderId)
    setSearch('')
    setSelectedKeys(new Set())
  }

  function toggleSelection(key: string) {
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function toggleSelectVisible() {
    if (!visibleItems.length) return
    const allVisibleSelected = visibleItems.every((item) => validSelectedKeys.has(item.key))
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      if (allVisibleSelected) {
        for (const item of visibleItems) next.delete(item.key)
      } else {
        for (const item of visibleItems) next.add(item.key)
      }
      return next
    })
  }

  function openCreateFolderModal() {
    setFolderNameInput('')
    setTargetParentId(activeFolderId)
    setFolderModalError('')
    setFolderModal({ mode: 'create' })
  }

  function openRenameFolderModal(folder: MediaFolder) {
    setFolderNameInput(folder.name)
    setTargetParentId(folder.parentId ?? null)
    setFolderModalError('')
    setFolderModal({ mode: 'rename', folder })
  }

  function openDeleteFolderModal(folder: MediaFolder) {
    setFolderModalError('')
    setFolderModal({ mode: 'delete', folder })
  }

  function openMoveItemsModal() {
    setTargetParentId(activeFolderId)
    setFolderModalError('')
    setFolderModal({ mode: 'move' })
  }

  async function handleSaveFolder(event: React.FormEvent) {
    event.preventDefault()
    if (!folderModal || folderModal.mode === 'delete' || folderModal.mode === 'move') return
    const trimmed = folderNameInput.trim()
    if (!trimmed) {
      setFolderModalError('Veuillez saisir un nom de dossier.')
      return
    }
    setFolderSaving(true)
    setFolderModalError('')
    try {
      if (folderModal.mode === 'create') {
        const created = await createMediaFolder({ name: trimmed, parentId: activeFolderId })
        setFolders((prev) => [...prev, created])
        toast(`Dossier « ${created.name} » créé.`)
      } else {
        const updated = await renameMediaFolder(folderModal.folder.id, {
          name: trimmed,
          parentId: targetParentId,
        })
        setFolders((prev) => prev.map((entry) => (entry.id === updated.id ? updated : entry)))
        toast(`Dossier « ${updated.name} » mis à jour.`)
      }
      setFolderModal(null)
      refreshCatalogue()
    } catch (err) {
      setFolderModalError(err instanceof Error ? err.message : 'Impossible d’enregistrer le dossier.')
    } finally {
      setFolderSaving(false)
    }
  }

  async function handleConfirmDeleteFolder() {
    if (!folderModal || folderModal.mode !== 'delete') return
    const target = folderModal.folder
    setFolderSaving(true)
    setFolderModalError('')
    try {
      const res = await deleteMediaFolder(target.id)
      if (activeFolderId === target.id) {
        setCurrentFolderId(res.movedToParentId)
      }
      setFolderModal(null)
      refreshCatalogue()
      toast(
        res.movedToParentId
          ? `Dossier « ${target.name} » supprimé. Ses fichiers ont été replacés dans le dossier parent.`
          : `Dossier « ${target.name} » supprimé. Ses fichiers ont été replacés à la racine.`,
      )
    } catch (err) {
      setFolderModalError(err instanceof Error ? err.message : 'Impossible de supprimer ce dossier.')
    } finally {
      setFolderSaving(false)
    }
  }

  async function moveSelectedTo(destinationFolderId: string | null) {
    const keys = [...validSelectedKeys]
    if (!keys.length) return
    setFolderSaving(true)
    setFolderModalError('')
    try {
      await moveMediaItems(keys, destinationFolderId)
      setSelectedKeys(new Set())
      setFolderModal(null)
      refreshCatalogue()
      const label = destinationFolderId ? buildFolderPathLabel(folders, destinationFolderId) : 'la racine'
      toast(`${keys.length} fichier${keys.length > 1 ? 's déplacés' : ' déplacé'} vers ${label}.`)
    } catch (err) {
      setFolderModalError(err instanceof Error ? err.message : 'Impossible de déplacer la sélection.')
    } finally {
      setFolderSaving(false)
    }
  }

  async function uploadMultiple(fileList: FileList | null) {
    if (!fileList?.length || preview) return
    const files = Array.from(fileList)
    const created = await enqueueMediaUploads(files, kind, activeFolderId)
    setSearch('')
    if (kind === 'video' && created[0]?.jobId && onSelectPendingVideo) {
      onSelectPendingVideo(created[0])
    } else if (!kind && created[0]) {
      setCategory(created[0].kind)
    }
  }

  function hasDraggedFiles(event: DragEvent<HTMLElement>) {
    return Array.from(event.dataTransfer?.types ?? []).includes('Files')
  }

  function handleDragEnter(event: DragEvent<HTMLElement>) {
    if (preview || !hasDraggedFiles(event)) return
    event.preventDefault()
    event.stopPropagation()
    dragDepth.current += 1
    setIsDraggingFiles(true)
  }

  function handleDragOver(event: DragEvent<HTMLElement>) {
    if (preview || !hasDraggedFiles(event)) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'copy'
    if (!isDraggingFiles) setIsDraggingFiles(true)
  }

  function handleDragLeave(event: DragEvent<HTMLElement>) {
    if (preview || !hasDraggedFiles(event)) return
    event.preventDefault()
    event.stopPropagation()
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) {
      setIsDraggingFiles(false)
    }
  }

  function handleDrop(event: DragEvent<HTMLElement>) {
    if (!hasDraggedFiles(event)) return
    event.preventDefault()
    event.stopPropagation()
    dragDepth.current = 0
    setIsDraggingFiles(false)
    if (preview) return
    void uploadMultiple(event.dataTransfer?.files ?? null)
  }

  const destinationOptions = useMemo(() => {
    if (folderModal?.mode === 'rename') {
      return flattenFolderTreeOptions(folders, folderModal.folder.id)
    }
    return flattenFolderTreeOptions(folders)
  }, [folders, folderModal])

  const allVisibleSelected =
    visibleItems.length > 0 && visibleItems.every((item) => validSelectedKeys.has(item.key))

  return (
    <div
      className={`ws-library-browser${isDraggingFiles ? ' is-dragging' : ''}`}
      aria-busy={loading}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="ws-folder-header">
        <nav className="ws-folder-breadcrumb" aria-label="Arborescence des dossiers">
          <ol>
            <li>
              {breadcrumbs.length > 0 || isSearching ? (
                <button type="button" onClick={() => navigateToFolder(null)}>
                  <Home size={14} aria-hidden="true" />
                  <span>Racine</span>
                </button>
              ) : (
                <span aria-current="page" className="ws-crumb-current">
                  <Home size={14} aria-hidden="true" />
                  <span>Racine</span>
                </span>
              )}
            </li>
            {breadcrumbs.map((folder, index) => {
              const isLast = index === breadcrumbs.length - 1 && !isSearching
              return (
                <li key={folder.id}>
                  <ChevronRight size={14} className="ws-crumb-sep" aria-hidden="true" />
                  {isLast ? (
                    <span aria-current="page" className="ws-crumb-current">{folder.name}</span>
                  ) : (
                    <button type="button" onClick={() => navigateToFolder(folder.id)}>
                      {folder.name}
                    </button>
                  )}
                </li>
              )
            })}
            {isSearching && (
              <li>
                <ChevronRight size={14} className="ws-crumb-sep" aria-hidden="true" />
                <span aria-current="page" className="ws-crumb-current">Recherche globale</span>
              </li>
            )}
          </ol>
        </nav>

        {canManageFolders && (
          <div className="ws-folder-header-actions">
            {visibleItems.length > 0 && (
              <Button variant="secondary" onClick={toggleSelectVisible}>
                {allVisibleSelected ? 'Tout désélectionner' : `Tout sélectionner (${visibleItems.length})`}
              </Button>
            )}
            <Button variant="secondary" icon={FolderPlus} onClick={openCreateFolderModal}>
              Nouveau dossier
            </Button>
          </div>
        )}
      </div>

      <div className="ws-list-toolbar ws-library-toolbar">
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Rechercher un fichier ou dossier…"
        />
        {!kind && (
          <select
            className="ws-select"
            value={category}
            onChange={(event) => setCategory(event.target.value as MediaKind | '')}
            aria-label="Catégorie de médias"
          >
            <option value="">Tous les fichiers</option>
            {Object.entries(mediaLabels).map(([value, name]) => (
              <option key={value} value={value}>{name}</option>
            ))}
          </select>
        )}
        <input
          ref={input}
          type="file"
          multiple
          aria-label="Fichiers de la machine"
          accept={kind ? mediaAccept[kind] : Object.values(mediaAccept).join(',')}
          hidden
          onChange={(event) => {
            const files = event.currentTarget.files
            void uploadMultiple(files).finally(() => {
              event.target.value = ''
            })
          }}
        />
        <Button icon={Upload} disabled={preview} onClick={() => input.current?.click()}>
          {hasActiveTasks
            ? 'Ajouter d’autres fichiers'
            : activeFolderId
              ? 'Importer dans ce dossier'
              : 'Importer depuis la machine'}
        </Button>
      </div>

      {!preview && (
        <div
          role="button"
          tabIndex={0}
          aria-label="Zone de glisser-déposer pour importer des fichiers"
          className={`ws-library-dropzone${isDraggingFiles ? ' is-active' : ''}`}
          onClick={() => input.current?.click()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              input.current?.click()
            }
          }}
        >
          <Upload size={18} aria-hidden="true" />
          <span>
            {isDraggingFiles
              ? activeFolderId
                ? 'Relâchez pour importer dans ce dossier'
                : 'Relâchez pour importer dans la médiathèque'
              : activeFolderId
                ? 'Glissez-déposez vos fichiers ici pour les importer dans ce dossier, ou cliquez pour parcourir'
                : 'Glissez-déposez vos fichiers ici pour les importer, ou cliquez pour parcourir'}
          </span>
        </div>
      )}

      {canManageFolders && validSelectedKeys.size > 0 && (
        <div className="ws-media-selection-bar" role="region" aria-label="Actions sur la sélection">
          <span>
            {validSelectedKeys.size} fichier{validSelectedKeys.size > 1 ? 's sélectionnés' : ' sélectionné'}
          </span>
          <div className="ws-media-selection-actions">
            <Button variant="primary" icon={FolderInput} onClick={openMoveItemsModal}>
              Déplacer vers…
            </Button>
            {hasSelectedInFolder && (
              <Button
                variant="secondary"
                icon={Home}
                disabled={folderSaving}
                onClick={() => void moveSelectedTo(null)}
              >
                Retirer vers la racine
              </Button>
            )}
            <Button variant="ghost" onClick={() => setSelectedKeys(new Set())}>
              Désélectionner
            </Button>
          </div>
        </div>
      )}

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

      {preview && (
        <p className="ws-field-hint">
          Connectez-vous pour consulter et importer des fichiers dans votre médiathèque.
        </p>
      )}
      {loadError && (
        <div className="ws-inline-alert" role="alert">
          {loadError}{' '}
          <Button
            variant="secondary"
            onClick={() => {
              setLoadError('')
              setLoading(true)
              refreshCatalogue()
            }}
          >
            Réessayer
          </Button>
        </div>
      )}
      {loading && <p className="ws-loading" role="status">Chargement des médias…</p>}

      {!loading && !loadError && !visibleFolders.length && !visibleItems.length && !preview && (
        <EmptyState
          title={isSearching ? 'Aucun résultat dans la médiathèque' : activeFolderId ? 'Dossier vide' : 'Aucun fichier à la racine'}
          description={
            isSearching
              ? 'Modifiez les termes de recherche pour parcourir tous les dossiers et fichiers.'
              : activeFolderId
                ? 'Importez des fichiers directement ici, créez un sous-dossier ou déplacez des médias existants.'
                : 'Créez un dossier si vous souhaitez classer vos médias, ou importez directement vos fichiers.'
          }
        />
      )}

      {visibleFolders.length > 0 && (
        <div className="ws-folder-grid" role="list" aria-label="Dossiers">
          {visibleFolders.map((folder) => {
            const counts = countDirectFolderContents(folders, items, folder.id)
            return (
              <div className="ws-folder-card" role="listitem" key={folder.id}>
                <button
                  type="button"
                  className="ws-folder-open"
                  onClick={() => navigateToFolder(folder.id)}
                >
                  <span className="ws-folder-icon" aria-hidden="true">
                    <Folder size={20} />
                  </span>
                  <span className="ws-folder-meta">
                    <strong>{folder.name}</strong>
                    <small>
                      {isSearching && folder.parentId
                        ? `${buildFolderPathLabel(folders, folder.parentId)} · `
                        : ''}
                      {formatFolderSummary(counts.subfolderCount, counts.itemCount)}
                    </small>
                  </span>
                </button>
                {canManageFolders && (
                  <div className="ws-folder-actions">
                    <button
                      type="button"
                      className="ws-icon-button"
                      title="Renommer ou déplacer le dossier"
                      aria-label={`Renommer le dossier ${folder.name}`}
                      onClick={() => openRenameFolderModal(folder)}
                    >
                      <Pencil size={14} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="ws-icon-button is-danger"
                      title="Supprimer le dossier"
                      aria-label={`Supprimer le dossier ${folder.name}`}
                      onClick={() => openDeleteFolderModal(folder)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {visibleItems.length > 0 && (
        <div className="ws-media-grid">
          {visibleItems.map((item) => {
            const Icon = icons[item.kind]
            const isSelected = validSelectedKeys.has(item.key)
            const pathLabel = isSearching ? buildFolderPathLabel(folders, item.folderId) : null
            const content = (
              <>
                <div>
                  <MediaImage src={item.kind === 'image' ? item.url : item.thumbnailUrl} fallback={<Icon size={34} />} />
                  <span>{mediaLabels[item.kind]}</span>
                </div>
                <strong>{item.name}</strong>
                <small>
                  {formatFileSize(item.size)}
                  {item.modifiedAt ? ' · ' + formatDate(item.modifiedAt) : ''}
                </small>
                {pathLabel && <small className="ws-media-path">Dossier : {pathLabel}</small>}
              </>
            )

            return (
              <div className={`ws-media-item${isSelected ? ' is-selected' : ''}`} key={item.key}>
                {kind ? (
                  <button className="ws-media-card" type="button" onClick={() => onSelect?.(item)}>
                    {content}
                  </button>
                ) : (
                  <a className="ws-media-card" href={item.url} target="_blank" rel="noreferrer">
                    {content}
                  </a>
                )}
                {canManageFolders && (
                  <label className="ws-media-select" title={`Sélectionner ${item.name}`}>
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelection(item.key)}
                      aria-label={`Sélectionner ${item.name}`}
                    />
                  </label>
                )}
              </div>
            )
          })}
        </div>
      )}

      <Modal
        open={folderModal?.mode === 'create' || folderModal?.mode === 'rename'}
        onClose={() => !folderSaving && setFolderModal(null)}
        title={folderModal?.mode === 'rename' ? 'Modifier le dossier' : 'Nouveau dossier'}
        description={
          folderModal?.mode === 'rename'
            ? 'Renommez ce dossier ou changez son emplacement dans l’arborescence.'
            : `Le nouveau dossier sera créé dans « ${currentLocationLabel} ».`
        }
      >
        <form className="ws-folder-modal-form" onSubmit={(event) => void handleSaveFolder(event)}>
          <label className="ws-folder-field">
            <span>Nom du dossier</span>
            <input
              type="text"
              className="ws-input"
              maxLength={80}
              autoFocus
              value={folderNameInput}
              onChange={(event) => setFolderNameInput(event.target.value)}
              placeholder="Ex. Méditations de Noël, Affiches…"
              required
            />
          </label>
          {folderModal?.mode === 'rename' && (
            <label className="ws-folder-field">
              <span>Emplacement parent</span>
              <select
                className="ws-select"
                value={targetParentId ?? ''}
                onChange={(event) => setTargetParentId(event.target.value || null)}
              >
                {destinationOptions.map((opt) => (
                  <option key={opt.id ?? '__root__'} value={opt.id ?? ''}>
                    {opt.depth > 0 ? `${'— '.repeat(opt.depth)}${opt.name}` : opt.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {folderModalError && <p className="ws-inline-alert" role="alert">{folderModalError}</p>}
          <div className="ws-modal-actions">
            <Button variant="secondary" disabled={folderSaving} onClick={() => setFolderModal(null)}>
              Annuler
            </Button>
            <Button type="submit" disabled={folderSaving}>
              {folderSaving ? 'Enregistrement…' : folderModal?.mode === 'rename' ? 'Enregistrer' : 'Créer le dossier'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={folderModal?.mode === 'delete'}
        onClose={() => !folderSaving && setFolderModal(null)}
        title={
          folderModal?.mode === 'delete'
            ? `Supprimer le dossier « ${folderModal.folder.name} » ?`
            : 'Supprimer le dossier ?'
        }
        description={
          folderModal?.mode === 'delete'
            ? folderModal.folder.parentId
              ? 'Seul ce dossier virtuel sera supprimé. Tous ses fichiers et sous-dossiers seront conservés et replacés dans son dossier parent.'
              : 'Seul ce dossier virtuel sera supprimé. Tous ses fichiers et sous-dossiers seront conservés et replacés à la racine.'
            : ''
        }
      >
        {folderModalError && <p className="ws-inline-alert" role="alert">{folderModalError}</p>}
        <div className="ws-modal-actions">
          <Button variant="secondary" disabled={folderSaving} onClick={() => setFolderModal(null)}>
            Annuler
          </Button>
          <Button variant="danger" icon={Trash2} disabled={folderSaving} onClick={() => void handleConfirmDeleteFolder()}>
            {folderSaving ? 'Suppression…' : 'Supprimer le dossier'}
          </Button>
        </div>
      </Modal>

      <Modal
        open={folderModal?.mode === 'move'}
        onClose={() => !folderSaving && setFolderModal(null)}
        title={`Déplacer ${validSelectedKeys.size} fichier${validSelectedKeys.size > 1 ? 's' : ''}`}
        description="Choisissez le dossier de destination. Les liens des Breakfasts, événements et communautés restent inchangés."
      >
        <div className="ws-folder-modal-form">
          <label className="ws-folder-field">
            <span>Dossier de destination</span>
            <select
              className="ws-select"
              value={targetParentId ?? ''}
              onChange={(event) => setTargetParentId(event.target.value || null)}
            >
              {destinationOptions.map((opt) => (
                <option key={opt.id ?? '__root__'} value={opt.id ?? ''}>
                  {opt.depth > 0 ? `${'— '.repeat(opt.depth)}${opt.name}` : opt.label}
                </option>
              ))}
            </select>
          </label>
          {folderModalError && <p className="ws-inline-alert" role="alert">{folderModalError}</p>}
          <div className="ws-modal-actions">
            <Button variant="secondary" disabled={folderSaving} onClick={() => setFolderModal(null)}>
              Annuler
            </Button>
            <Button
              icon={FolderInput}
              disabled={folderSaving}
              onClick={() => void moveSelectedTo(targetParentId)}
            >
              {folderSaving ? 'Déplacement…' : 'Déplacer ici'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
