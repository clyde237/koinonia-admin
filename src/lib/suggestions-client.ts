import { parseResponse } from './breakfasts-client.ts'

export type SuggestionTarget = 'app' | 'admin' | 'other'
export type SuggestionKind = 'bug' | 'improvement'
export type SuggestionStatus = 'pending' | 'done'

export type AdminSuggestion = {
  id: string
  referenceCode: string
  target: SuggestionTarget
  kind: SuggestionKind
  description: string
  proposedSolution: string
  hasImage: boolean
  imageUrl?: string
  status: SuggestionStatus
  createdAt: string
  resolvedAt?: string
  resolvedBy?: string
}

export type PublicSuggestionReceipt = {
  id: string
  referenceCode: string
  target: SuggestionTarget
  kind: SuggestionKind
  status: SuggestionStatus
  hasImage: boolean
  createdAt: string
}

export const SUGGESTION_IMAGE_MAX_BYTES = 5 * 1024 * 1024

export function suggestionTargetLabel(target: SuggestionTarget): string {
  if (target === 'app') return 'App mobile'
  if (target === 'admin') return 'Admin'
  return 'Autre'
}

export function suggestionKindLabel(kind: SuggestionKind): string {
  return kind === 'bug' ? 'Bug / Problème' : 'Amélioration'
}

export function suggestionStatusLabel(status: SuggestionStatus): string {
  return status === 'done' ? 'Archivée' : 'À traiter'
}

export async function submitPublicSuggestion(input: {
  target: SuggestionTarget
  kind: SuggestionKind
  description: string
  proposedSolution?: string
  imageFile?: File | null
}): Promise<PublicSuggestionReceipt> {
  if (input.imageFile) {
    if (input.imageFile.size > SUGGESTION_IMAGE_MAX_BYTES) {
      throw new Error('La capture d’écran ne doit pas dépasser 5 Mo.')
    }
    const form = new FormData()
    form.set('target', input.target)
    form.set('kind', input.kind)
    form.set('description', input.description.trim())
    if (input.proposedSolution?.trim()) {
      form.set('proposedSolution', input.proposedSolution.trim())
    }
    form.set('image', input.imageFile)
    const response = await fetch('/api/suggestions', {
      method: 'POST',
      body: form,
    })
    return parseResponse<PublicSuggestionReceipt>(response)
  }

  const response = await fetch('/api/suggestions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      target: input.target,
      kind: input.kind,
      description: input.description.trim(),
      ...(input.proposedSolution?.trim() ? { proposedSolution: input.proposedSolution.trim() } : {}),
    }),
  })
  return parseResponse<PublicSuggestionReceipt>(response)
}

export async function fetchAdminSuggestions(signal?: AbortSignal): Promise<AdminSuggestion[]> {
  const response = await fetch('/api/admin/suggestions', {
    credentials: 'same-origin',
    signal,
  })
  const data = await parseResponse<AdminSuggestion[]>(response)
  return Array.isArray(data) ? data : []
}

export async function fetchAdminSuggestion(id: string, signal?: AbortSignal): Promise<AdminSuggestion> {
  const response = await fetch(`/api/admin/suggestions/${encodeURIComponent(id)}`, {
    credentials: 'same-origin',
    signal,
  })
  return parseResponse<AdminSuggestion>(response)
}

export async function updateAdminSuggestionStatus(
  id: string,
  status: SuggestionStatus,
): Promise<AdminSuggestion> {
  const response = await fetch(`/api/admin/suggestions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
  return parseResponse<AdminSuggestion>(response)
}

export async function deleteAdminSuggestion(id: string): Promise<void> {
  const response = await fetch(`/api/admin/suggestions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  })
  await parseResponse<{ deleted: string }>(response)
}
