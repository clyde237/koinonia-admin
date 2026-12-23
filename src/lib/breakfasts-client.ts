import {
  dayISO,
  type Breakfast,
  type BreakfastFacebookPublication,
  type PendingVideoJob,
  type PublicationStatus,
  type R2StorageStatus,
} from '../workspace/model.ts'

export type ApiBreakfastFormat = 'video' | 'text' | 'both'
export type ApiBreakfastStatus = 'published' | 'scheduled' | 'draft' | 'archived'

export type ApiAdminBreakfast = {
  id: string
  title: string
  summary?: string
  text?: string
  prayer?: string
  author?: string
  scriptureRef?: string
  scriptureText?: string
  dailyVerseRef?: string
  dailyVerseRefEn?: string
  tags?: string[]
  format: ApiBreakfastFormat
  status?: ApiBreakfastStatus
  publishedOn?: string
  publishTime?: string
  thumbnailUrl?: string
  coverUrl?: string
  videoUrl?: string
  audioUrl?: string
  pdfUrl?: string
  hasVideo?: boolean
  hasAudio?: boolean
  hasPdf?: boolean
  videoSizeBytes?: number
  videoOriginalBytes?: number
  storage?: 'r2' | 'local'
  createdAt?: string
  updatedAt?: string
  pendingVideoJob?: PendingVideoJob
  facebookPublications?: BreakfastFacebookPublication[]
}

export type CompressionSummary = {
  originalBytes: number
  compressedBytes: number
  savedBytes: number
  savedPercent: number
  durationSeconds: number
  storage: 'r2' | 'local'
}

export function formatToApi(format: Breakfast['format']): ApiBreakfastFormat {
  if (format === 'Vidéo') return 'video'
  if (format === 'Lecture') return 'text'
  return 'both'
}

export function formatFromApi(format: ApiBreakfastFormat): Breakfast['format'] {
  if (format === 'video') return 'Vidéo'
  if (format === 'text') return 'Lecture'
  return 'Vidéo + lecture'
}

export function statusToApi(status: PublicationStatus): ApiBreakfastStatus {
  if (status === 'Publié') return 'published'
  if (status === 'Programmé') return 'scheduled'
  if (status === 'Archivé') return 'archived'
  return 'draft'
}

export function statusFromApi(status?: ApiBreakfastStatus): PublicationStatus {
  if (status === 'scheduled') return 'Programmé'
  if (status === 'draft') return 'Brouillon'
  if (status === 'archived') return 'Archivé'
  return 'Publié'
}

export function mapApiBreakfast(item: ApiAdminBreakfast): Breakfast {
  return {
    id: item.id,
    title: item.title,
    summary: item.summary ?? '',
    text: item.text ?? '',
    prayer: item.prayer ?? '',
    author: item.author || 'Koinonia',
    reference: item.scriptureRef ?? '',
    scriptureText: item.scriptureText ?? '',
    dailyVerseRef: item.dailyVerseRef ?? '',
    dailyVerseRefEn: item.dailyVerseRefEn ?? '',
    date: item.publishedOn ?? dayISO(),
    time: item.publishTime ?? '06:00',
    status: statusFromApi(item.status),
    format: formatFromApi(item.format),
    coverImage: item.coverUrl,
    thumbnailImage: item.thumbnailUrl,
    image: (item.format === 'text' ? item.coverUrl : item.thumbnailUrl) ?? '',
    tags: Array.isArray(item.tags) ? item.tags : [],
    source: 'catalogue',
    videoUrl: item.videoUrl,
    pdfUrl: item.pdfUrl,
    hasVideo: item.hasVideo ?? Boolean(item.videoUrl),
    hasAudio: item.hasAudio ?? Boolean(item.audioUrl),
    hasPdf: item.hasPdf ?? Boolean(item.pdfUrl),
    videoSizeBytes: item.videoSizeBytes ?? 0,
    videoOriginalBytes: item.videoOriginalBytes ?? 0,
    storage: item.storage,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    ...(item.pendingVideoJob ? { pendingVideoJob: item.pendingVideoJob } : {}),
    ...(Array.isArray(item.facebookPublications) ? { facebookPublications: item.facebookPublications } : {}),
  }
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 Mo'
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} Go`
}

export async function parseResponse<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401) {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('koinonia:admin-session-expired'))
    }
    const msg = payload?.error || payload?.message || 'Opération impossible sur le serveur.'
    throw new Error(msg)
  }
  return payload as T
}

export async function fetchAdminBreakfasts(
  signal?: AbortSignal,
): Promise<Breakfast[]> {
  const response = await fetch('/api/admin/breakfasts', {
    credentials: 'same-origin',
    signal,
  })
  const items = await parseResponse<ApiAdminBreakfast[]>(response)
  if (!Array.isArray(items)) throw new Error('Le catalogue reçu est invalide.')
  return items.map(mapApiBreakfast)
}

export async function fetchR2StorageStats(signal?: AbortSignal): Promise<R2StorageStatus> {
  const response = await fetch('/api/admin/breakfasts/storage', {
    credentials: 'same-origin',
    signal,
  })
  return parseResponse<R2StorageStatus>(response)
}

export type SaveBreakfastPayload = {
  id?: string
  title: string
  summary: string
  text: string
  prayer?: string
  author: string
  scriptureRef: string
  scriptureText?: string
  dailyVerseRef?: string
  dailyVerseRefEn?: string
  tags: string[]
  format: ApiBreakfastFormat
  status: ApiBreakfastStatus
  publishedOn: string | null
  publishTime: string
}

export type BreakfastMediaSelection = { video?: string | null; pdf?: string | null; cover?: string | null }

export type BreakfastFacebookSummary = {
  attempted: boolean
  skippedReason?: 'not_configured' | 'no_account' | 'already_published'
  message?: string
  publications: BreakfastFacebookPublication[]
}

export async function saveAdminBreakfast(
  breakfastId: string | undefined,
  isNew: boolean,
  payload: SaveBreakfastPayload,
  media?: BreakfastMediaSelection,
  videoJobId?: string | null,
): Promise<{ item: Breakfast; compression?: CompressionSummary; facebookSummary?: BreakfastFacebookSummary }> {
  const url = isNew
    ? '/api/admin/breakfasts'
    : `/api/admin/breakfasts/${encodeURIComponent(breakfastId!)}`
  const response = await fetch(url, {
    method: isNew ? 'POST' : 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      media,
      ...(videoJobId !== undefined ? { videoJobId } : {}),
    }),
    signal: AbortSignal.timeout(240000),
  })

  const res = await parseResponse<{
    item: ApiAdminBreakfast
    compression?: CompressionSummary
    facebookSummary?: BreakfastFacebookSummary
  }>(response)
  return {
    item: mapApiBreakfast(res.item),
    compression: res.compression,
    facebookSummary: res.facebookSummary,
  }
}

export async function deleteAdminBreakfast(id: string): Promise<void> {
  const response = await fetch(`/api/admin/breakfasts/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    signal: AbortSignal.timeout(30000),
  })
  await parseResponse<{ deleted: boolean; id: string }>(response)
}
