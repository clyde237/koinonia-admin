import { WorkspaceContext } from './context'
import { useEffect, useState, type ReactNode } from 'react'
import type { AdminUser } from '../lib/auth'
import {
  fetchAdminBreakfasts,
  fetchR2StorageStats,
} from '../lib/breakfasts-client'
import { emptyData, exampleData } from './data'
import { parseWorkspace, type Breakfast, type R2StorageStatus } from './model'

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
  const [catalogue, setCatalogue] = useState<Breakfast[]>([])
  const [catalogueLoading, setCatalogueLoading] = useState(!preview)
  const [catalogueError, setCatalogueError] = useState('')
  const [r2Status, setR2Status] = useState<R2StorageStatus | null>(null)
  const [revision, setRevision] = useState(0)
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
    if (preview) return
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
  }, [preview, revision])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 5500)
    return () => clearTimeout(timer)
  }, [notice])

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

  const combinedBreakfasts = preview
    ? data.breakfasts
    : [
        ...catalogue,
        ...data.breakfasts.filter((local) => !catalogue.some((remote) => remote.id === local.id)),
      ]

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
