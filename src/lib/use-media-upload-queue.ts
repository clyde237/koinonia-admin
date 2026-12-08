import { useCallback, useEffect, useRef, useState } from 'react'
import { formatFileSize } from './breakfasts-client'
import {
  fetchMediaJob,
  importLibraryMediaWithProgress,
  inferMediaKind,
  markMediaJobFailed,
  reserveMediaJob,
  type MediaKind,
} from './media-library-client'
import {
  MAX_CONCURRENT_MEDIA_UPLOADS,
  applyServerJobToTask,
  computeOverallUploadProgress,
  type UploadTask,
} from './upload-queue'

export function useMediaUploadQueue({
  preview,
  notify,
  onMediaReady,
}: {
  preview: boolean
  notify: (message: string) => void
  onMediaReady: () => void
}) {
  const [uploadTasks, setUploadTasks] = useState<UploadTask[]>([])
  const [libraryRevision, setLibraryRevision] = useState(0)
  const filesRef = useRef(new Map<string, File>())
  const controllersRef = useRef(new Map<string, AbortController>())
  const runningRef = useRef(new Set<string>())
  const tasksRef = useRef<UploadTask[]>([])
  useEffect(() => {
    tasksRef.current = uploadTasks
  }, [uploadTasks])

  const handleCompleted = useCallback((fileName: string, size?: number) => {
    setLibraryRevision((v) => v + 1)
    onMediaReady()
    notify(
      size && size > 0
        ? `« ${fileName} » prêt (${formatFileSize(size)}).`
        : `« ${fileName} » ajouté à la médiathèque.`,
    )
  }, [notify, onMediaReady])

  const startTask = useCallback((task: UploadTask) => {
    const file = filesRef.current.get(task.localId)
    if (!file) return
    runningRef.current.add(task.localId)
    const controller = new AbortController()
    controllersRef.current.set(task.localId, controller)

    setUploadTasks((prev) =>
      prev.map((item) => {
        if (item.localId !== task.localId) return item
        const next: UploadTask = {
          ...item,
          phase: 'uploading_network',
          stageLabel: 'Envoi vers le serveur…',
          networkProgress: 1,
          totalProgress: 1,
        }
        next.totalProgress = computeOverallUploadProgress(next)
        return next
      }),
    )

    void importLibraryMediaWithProgress(file, {
      kind: task.kind,
      jobId: task.jobId,
      folderId: task.folderId,
      signal: controller.signal,
      onProgress: (percent) => {
        setUploadTasks((prev) =>
          prev.map((item) => {
            if (item.localId !== task.localId || item.phase !== 'uploading_network') return item
            const next: UploadTask = {
              ...item,
              networkProgress: percent,
              stageLabel: percent >= 100 ? 'Envoi terminé, préparation…' : 'Envoi vers le serveur…',
            }
            next.totalProgress = computeOverallUploadProgress(next)
            return next
          }),
        )
      },
    })
      .then(({ job }) => {
        filesRef.current.delete(task.localId)
        setUploadTasks((prev) =>
          prev.map((item) => (item.localId === task.localId ? applyServerJobToTask(item, job) : item)),
        )
        if (job.status === 'completed') {
          handleCompleted(task.fileName, job.item?.size ?? job.compressedBytes)
        }
      })
      .catch((error: unknown) => {
        filesRef.current.delete(task.localId)
        const aborted = error instanceof DOMException && error.name === 'AbortError'
        const message = aborted
          ? 'Envoi annulé.'
          : error instanceof Error && error.message
            ? error.message
            : 'Import impossible.'
        if (task.jobId) {
          void markMediaJobFailed(task.jobId, message)
        }
        setUploadTasks((prev) =>
          prev.map((item) =>
            item.localId === task.localId
              ? {
                  ...item,
                  phase: aborted ? 'cancelled' : 'failed',
                  stageLabel: aborted ? 'Import annulé' : 'Échec de l’import',
                  error: aborted ? undefined : message,
                }
              : item,
          ),
        )
      })
      .finally(() => {
        runningRef.current.delete(task.localId)
        controllersRef.current.delete(task.localId)
      })
  }, [handleCompleted])

  useEffect(() => {
    const slots = MAX_CONCURRENT_MEDIA_UPLOADS - runningRef.current.size
    if (slots <= 0) return
    const queued = uploadTasks.filter((t) => t.phase === 'queued' && !runningRef.current.has(t.localId))
    if (!queued.length) return
    for (const next of queued.slice(0, slots)) {
      startTask(next)
    }
  }, [uploadTasks, startTask])

  const hasProcessing = uploadTasks.some((t) => t.phase === 'processing_server' && t.jobId)

  useEffect(() => {
    if (!hasProcessing) return

    let active = true
    const poll = async () => {
      const current = tasksRef.current.filter((t) => t.phase === 'processing_server' && t.jobId)
      if (!current.length) return
      const results = await Promise.all(
        current.map(async (task) => {
          try {
            const job = await fetchMediaJob(task.jobId!)
            return { localId: task.localId, job }
          } catch {
            return null
          }
        }),
      )
      if (!active) return
      const valid = results.filter((r): r is { localId: string; job: Awaited<ReturnType<typeof fetchMediaJob>> } => Boolean(r))
      if (!valid.length) return

      const byLocal = new Map(valid.map((entry) => [entry.localId, entry.job]))
      const completedNames: Array<{ name: string; size?: number }> = []

      setUploadTasks((prev) =>
        prev.map((item) => {
          const job = byLocal.get(item.localId)
          if (!job) return item
          const next = applyServerJobToTask(item, job)
          if (item.phase !== 'completed' && next.phase === 'completed') {
            completedNames.push({ name: item.fileName, size: job.item?.size ?? job.compressedBytes })
          }
          return next
        }),
      )
      for (const done of completedNames) {
        handleCompleted(done.name, done.size)
      }
    }

    const timer = setInterval(() => {
      void poll()
    }, 2000)

    return () => {
      active = false
      clearInterval(timer)
    }
  }, [hasProcessing, handleCompleted])

  useEffect(() => {
    const hasNetworkUpload = uploadTasks.some(
      (t) => t.phase === 'queued' || t.phase === 'uploading_network',
    )
    if (!hasNetworkUpload) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [uploadTasks])

  const enqueueMediaUploads = useCallback(async (
    files: File[],
    forcedKind?: MediaKind,
    folderId?: string | null,
  ): Promise<UploadTask[]> => {
    if (preview || !files.length) return []
    const created: UploadTask[] = []

    for (const file of files) {
      const kind = forcedKind ?? inferMediaKind(file.name)
      const localId = crypto.randomUUID()
      try {
        const job = await reserveMediaJob({
          filename: file.name,
          kind,
          originalBytes: file.size,
          folderId: folderId ?? null,
        })
        const task: UploadTask = {
          localId,
          fileName: file.name,
          fileSize: file.size,
          kind,
          phase: 'queued',
          networkProgress: 0,
          serverProgress: 0,
          totalProgress: 0,
          stageLabel: 'En file d’attente…',
          jobId: job.id,
          serverStatus: job.status,
          folderId: folderId ?? null,
        }
        filesRef.current.set(localId, file)
        created.push(task)
      } catch (err) {
        created.push({
          localId,
          fileName: file.name,
          fileSize: file.size,
          kind,
          phase: 'failed',
          networkProgress: 0,
          serverProgress: 0,
          totalProgress: 0,
          stageLabel: 'Impossible de démarrer l’import',
          error: err instanceof Error ? err.message : 'Erreur lors de la préparation de l’envoi.',
        })
      }
    }

    setUploadTasks((prev) => [...created, ...prev])
    return created
  }, [preview])

  const cancelMediaUpload = useCallback((localId: string) => {
    filesRef.current.delete(localId)
    const controller = controllersRef.current.get(localId)
    if (controller) {
      controller.abort()
      return
    }
    const task = tasksRef.current.find((t) => t.localId === localId)
    if (task?.jobId) {
      void markMediaJobFailed(task.jobId, 'Envoi annulé avant le transfert.')
    }
    setUploadTasks((prev) =>
      prev.map((item) =>
        item.localId === localId
          ? { ...item, phase: 'cancelled', stageLabel: 'Import annulé' }
          : item,
      ),
    )
  }, [])

  const dismissMediaUpload = useCallback((localId: string) => {
    setUploadTasks((prev) => prev.filter((item) => item.localId !== localId))
  }, [])

  const clearFinishedUploads = useCallback(() => {
    setUploadTasks((prev) =>
      prev.filter(
        (item) =>
          item.phase === 'queued' ||
          item.phase === 'uploading_network' ||
          item.phase === 'processing_server',
      ),
    )
  }, [])

  return {
    uploadTasks,
    libraryRevision,
    enqueueMediaUploads,
    cancelMediaUpload,
    dismissMediaUpload,
    clearFinishedUploads,
  }
}
