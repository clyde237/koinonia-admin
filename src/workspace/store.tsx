import { WorkspaceContext } from './context'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { AdminUser } from '../lib/auth'
import {
  fetchAdminBreakfasts,
  fetchR2StorageStats,
} from '../lib/breakfasts-client'
import {
  fetchAdminCommunities,
  fetchAdminMemberships,
  fetchPlatformMembers,
  type AdminCommunity,
  type CommunityMember,
  type PlatformMember,
  type PlatformMemberStatus,
} from '../lib/communities-client'
import { fetchAdminEvents, type AdminEvent } from '../lib/events-client'
import { fetchAdminSuggestions, type AdminSuggestion } from '../lib/suggestions-client'
import { useMediaUploadQueue } from '../lib/use-media-upload-queue'
import { emptyData, exampleData } from './data'

const previewSuggestions: AdminSuggestion[] = [
  {
    id: 'sug-preview-1',
    referenceCode: 'SUG-BETA01',
    target: 'app',
    kind: 'bug',
    description: 'Sur Android, le chargement du Breakfast met parfois 2 secondes avant d’afficher le lecteur vidéo.',
    proposedSolution: 'Afficher une animation ou précharger la miniature en priorité.',
    hasImage: false,
    status: 'pending',
    createdAt: new Date(Date.now() - 3600_000).toISOString(),
  },
  {
    id: 'sug-preview-2',
    referenceCode: 'SUG-BETA02',
    target: 'admin',
    kind: 'improvement',
    description: 'Ajouter une heure par défaut à 06h00 lors de la programmation d’un Breakfast.',
    proposedSolution: '',
    hasImage: false,
    status: 'done',
    createdAt: new Date(Date.now() - 86_400_000).toISOString(),
    resolvedAt: new Date(Date.now() - 7_200_000).toISOString(),
    resolvedBy: 'preview',
  },
]
import { compareBreakfastRecency, parseWorkspace, scheduledTimestampMs, type Breakfast, type R2StorageStatus } from './model'

// Plafond inférieur au max 32 bits de setTimeout (~24,8 jours) pour supporter les programmations sur 1 mois+.
const MAX_SCHEDULE_TIMER_MS = 6 * 60 * 60 * 1000

export function WorkspaceProvider({
  children,
  user,
  preview,
}: {
  children: ReactNode
  user: AdminUser
  preview: boolean
}) {
  const key = `koinonia-workspace-v1-${preview ? 'preview' : user.id}`
  const [data, setData] = useState(() => {
    try {
      return parseWorkspace(
        localStorage.getItem(key),
        preview ? exampleData : emptyData,
      )
    } catch {
      return structuredClone(preview ? exampleData : emptyData)
    }
  })
  const [storageError, setStorageError] = useState(false)
  const canBreakfast = user.permissions.includes('breakfasts:write')
  const [catalogue, setCatalogue] = useState<Breakfast[]>([])
  const [catalogueLoading, setCatalogueLoading] = useState(!preview && canBreakfast)
  const [catalogueError, setCatalogueError] = useState('')
  const [r2Status, setR2Status] = useState<R2StorageStatus | null>(null)
  const [revision, setRevision] = useState(0)
  const [adminCommunities, setAdminCommunities] = useState<AdminCommunity[]>([])
  const [adminMemberships, setAdminMemberships] = useState<CommunityMember[]>([])
  const [platformMembers, setPlatformMembers] = useState<PlatformMember[]>([])
  const [communitiesLoading, setCommunitiesLoading] = useState(!preview)
  const [communitiesError, setCommunitiesError] = useState('')
  const [communityRevision, setCommunityRevision] = useState(0)
  const [adminEvents, setAdminEvents] = useState<AdminEvent[]>([])
  const [eventsLoading, setEventsLoading] = useState(!preview)
  const [eventsError, setEventsError] = useState('')
  const [eventRevision, setEventRevision] = useState(0)
  const [adminSuggestions, setAdminSuggestions] = useState<AdminSuggestion[]>(() =>
    preview ? previewSuggestions : [],
  )
  const [suggestionsLoading, setSuggestionsLoading] = useState(
    !preview && user.permissions.includes('admins:manage'),
  )
  const [suggestionsError, setSuggestionsError] = useState('')
  const [suggestionRevision, setSuggestionRevision] = useState(0)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    // Synchronise le retour d’erreur avec le stockage externe au composant.
    try {
      localStorage.setItem(key, JSON.stringify(data))
      // oxlint-disable-next-line react/set-state-in-effect
      setStorageError(false)
    } catch {
      // oxlint-disable-next-line react/set-state-in-effect
      setStorageError(true)
    }
  }, [data, key])

  useEffect(() => {
    if (preview || !canBreakfast) return
    const controller = new AbortController()
    // oxlint-disable-next-line react/set-state-in-effect
    setCatalogueLoading(true)
    setCatalogueError('')

    void fetchAdminBreakfasts(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setCatalogue(items)
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setCatalogueError(error.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setCatalogueLoading(false)
      })
    void fetchR2StorageStats(controller.signal).then((status) => {
      if (!controller.signal.aborted) setR2Status(status)
    }).catch(() => { /* Les statistiques ne bloquent pas le catalogue. */ })
    return () => controller.abort()
  }, [preview, revision, canBreakfast])

  useEffect(() => {
    if (preview) return
    const canCommunity = user.permissions.includes('communities:write') || user.permissions.includes('communities:manage')
    const canMembers = user.permissions.includes('members:manage')
    if (!canCommunity && !canMembers) return

    const controller = new AbortController()
    // oxlint-disable-next-line react/set-state-in-effect
    setCommunitiesLoading(true)
    setCommunitiesError('')

    void Promise.all([
      canCommunity ? fetchAdminCommunities(controller.signal) : Promise.resolve([]),
      canCommunity ? fetchAdminMemberships(undefined, controller.signal) : Promise.resolve([]),
      canMembers ? fetchPlatformMembers(controller.signal) : Promise.resolve([]),
    ])
      .then(([comms, ships, members]) => {
        if (controller.signal.aborted) return
        if (canCommunity) {
          setAdminCommunities(comms)
          setAdminMemberships(ships)
        }
        if (canMembers) setPlatformMembers(members)
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setCommunitiesError(error.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setCommunitiesLoading(false)
      })

    return () => controller.abort()
  }, [preview, communityRevision, user.permissions])

  useEffect(() => {
    if (preview || !user.permissions.includes('events:write')) return
    const controller = new AbortController()
    // oxlint-disable-next-line react/set-state-in-effect
    setEventsLoading(true)
    setEventsError('')

    void fetchAdminEvents(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setAdminEvents(items)
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setEventsError(error.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setEventsLoading(false)
      })

    return () => controller.abort()
  }, [preview, eventRevision, user.permissions])

  useEffect(() => {
    if (preview || !user.permissions.includes('admins:manage')) return
    const controller = new AbortController()
    // oxlint-disable-next-line react/set-state-in-effect
    setSuggestionsLoading(true)
    setSuggestionsError('')

    void fetchAdminSuggestions(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setAdminSuggestions(items)
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setSuggestionsError(error.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setSuggestionsLoading(false)
      })

    return () => controller.abort()
  }, [preview, suggestionRevision, user.permissions])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 5500)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (preview) return
    const nextDueMs = catalogue
      .filter((item) => item.status === 'Programmé')
      .map((item) => scheduledTimestampMs(item.date, item.time))
      .filter((ms): ms is number => ms !== undefined)
      .sort((a, b) => a - b)[0]
    if (nextDueMs === undefined) return

    const delay = Math.min(Math.max(nextDueMs - Date.now() + 1500, 1500), MAX_SCHEDULE_TIMER_MS)
    const timer = setTimeout(() => setRevision((v) => v + 1), delay)
    const onVisible = () => {
      if (document.visibilityState === 'visible' && nextDueMs <= Date.now()) {
        setRevision((v) => v + 1)
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [catalogue, preview])

  const log = (action: string, subject: string) =>
    setData((d) => ({
      ...d,
      logs: [
        {
          id: crypto.randomUUID(),
          action,
          subject,
          date: new Date().toISOString(),
        },
        ...d.logs,
      ].slice(0, 100),
    }))

  const upsertCatalogueItem = (item: Breakfast) => {
    setCatalogue((prev) => [item, ...prev.filter((b) => b.id !== item.id)])
    setRevision((v) => v + 1)
  }

  const removeCatalogueItem = (id: string) => {
    setCatalogue((prev) => prev.filter((b) => b.id !== id))
    setRevision((v) => v + 1)
  }

  const upsertAdminCommunity = (item: AdminCommunity) => {
    setAdminCommunities((prev) => [item, ...prev.filter((c) => c.id !== item.id)])
    setCommunityRevision((v) => v + 1)
  }

  const removeAdminCommunity = (id: string) => {
    setAdminCommunities((prev) => prev.filter((c) => c.id !== id))
    setAdminMemberships((prev) => prev.filter((m) => m.communityId !== id))
    setCommunityRevision((v) => v + 1)
  }

  const upsertAdminMembership = (item: CommunityMember) => {
    setAdminMemberships((prev) => [
      item,
      ...prev.filter((m) => !(m.communityId === item.communityId && m.userId === item.userId)),
    ])
    setCommunityRevision((v) => v + 1)
  }

  const setPlatformMemberStatusLocal = (userId: string, status: PlatformMemberStatus) => {
    setPlatformMembers((prev) => prev.map((m) => (m.userId === userId ? { ...m, status } : m)))
    setAdminMemberships((prev) => prev.map((m) => (m.userId === userId ? { ...m, platformStatus: status } : m)))
  }

  const upsertAdminEvent = (item: AdminEvent) => {
    setAdminEvents((prev) => [
      item,
      ...prev
        .filter((e) => e.id !== item.id)
        .map((e) => (item.featured && e.featured ? { ...e, featured: false } : e)),
    ])
    setEventRevision((v) => v + 1)
  }

  const removeAdminEvent = (id: string) => {
    setAdminEvents((prev) => prev.filter((e) => e.id !== id))
    setEventRevision((v) => v + 1)
  }

  const upsertAdminSuggestion = useCallback((item: AdminSuggestion) => {
    setAdminSuggestions((prev) => [item, ...prev.filter((s) => s.id !== item.id)])
  }, [])

  const removeAdminSuggestion = useCallback((id: string) => {
    setAdminSuggestions((prev) => prev.filter((s) => s.id !== id))
  }, [])

  const notifyQueue = useCallback((message: string) => {
    setNotice(message)
  }, [])

  const refreshMediaConsumers = useCallback(() => {
    setRevision((v) => v + 1)
  }, [])

  const {
    uploadTasks,
    libraryRevision,
    enqueueMediaUploads,
    cancelMediaUpload,
    dismissMediaUpload,
    clearFinishedUploads,
  } = useMediaUploadQueue({
    preview,
    notify: notifyQueue,
    onMediaReady: refreshMediaConsumers,
  })

  const combinedBreakfasts = [
    ...(preview
      ? data.breakfasts
      : [
          ...catalogue,
          ...data.breakfasts.filter((local) => !catalogue.some((remote) => remote.id === local.id)),
        ]),
  ].sort(compareBreakfastRecency)

  return (
    <WorkspaceContext.Provider
      value={{
        data,
        setData,
        user,
        preview,
        breakfasts: combinedBreakfasts,
        catalogueLoading,
        catalogueError,
        r2Status,
        reloadCatalogue: () => setRevision((v) => v + 1),
        upsertCatalogueItem,
        removeCatalogueItem,
        adminCommunities,
        adminMemberships,
        platformMembers,
        communitiesLoading,
        communitiesError,
        reloadCommunities: () => setCommunityRevision((v) => v + 1),
        upsertAdminCommunity,
        removeAdminCommunity,
        upsertAdminMembership,
        setPlatformMemberStatusLocal,
        adminEvents,
        eventsLoading,
        eventsError,
        reloadEvents: () => setEventRevision((v) => v + 1),
        upsertAdminEvent,
        removeAdminEvent,
        adminSuggestions,
        suggestionsLoading,
        suggestionsError,
        reloadSuggestions: () => setSuggestionRevision((v) => v + 1),
        upsertAdminSuggestion,
        removeAdminSuggestion,
        uploadTasks,
        libraryRevision,
        enqueueMediaUploads,
        cancelMediaUpload,
        dismissMediaUpload,
        clearFinishedUploads,
        toast: (message) => {
          if (data.settings.notifications) setNotice(message)
        },
        log,
        storageError,
      }}
    >
      {children}
      {notice && (
        <div className="ws-toast" role="status">
          <span className="status-dot" />
          {notice}
          <button
            onClick={() => setNotice('')}
            aria-label="Fermer la confirmation"
          >
            ×
          </button>
        </div>
      )}
    </WorkspaceContext.Provider>
  )
}
