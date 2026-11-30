import { parseResponse } from './breakfasts-client.ts'

export type EventStatus = 'draft' | 'published' | 'archived'

export type AdminEvent = {
  id: string
  title: string
  description: string
  eventDate: string
  eventTime: string
  location: string
  communityId?: string
  status: EventStatus
  featured: boolean
  hasImage: boolean
  imageUrl?: string
  createdBy?: string
  updatedBy?: string
  createdAt: string
  updatedAt: string
}

export type EventCreateInput = {
  title: string
  description: string
  eventDate: string
  eventTime: string
  location: string
  image?: string | null
  status?: 'draft' | 'published'
  featured?: boolean
  communityId?: string | null
}

export type EventUpdateInput = {
  title?: string
  description?: string
  eventDate?: string
  eventTime?: string
  location?: string
  image?: string | null
  status?: EventStatus
  featured?: boolean
  communityId?: string | null
}

export function eventStatusLabel(status: EventStatus): 'Publié' | 'Brouillon' | 'Archivé' {
  if (status === 'published') return 'Publié'
  if (status === 'archived') return 'Archivé'
  return 'Brouillon'
}

export async function fetchAdminEvents(signal?: AbortSignal): Promise<AdminEvent[]> {
  const response = await fetch('/api/admin/events', { credentials: 'same-origin', signal })
  const data = await parseResponse<AdminEvent[]>(response)
  return Array.isArray(data) ? data : []
}

export async function createAdminEvent(payload: EventCreateInput): Promise<AdminEvent> {
  const response = await fetch('/api/admin/events', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return parseResponse<AdminEvent>(response)
}

export async function updateAdminEvent(id: string, payload: EventUpdateInput): Promise<AdminEvent> {
  const response = await fetch(`/api/admin/events/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  return parseResponse<AdminEvent>(response)
}

export async function setAdminEventFeatured(id: string, featured: boolean): Promise<AdminEvent> {
  const response = await fetch(`/api/admin/events/${encodeURIComponent(id)}/feature`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ featured }),
  })
  return parseResponse<AdminEvent>(response)
}

export async function archiveAdminEvent(id: string): Promise<AdminEvent> {
  const response = await fetch(`/api/admin/events/${encodeURIComponent(id)}/archive`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  })
  return parseResponse<AdminEvent>(response)
}

export async function restoreAdminEvent(id: string, status: 'draft' | 'published' = 'draft'): Promise<AdminEvent> {
  const response = await fetch(`/api/admin/events/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
  return parseResponse<AdminEvent>(response)
}

export async function deleteAdminEvent(id: string): Promise<void> {
  const response = await fetch(`/api/admin/events/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  })
  await parseResponse<{ deleted: string }>(response)
}
