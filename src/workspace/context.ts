import {
  createContext,
  useContext,
  type Dispatch,
  type SetStateAction,
} from 'react'
import type { AdminUser } from '../lib/auth'
import type {
  AdminCommunity,
  CommunityMember,
  PlatformMember,
  PlatformMemberStatus,
} from '../lib/communities-client'
import type { AdminEvent } from '../lib/events-client'
import type { MediaKind } from '../lib/media-library-client'
import type { AdminSuggestion } from '../lib/suggestions-client'
import type { UploadTask } from '../lib/upload-queue'
import type { Breakfast, R2StorageStatus, WorkspaceData } from './model'
export type WorkspaceContextValue = {
  data: WorkspaceData
  setData: Dispatch<SetStateAction<WorkspaceData>>
  user: AdminUser
  preview: boolean
  breakfasts: Breakfast[]
  catalogueLoading: boolean
  catalogueError: string
  r2Status: R2StorageStatus | null
  reloadCatalogue: () => void
  upsertCatalogueItem: (item: Breakfast) => void
  removeCatalogueItem: (id: string) => void
  adminCommunities: AdminCommunity[]
  adminMemberships: CommunityMember[]
  platformMembers: PlatformMember[]
  communitiesLoading: boolean
  communitiesError: string
  reloadCommunities: () => void
  upsertAdminCommunity: (item: AdminCommunity) => void
  removeAdminCommunity: (id: string) => void
  upsertAdminMembership: (item: CommunityMember) => void
  setPlatformMemberStatusLocal: (userId: string, status: PlatformMemberStatus) => void
  adminEvents: AdminEvent[]
  eventsLoading: boolean
  eventsError: string
  reloadEvents: () => void
  upsertAdminEvent: (item: AdminEvent) => void
  removeAdminEvent: (id: string) => void
  adminSuggestions: AdminSuggestion[]
  suggestionsLoading: boolean
  suggestionsError: string
  reloadSuggestions: () => void
  upsertAdminSuggestion: (item: AdminSuggestion) => void
  removeAdminSuggestion: (id: string) => void
  uploadTasks: UploadTask[]
  libraryRevision: number
  enqueueMediaUploads: (files: File[], kind?: MediaKind, folderId?: string | null) => Promise<UploadTask[]>
  cancelMediaUpload: (localId: string) => void
  dismissMediaUpload: (localId: string) => void
  clearFinishedUploads: () => void
  toast: (message: string) => void
  log: (action: string, subject: string) => void
  storageError: boolean
}
export const WorkspaceContext = createContext<WorkspaceContextValue | null>(
  null,
)
export function useWorkspace() {
  const value = useContext(WorkspaceContext)
  if (!value) throw new Error('Workspace context missing')
  return value
}
