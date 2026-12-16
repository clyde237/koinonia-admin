import { parseResponse } from './breakfasts-client.ts'
import type { Breakfast } from '../workspace/model.ts'

export type FacebookAccountSummary = {
  accountId: string
  username?: string
  displayName?: string
  profileUrl?: string
  isActive: boolean
  status?: 'healthy' | 'warning' | 'error'
  canPost?: boolean
  canFetchAnalytics?: boolean
  needsReconnect?: boolean
  issues?: string[]
}

export type FacebookPageSummary = {
  id: string
  name: string
  username?: string
  category?: string
  fanCount?: number
}

export type FacebookDiscoveryStatus = {
  configured: boolean
  connected: boolean
  hasAnalyticsAccess: boolean
  accounts: FacebookAccountSummary[]
  selectedAccount?: FacebookAccountSummary | null
  pages: FacebookPageSummary[]
  selectedPageId: string | null
  selectedPageName: string | null
}

export type FacebookSettingsRecord = {
  accountId: string | null
  pageId: string | null
  pageName: string | null
  updatedBy: string | null
  updatedAt: string | null
}

export type FacebookPublicationRecord = {
  id: string
  breakfastId: string | null
  breakfastTitle?: string | null
  formatKind: 'video' | 'reading' | 'manual'
  zernioPostId: string | null
  accountId: string | null
  pageId: string | null
  platformPostId: string | null
  platformPostUrl: string | null
  content: string
  mediaType: 'none' | 'image' | 'video'
  status: 'published' | 'scheduled' | 'failed' | 'pending' | 'cancelled'
  errorMessage: string | null
  scheduledFor: string | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
}

export type FacebookAnalyticsMetric = {
  key: string
  total: number
  values: Array<{ date: string; value: number }>
}

export type FacebookAnalyticsPostItem = {
  id: string
  content: string
  publishedAt: string | null
  platformPostUrl: string | null
  mediaType: string
  impressions: number
  reach: number
  likes: number
  comments: number
  shares: number
  clicks: number
  views: number
  engagementRate: number
}

export type FacebookDemographicsEntry = {
  dimension: string
  value: number
}

export type FacebookAnalyticsReport = {
  configured: boolean
  connected: boolean
  analyticsAvailable: boolean
  unavailableReason?: 'not_configured' | 'no_account' | 'addon_required' | 'permission_missing' | 'upstream_error'
  message?: string
  account?: FacebookAccountSummary
  page?: FacebookPageSummary | null
  dateRange: { from: string; to: string }
  kpis: {
    pageViews: number
    mediaViews: number
    uniqueReach: number
    postEngagements: number
    videoViews: number
    followers: number
    followersGained: number
    followersLost: number
    followerGrowth: number
    followerGrowthPercentage: number
  }
  metrics: Record<string, FacebookAnalyticsMetric>
  followerTimeline: Array<{ date: string; followers: number }>
  posts: FacebookAnalyticsPostItem[]
  demographics: {
    countries: FacebookDemographicsEntry[]
    cities: FacebookDemographicsEntry[]
  }
  unavailableMetrics: Array<{ metric: string; reason: string; message?: string }>
}

export function formatBreakfastFacebookDraft(
  breakfast: Pick<Breakfast, 'title' | 'reference' | 'summary' | 'text' | 'prayer' | 'scriptureText'>,
): string {
  const header = breakfast.reference.trim()
    ? `🥐 ${breakfast.title.trim()} — ${breakfast.reference.trim()}`
    : `🥐 ${breakfast.title.trim()}`
  const parts = [header]
  if (breakfast.scriptureText?.trim()) {
    parts.push(`« ${breakfast.scriptureText.trim()} »`)
  }
  const body = breakfast.summary.trim() || breakfast.text.trim()
  if (body) parts.push(body)
  if (breakfast.prayer?.trim()) {
    parts.push(`🙏 ${breakfast.prayer.trim()}`)
  }
  parts.push('Koinonia · Méditation matinale quotidienne')
  return parts.join('\n\n')
}

export async function fetchFacebookStatus(
  refresh = false,
  signal?: AbortSignal,
): Promise<FacebookDiscoveryStatus> {
  const url = refresh ? '/api/admin/facebook/status?refresh=1' : '/api/admin/facebook/status'
  const response = await fetch(url, {
    credentials: 'same-origin',
    signal,
  })
  return parseResponse<FacebookDiscoveryStatus>(response)
}

export async function selectFacebookPage(
  accountId: string,
  pageId: string,
): Promise<FacebookSettingsRecord> {
  const response = await fetch('/api/admin/facebook/page', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ accountId, pageId }),
  })
  return parseResponse<FacebookSettingsRecord>(response)
}

export async function fetchFacebookPublications(
  signal?: AbortSignal,
): Promise<FacebookPublicationRecord[]> {
  const response = await fetch('/api/admin/facebook/publications', {
    credentials: 'same-origin',
    signal,
  })
  const payload = await parseResponse<{ items: FacebookPublicationRecord[] }>(response)
  return Array.isArray(payload.items) ? payload.items : []
}

export async function publishFacebookPost(payload: {
  content?: string
  breakfastId?: string
  publishBothFormats?: boolean
  pageId?: string
  scheduledFor?: string
  imageUrl?: string
}): Promise<{ publications: FacebookPublicationRecord[]; message?: string }> {
  const response = await fetch('/api/admin/facebook/posts', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(120_000),
  })
  return parseResponse<{ publications: FacebookPublicationRecord[]; message?: string }>(response)
}

export async function publishBreakfastOnFacebook(
  breakfastId: string,
  force = true,
): Promise<{ publications: FacebookPublicationRecord[] }> {
  const response = await fetch(`/api/admin/facebook/breakfasts/${encodeURIComponent(breakfastId)}/publish`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ force }),
    signal: AbortSignal.timeout(120_000),
  })
  return parseResponse<{ publications: FacebookPublicationRecord[] }>(response)
}

export async function cancelFacebookPublication(
  publicationId: string,
): Promise<FacebookPublicationRecord> {
  const response = await fetch(`/api/admin/facebook/publications/${encodeURIComponent(publicationId)}/cancel`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  })
  const payload = await parseResponse<{ publication: FacebookPublicationRecord }>(response)
  return payload.publication
}

export async function deleteFacebookPublication(publicationId: string): Promise<void> {
  const response = await fetch(`/api/admin/facebook/publications/${encodeURIComponent(publicationId)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  })
  await parseResponse<{ ok?: boolean }>(response)
}

export async function fetchFacebookAnalytics(
  options: { fromDate?: string; toDate?: string } = {},
  signal?: AbortSignal,
): Promise<FacebookAnalyticsReport> {
  const query = new URLSearchParams()
  if (options.fromDate) query.set('fromDate', options.fromDate)
  if (options.toDate) query.set('toDate', options.toDate)
  const qs = query.toString()
  const response = await fetch(`/api/admin/facebook/analytics${qs ? `?${qs}` : ''}`, {
    credentials: 'same-origin',
    signal,
  })
  return parseResponse<FacebookAnalyticsReport>(response)
}
