import { parseResponse } from './breakfasts-client.ts'

export type BookAccessType = 'free' | 'paid'
export type BookStatus = 'draft' | 'published' | 'archived'

export type BookCategory = {
  id: string
  name: string
  slug: string
}

export type AdminBook = {
  id: string
  title: string
  author: string
  description: string
  accessType: BookAccessType
  priceFcfa: number
  status: BookStatus
  hasPdf: boolean
  hasCover: boolean
  coverUrl?: string
  pageCount: number
  categories: BookCategory[]
  purchaseCount: number
  createdBy?: string
  createdAt: string
  updatedAt: string
}

export type BookPurchase = {
  bookId: string
  userId: string
  displayName?: string
  email?: string
  status: 'paid' | 'revoked'
  grantedBy?: string
  reference?: string
  paidAt: string
}

export type SaveBookPayload = {
  title: string
  author: string
  description: string
  accessType: BookAccessType
  priceFcfa: number
  status: BookStatus
  categories: string[]
  pdfFile?: File | null
  coverFile?: File | null
  removeCover?: boolean
}

export function bookStatusLabel(status: BookStatus): 'Publié' | 'Brouillon' | 'Archivé' {
  if (status === 'published') return 'Publié'
  if (status === 'archived') return 'Archivé'
  return 'Brouillon'
}

export function slugifyCategoryName(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

export async function fetchBookCategories(signal?: AbortSignal): Promise<BookCategory[]> {
  const response = await fetch('/api/admin/library/categories', {
    credentials: 'same-origin',
    signal,
  })
  const data = await parseResponse<BookCategory[]>(response)
  return Array.isArray(data) ? data : []
}

export async function fetchAdminBooks(signal?: AbortSignal): Promise<AdminBook[]> {
  const response = await fetch('/api/admin/library/books', {
    credentials: 'same-origin',
    signal,
  })
  const data = await parseResponse<AdminBook[]>(response)
  return Array.isArray(data) ? data : []
}

export function buildBookFormData(payload: SaveBookPayload): FormData {
  const form = new FormData()
  form.set('title', payload.title.trim())
  form.set('author', payload.author.trim())
  form.set('description', payload.description.trim())
  form.set('accessType', payload.accessType)
  form.set('priceFcfa', String(payload.accessType === 'free' ? 0 : Math.max(0, Math.round(payload.priceFcfa))))
  form.set('status', payload.status)
  form.set('categories', JSON.stringify(payload.categories))
  if (payload.removeCover) form.set('removeCover', 'true')
  if (payload.pdfFile) form.set('pdf', payload.pdfFile)
  if (payload.coverFile) form.set('cover', payload.coverFile)
  return form
}

export async function saveAdminBook(
  payload: SaveBookPayload,
  editingId?: string,
  onProgress?: (percent: number) => void,
): Promise<AdminBook> {
  const url = editingId
    ? `/api/admin/library/books/${encodeURIComponent(editingId)}`
    : '/api/admin/library/books'
  const method = editingId ? 'PUT' : 'POST'
  const form = buildBookFormData(payload)

  if (onProgress && typeof XMLHttpRequest !== 'undefined') {
    return new Promise<AdminBook>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open(method, url)
      xhr.withCredentials = true
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)))
        }
      }
      xhr.onload = () => {
        onProgress(100)
        try {
          const parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(parsed as AdminBook)
            return
          }
          reject(new Error(parsed?.error || parsed?.message || 'Impossible d’enregistrer le livre.'))
        } catch {
          reject(new Error('Réponse invalide du serveur.'))
        }
      }
      xhr.onerror = () => reject(new Error('Erreur réseau pendant l’envoi du livre.'))
      xhr.send(form)
    })
  }

  const response = await fetch(url, {
    method,
    credentials: 'same-origin',
    body: form,
  })
  return parseResponse<AdminBook>(response)
}

export async function deleteAdminBook(id: string): Promise<void> {
  const response = await fetch(`/api/admin/library/books/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  })
  await parseResponse<{ deleted: string }>(response)
}

export async function fetchBookPurchases(bookId: string, signal?: AbortSignal): Promise<BookPurchase[]> {
  const response = await fetch(`/api/admin/library/books/${encodeURIComponent(bookId)}/purchases`, {
    credentials: 'same-origin',
    signal,
  })
  const data = await parseResponse<BookPurchase[]>(response)
  return Array.isArray(data) ? data : []
}

export async function grantBookPurchase(
  bookId: string,
  identifier: string,
  reference?: string,
): Promise<BookPurchase> {
  const response = await fetch(`/api/admin/library/books/${encodeURIComponent(bookId)}/purchases`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, ...(reference?.trim() ? { reference: reference.trim() } : {}) }),
  })
  return parseResponse<BookPurchase>(response)
}

export async function revokeBookPurchase(bookId: string, userId: string): Promise<void> {
  const response = await fetch(
    `/api/admin/library/books/${encodeURIComponent(bookId)}/purchases/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
    },
  )
  await parseResponse<{ revoked: string }>(response)
}
