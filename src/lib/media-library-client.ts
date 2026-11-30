import { parseResponse, type CompressionSummary } from './breakfasts-client.ts'

export type MediaKind = 'image' | 'video' | 'pdf' | 'audio'
export type LibraryMedia = {
  key: string
  name: string
  url: string
  thumbnailUrl?: string
  kind: MediaKind
  mime: string
  size: number
  modifiedAt?: string
}

export const mediaLabels: Record<MediaKind, string> = {
  image: 'Images', video: 'Vidéos', pdf: 'Documents PDF', audio: 'Audios',
}

export const mediaAccept: Record<MediaKind, string> = {
  image: '.jpg,.jpeg,.png,.webp', video: '.mp4,.mov,.webm,.m4v', pdf: '.pdf', audio: '.mp3',
}

export async function listLibraryMedia(signal: AbortSignal): Promise<LibraryMedia[]> {
  const items = new Map<string, LibraryMedia>()
  const cursors = new Set<string>()
  let cursor: string | undefined
  do {
    const params = cursor ? '?' + new URLSearchParams({ cursor }) : ''
    const response = await fetch('/api/admin/media' + params, { credentials: 'same-origin', signal })
    const page = await parseResponse<{ items: LibraryMedia[]; nextCursor?: string }>(response)
    if (!Array.isArray(page?.items)) throw new Error('La liste des médias reçue est invalide.')
    for (const item of page.items) items.set(item.key, item)
    cursor = page.nextCursor
    if (cursor && cursors.has(cursor)) throw new Error('La liste des médias est incomplète.')
    if (cursor) cursors.add(cursor)
  } while (cursor)
  return [...items.values()].sort((a, b) => (b.modifiedAt ?? '').localeCompare(a.modifiedAt ?? '') || a.name.localeCompare(b.name, 'fr'))
}

export async function importLibraryMedia(file: File, kind?: MediaKind) {
  const params = new URLSearchParams({ filename: file.name })
  if (kind) params.set('kind', kind)
  const response = await fetch('/api/admin/media?' + params, {
    method: 'POST', credentials: 'same-origin', body: file,
    headers: { 'Content-Type': 'application/octet-stream' },
    signal: AbortSignal.timeout(600000),
  })
  return parseResponse<{ item: LibraryMedia; compression?: CompressionSummary }>(response)
}
