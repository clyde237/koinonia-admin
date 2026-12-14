import { parseResponse } from './breakfasts-client.ts'

export const COMMUNITY_CATEGORIES = [
  'Prière',
  'Villes',
  'Jeunesse',
  'Méditation',
  'Famille',
  'Étude biblique',
  'Partage',
  'Vie chrétienne',
] as const

export const COMMUNITY_COLORS = ['mint', 'sand', 'blue', 'amber', 'rose', 'violet', 'teal', 'slate'] as const
export type CommunityCategory = typeof COMMUNITY_CATEGORIES[number]
export type CommunityColorPreset = typeof COMMUNITY_COLORS[number]
export type CommunityColor = CommunityColorPreset | `#${string}`
export type CommunityStatus = 'active' | 'suspended'
export type MembershipStatus = 'pending' | 'member' | 'rejected' | 'suspended'
export type MemberCommunityRole = 'member' | 'moderator'
export type PlatformMemberStatus = 'active' | 'suspended'

export const COMMUNITY_COLOR_TOKENS: Record<
  CommunityColorPreset,
  { label: string; swatch: string; bg: string; accent: string }
> = {
  mint: { label: 'Sauge & Menthe', swatch: '#2F8A73', bg: '#E8F1E9', accent: '#235E4E' },
  sand: { label: 'Sable doux', swatch: '#B58947', bg: '#F6EFDF', accent: '#8C6226' },
  blue: { label: 'Bleu profond', swatch: '#3B6BA5', bg: '#E8EDF4', accent: '#2D5282' },
  amber: { label: 'Or chaleureux', swatch: '#D18B1E', bg: '#FBF0D9', accent: '#9A6211' },
  rose: { label: 'Terracotta & Rose', swatch: '#C0566A', bg: '#FAEAEE', accent: '#933648' },
  violet: { label: 'Prune & Lavande', swatch: '#7251A1', bg: '#EFEAFA', accent: '#54387E' },
  teal: { label: 'Océan & Émeraude', swatch: '#1E7F91', bg: '#E4F3F6', accent: '#155D6B' },
  slate: { label: 'Ardoise sobre', swatch: '#4B5E73', bg: '#EAEFF4', accent: '#354454' },
}

export function communityColorTokens(color: string): { label: string; swatch: string; bg: string; accent: string } {
  if ((COMMUNITY_COLORS as readonly string[]).includes(color)) {
    return COMMUNITY_COLOR_TOKENS[color as CommunityColorPreset]
  }
  if (/^#[0-9a-fA-F]{6}$/.test(color)) {
    return {
      label: `Couleur ${color.toUpperCase()}`,
      swatch: color,
      bg: `${color}1F`,
      accent: color,
    }
  }
  return COMMUNITY_COLOR_TOKENS.mint
}

export type AssignableAdmin = {
  id: string
  name: string
  email: string
}

export type AdminCommunity = {
  id: string
  name: string
  description: string
  category: string
  color: string
  photoUrl?: string
  hasPhoto?: boolean
  readOnly: boolean
  status: CommunityStatus
  membersCount: number
  pendingCount: number
  suspendedMembersCount: number
  messagesCount: number
  assignedAdmins: AssignableAdmin[]
  createdAt: string
  updatedAt: string
}

export type CommunityMember = {
  communityId: string
  communityName: string
  userId: string
  displayName: string
  email: string
  country: string
  city: string
  church: string
  status: MembershipStatus
  role: MemberCommunityRole
  decisionReason: string
  notificationsEnabled: boolean
  platformStatus: PlatformMemberStatus
  joinedAt: string
  decidedAt?: string
}

export type PlatformMember = {
  userId: string
  displayName: string
  email: string
  phone: string
  country: string
  city: string
  church: string
  noChurch: boolean
  status: PlatformMemberStatus
  joinedAt: string
  communities: {
    communityId: string
    communityName: string
    status: MembershipStatus
    role: MemberCommunityRole
  }[]
}

export type CommunityMessage = {
  id: string
  communityId: string
  senderName: string
  senderRole: 'admin' | 'moderator' | 'member'
  avatarInitials: string
  body: string
  audioUrl?: string
  audioDurationMs?: number
  pinnedAt?: string | null
  createdAt: string
  timeLabel: string
}

export type CommunityWriteInput = {
  name: string
  description: string
  category: string
  color: string
  photo?: string | null
  readOnly: boolean
  status?: CommunityStatus
  assignedAdminIds?: string[]
}

export async function fetchAdminCommunities(signal?: AbortSignal): Promise<AdminCommunity[]> {
  const response = await fetch('/api/admin/communities', { credentials: 'same-origin', signal })
  const data = await parseResponse<AdminCommunity[]>(response)
  return Array.isArray(data) ? data : []
}

export async function fetchAssignableCommunityAdmins(signal?: AbortSignal): Promise<AssignableAdmin[]> {
  const response = await fetch('/api/admin/communities/admins/assignable', { credentials: 'same-origin', signal })
  return parseResponse<AssignableAdmin[]>(response)
}

export async function createAdminCommunity(payload: CommunityWriteInput): Promise<AdminCommunity> {
  const response = await fetch('/api/admin/communities', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await parseResponse<{ item: AdminCommunity }>(response)
  return data.item
}

export async function updateAdminCommunity(id: string, payload: Partial<CommunityWriteInput>): Promise<AdminCommunity> {
  const response = await fetch(`/api/admin/communities/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await parseResponse<{ item: AdminCommunity }>(response)
  return data.item
}

export async function deleteAdminCommunity(id: string): Promise<void> {
  const response = await fetch(`/api/admin/communities/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  })
  await parseResponse<{ deleted: boolean }>(response)
}

export async function fetchAdminMemberships(communityId?: string, signal?: AbortSignal): Promise<CommunityMember[]> {
  const query = communityId ? `?communityId=${encodeURIComponent(communityId)}` : ''
  const response = await fetch('/api/admin/memberships' + query, { credentials: 'same-origin', signal })
  const data = await parseResponse<CommunityMember[]>(response)
  return Array.isArray(data) ? data : []
}

export async function decideMembership(
  communityId: string,
  userId: string,
  status: MembershipStatus,
  reason?: string,
): Promise<CommunityMember> {
  const response = await fetch(
    `/api/admin/memberships/${encodeURIComponent(communityId)}/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, ...(reason !== undefined ? { reason } : {}) }),
    },
  )
  const data = await parseResponse<{ item: CommunityMember }>(response)
  return data.item
}

export async function addMemberToCommunity(communityId: string, userId: string): Promise<CommunityMember> {
  const response = await fetch(`/api/admin/communities/${encodeURIComponent(communityId)}/members`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  })
  const data = await parseResponse<{ item: CommunityMember }>(response)
  return data.item
}

export async function updateCommunityMember(
  communityId: string,
  userId: string,
  patch: { status?: MembershipStatus; role?: MemberCommunityRole; reason?: string },
): Promise<CommunityMember> {
  const response = await fetch(
    `/api/admin/communities/${encodeURIComponent(communityId)}/members/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    },
  )
  const data = await parseResponse<{ item: CommunityMember }>(response)
  return data.item
}

export async function removeMemberFromCommunity(communityId: string, userId: string): Promise<void> {
  const response = await fetch(
    `/api/admin/communities/${encodeURIComponent(communityId)}/members/${encodeURIComponent(userId)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
    },
  )
  await parseResponse<{ deleted: boolean }>(response)
}

export async function fetchPlatformMembers(signal?: AbortSignal): Promise<PlatformMember[]> {
  const response = await fetch('/api/admin/members', { credentials: 'same-origin', signal })
  const data = await parseResponse<PlatformMember[]>(response)
  return Array.isArray(data) ? data : []
}

export async function updatePlatformMemberStatus(userId: string, status: PlatformMemberStatus): Promise<void> {
  const response = await fetch(`/api/admin/members/${encodeURIComponent(userId)}/status`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  })
  await parseResponse<{ userId: string; status: PlatformMemberStatus }>(response)
}

export async function fetchCommunityMessages(communityId: string, signal?: AbortSignal): Promise<CommunityMessage[]> {
  const response = await fetch(`/api/admin/communities/${encodeURIComponent(communityId)}/messages`, {
    credentials: 'same-origin',
    signal,
  })
  const data = await parseResponse<CommunityMessage[]>(response)
  return Array.isArray(data) ? data : []
}

export async function postCommunityMessage(communityId: string, body: string): Promise<CommunityMessage> {
  const response = await fetch(`/api/admin/communities/${encodeURIComponent(communityId)}/messages`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  })
  const data = await parseResponse<{ item: CommunityMessage }>(response)
  return data.item
}

export async function deleteCommunityMessage(communityId: string, messageId: string): Promise<void> {
  const response = await fetch(
    `/api/admin/communities/${encodeURIComponent(communityId)}/messages/${encodeURIComponent(messageId)}`,
    {
      method: 'DELETE',
      credentials: 'same-origin',
    },
  )
  await parseResponse<{ deleted: boolean }>(response)
}
