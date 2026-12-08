import { parseResponse, type CompressionSummary } from './breakfasts-client.ts'

export type MediaKind = 'image' | 'video' | 'pdf' | 'audio'
export type MediaFolder = {
  id: string
  name: string
  parentId: string | null
  createdAt?: string
  updatedAt?: string
}
export type LibraryMedia = {
  key: string
  name: string
  url: string
  thumbnailUrl?: string
  kind: MediaKind
  mime: string
  size: number
  modifiedAt?: string
  folderId?: string | null
}

export type MediaJobStatus =
  | 'queued'
  | 'compressing'
  | 'extracting_audio'
  | 'extracting_thumbnail'
  | 'uploading'
  | 'completed'
  | 'failed'

export type MediaJobRecord = {
  id: string
  kind: MediaKind
  filename: string
  status: MediaJobStatus
  stageLabel: string
  progress: number
  mediaKey?: string
  audioKey?: string
  thumbnailKey?: string
  durationSeconds: number
  originalBytes: number
  compressedBytes: number
  errorMessage?: string
  item?: LibraryMedia
  compression?: CompressionSummary
  createdAt: string
  updatedAt: string
}

export const mediaLabels: Record<MediaKind, string> = {
  image: 'Images', video: 'Vidéos', pdf: 'Documents PDF', audio: 'Audios',
}

export const mediaAccept: Record<MediaKind, string> = {
  image: '.jpg,.jpeg,.png,.webp', video: '.mp4,.mov,.webm,.m4v', pdf: '.pdf', audio: '.mp3',
}

export function inferMediaKind(filename: string): MediaKind {
  const ext = filename.split('.').pop()?.toLowerCase() ?? ''
  if (['mp4', 'mov', 'webm', 'm4v'].includes(ext)) return 'video'
  if (ext === 'pdf') return 'pdf'
  if (ext === 'mp3') return 'audio'
  return 'image'
}

export async function fetchMediaCatalogue(signal: AbortSignal): Promise<{
  items: LibraryMedia[]
  folders: MediaFolder[]
}> {
  const items = new Map<string, LibraryMedia>()
  let folders: MediaFolder[] = []
  const cursors = new Set<string>()
  let cursor: string | undefined
  do {
    const params = cursor ? '?' + new URLSearchParams({ cursor }) : ''
    const response = await fetch('/api/admin/media' + params, { credentials: 'same-origin', signal })
    const page = await parseResponse<{ items: LibraryMedia[]; folders?: MediaFolder[]; nextCursor?: string }>(response)
    if (!Array.isArray(page?.items)) throw new Error('La liste des médias reçue est invalide.')
    for (const item of page.items) items.set(item.key, item)
    if (Array.isArray(page.folders)) folders = page.folders
    cursor = page.nextCursor
    if (cursor && cursors.has(cursor)) throw new Error('La liste des médias est incomplète.')
    if (cursor) cursors.add(cursor)
  } while (cursor)
  const sortedItems = [...items.values()].sort(
    (a, b) => (b.modifiedAt ?? '').localeCompare(a.modifiedAt ?? '') || a.name.localeCompare(b.name, 'fr'),
  )
  const sortedFolders = [...folders].sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }))
  return { items: sortedItems, folders: sortedFolders }
}

export async function listLibraryMedia(signal: AbortSignal): Promise<LibraryMedia[]> {
  const { items } = await fetchMediaCatalogue(signal)
  return items
}

export async function createMediaFolder(input: {
  name: string
  parentId?: string | null
}): Promise<MediaFolder> {
  const response = await fetch('/api/admin/media/folders', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: input.name, parentId: input.parentId ?? null }),
  })
  const payload = await parseResponse<{ folder: MediaFolder }>(response)
  return payload.folder
}

export async function renameMediaFolder(
  id: string,
  patch: { name?: string; parentId?: string | null },
): Promise<MediaFolder> {
  const response = await fetch(`/api/admin/media/folders/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })
  const payload = await parseResponse<{ folder: MediaFolder }>(response)
  return payload.folder
}

export async function deleteMediaFolder(id: string): Promise<{ deletedId: string; movedToParentId: string | null }> {
  const response = await fetch(`/api/admin/media/folders/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  })
  return parseResponse<{ deletedId: string; movedToParentId: string | null }>(response)
}

export async function moveMediaItems(keys: string[], folderId: string | null): Promise<{
  movedCount: number
  folderId: string | null
}> {
  const response = await fetch('/api/admin/media/move', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keys, folderId }),
  })
  return parseResponse<{ movedCount: number; folderId: string | null }>(response)
}

export async function importLibraryMedia(file: File, kind?: MediaKind, folderId?: string | null) {
  const params = new URLSearchParams({ filename: file.name })
  if (kind) params.set('kind', kind)
  if (folderId) params.set('folderId', folderId)
  const response = await fetch('/api/admin/media?' + params, {
    method: 'POST', credentials: 'same-origin', body: file,
    headers: { 'Content-Type': 'application/octet-stream' },
    signal: AbortSignal.timeout(600000),
  })
  return parseResponse<{ item: LibraryMedia; compression?: CompressionSummary }>(response)
}

export async function reserveMediaJob(input: {
  filename: string
  kind: MediaKind
  originalBytes: number
  folderId?: string | null
}): Promise<MediaJobRecord> {
  const response = await fetch('/api/admin/media/jobs', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const payload = await parseResponse<{ job: MediaJobRecord }>(response)
  return payload.job
}

export async function markMediaJobFailed(id: string, message?: string): Promise<void> {
  await fetch(`/api/admin/media/jobs/${encodeURIComponent(id)}/fail`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  }).catch(() => {})
}

export async function fetchMediaJob(id: string, signal?: AbortSignal): Promise<MediaJobRecord> {
  const response = await fetch(`/api/admin/media/jobs/${encodeURIComponent(id)}`, {
    credentials: 'same-origin',
    signal,
  })
  const payload = await parseResponse<{ job: MediaJobRecord }>(response)
  return payload.job
}

export async function fetchMediaJobs(signal?: AbortSignal): Promise<MediaJobRecord[]> {
  const response = await fetch('/api/admin/media/jobs', {
    credentials: 'same-origin',
    signal,
  })
  const payload = await parseResponse<{ jobs: MediaJobRecord[] }>(response)
  return Array.isArray(payload?.jobs) ? payload.jobs : []
}

/**
 * Streams a media file via XMLHttpRequest to expose real-time 0–100% network upload progress
 * and creates/attaches an asynchronous server processing job.
 */
export function importLibraryMediaWithProgress(
  file: File,
  options: {
    kind?: MediaKind
    jobId?: string
    folderId?: string | null
    signal?: AbortSignal
    onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void
  } = {},
): Promise<{ job: MediaJobRecord }> {
  return new Promise((resolve, reject) => {
    const params = new URLSearchParams({ filename: file.name, async: '1' })
    if (options.kind) params.set('kind', options.kind)
    if (options.jobId) params.set('jobId', options.jobId)
    if (options.folderId) params.set('folderId', options.folderId)

    const xhr = new XMLHttpRequest()
    let settled = false

    const cleanup = () => {
      options.signal?.removeEventListener('abort', handleAbort)
    }
    const handleAbort = () => {
      if (settled) return
      xhr.abort()
    }

    if (options.signal?.aborted) {
      reject(new DOMException('Import annulé.', 'AbortError'))
      return
    }
    options.signal?.addEventListener('abort', handleAbort, { once: true })

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || event.total <= 0) return
      const pct = Math.min(100, Math.max(0, Math.round((event.loaded / event.total) * 100)))
      options.onProgress?.(pct, event.loaded, event.total)
    }

    xhr.onload = () => {
      if (settled) return
      settled = true
      cleanup()
      let payload: Record<string, unknown> | null = null
      try {
        payload = xhr.responseText ? (JSON.parse(xhr.responseText) as Record<string, unknown>) : null
      } catch {
        payload = null
      }
      if (xhr.status >= 200 && xhr.status < 300 && payload?.job) {
        resolve({ job: payload.job as MediaJobRecord })
        return
      }
      if (xhr.status === 401 && typeof window !== 'undefined') {
        window.dispatchEvent(new Event('koinonia:admin-session-expired'))
      }
      const msg =
        (typeof payload?.error === 'string' && payload.error) ||
        (typeof payload?.message === 'string' && payload.message) ||
        'Impossible d’importer ce fichier sur le serveur.'
      reject(new Error(msg))
    }

    xhr.onerror = () => {
      if (settled) return
      settled = true
      cleanup()
      reject(new Error('Connexion interrompue pendant l’envoi du fichier.'))
    }

    xhr.onabort = () => {
      if (settled) return
      settled = true
      cleanup()
      reject(new DOMException('Import annulé.', 'AbortError'))
    }

    xhr.open('POST', `/api/admin/media?${params.toString()}`, true)
    xhr.withCredentials = true
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    xhr.send(file)
  })
}
