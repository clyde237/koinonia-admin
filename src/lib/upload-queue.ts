import type { CompressionSummary } from './breakfasts-client.ts'
import type { LibraryMedia, MediaJobRecord, MediaJobStatus, MediaKind } from './media-library-client.ts'

export const MAX_CONCURRENT_MEDIA_UPLOADS = 2

export type UploadTaskPhase =
  | 'queued'
  | 'uploading_network'
  | 'processing_server'
  | 'completed'
  | 'failed'
  | 'cancelled'

export type UploadTask = {
  localId: string
  fileName: string
  fileSize: number
  kind: MediaKind
  phase: UploadTaskPhase
  networkProgress: number
  serverProgress: number
  totalProgress: number
  stageLabel: string
  jobId?: string
  serverStatus?: MediaJobStatus
  item?: LibraryMedia
  folderId?: string | null
  compression?: CompressionSummary
  error?: string
}

/**
 * Computes a monotonic 0–100% progress value combining network upload and server processing stages.
 */
export function computeOverallUploadProgress(task: Pick<UploadTask, 'kind' | 'phase' | 'networkProgress' | 'serverProgress'>): number {
  if (task.phase === 'completed') return 100
  if (task.phase === 'queued') return 0
  if (task.phase === 'uploading_network') {
    const share = task.kind === 'video' ? 0.4 : 0.85
    return Math.min(Math.round(share * 100), Math.max(1, Math.round(task.networkProgress * share)))
  }
  if (task.phase === 'processing_server') {
    if (task.kind === 'video') {
      return Math.max(40, Math.min(99, 40 + Math.round(task.serverProgress * 0.6)))
    }
    return 92
  }
  return Math.max(0, Math.min(99, task.networkProgress))
}

export function isUploadTaskActive(task: Pick<UploadTask, 'phase'>): boolean {
  return task.phase === 'queued' || task.phase === 'uploading_network' || task.phase === 'processing_server'
}

export function applyServerJobToTask(task: UploadTask, job: MediaJobRecord): UploadTask {
  if (job.status === 'completed') {
    return {
      ...task,
      phase: 'completed',
      networkProgress: 100,
      serverProgress: 100,
      totalProgress: 100,
      stageLabel: job.stageLabel || 'Prêt dans la médiathèque',
      jobId: job.id,
      serverStatus: job.status,
      item: job.item,
      compression: job.compression,
      error: undefined,
    }
  }
  if (job.status === 'failed') {
    return {
      ...task,
      phase: 'failed',
      stageLabel: job.stageLabel || 'Échec du traitement',
      jobId: job.id,
      serverStatus: job.status,
      error: job.errorMessage || 'Le traitement de ce fichier a échoué.',
    }
  }
  const updated: UploadTask = {
    ...task,
    phase: 'processing_server',
    networkProgress: 100,
    serverProgress: job.progress,
    totalProgress: 0,
    stageLabel: job.stageLabel || 'Traitement serveur en cours…',
    jobId: job.id,
    serverStatus: job.status,
  }
  updated.totalProgress = computeOverallUploadProgress(updated)
  return updated
}
