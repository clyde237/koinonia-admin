import { useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Film,
  Image as ImageIcon,
  LoaderCircle,
  Music,
  UploadCloud,
  X,
  AlertCircle,
} from 'lucide-react'
import { formatFileSize } from '../lib/breakfasts-client'
import type { MediaKind } from '../lib/media-library-client'
import { isUploadTaskActive, type UploadTask } from '../lib/upload-queue'
import { useWorkspace } from './context'

const icons: Record<MediaKind, typeof Film> = {
  video: Film,
  image: ImageIcon,
  pdf: FileText,
  audio: Music,
}

const VIDEO_STAGES = [
  { key: 'upload', label: 'Envoi' },
  { key: 'compress', label: 'Compression' },
  { key: 'derive', label: 'Audio & miniature' },
  { key: 'save', label: 'Mise en ligne' },
] as const

function videoStageState(task: UploadTask, stepIndex: number): 'done' | 'active' | 'pending' | 'error' {
  if (task.phase === 'completed') return 'done'
  if (task.phase === 'failed' || task.phase === 'cancelled') return stepIndex === 0 ? 'error' : 'pending'
  let activeIndex = 0
  if (task.phase === 'uploading_network' || task.phase === 'queued') {
    activeIndex = 0
  } else if (task.phase === 'processing_server') {
    if (task.serverStatus === 'extracting_audio' || task.serverStatus === 'extracting_thumbnail') activeIndex = 2
    else if (task.serverStatus === 'uploading') activeIndex = 3
    else activeIndex = 1
  }
  if (stepIndex < activeIndex) return 'done'
  if (stepIndex === activeIndex) return 'active'
  return 'pending'
}

export function MediaUploadProgressList({
  tasks,
  onCancel,
  onDismiss,
  onUseTask,
  selectedJobId,
  compact = false,
}: {
  tasks: UploadTask[]
  onCancel: (localId: string) => void
  onDismiss: (localId: string) => void
  onUseTask?: (task: UploadTask) => void
  selectedJobId?: string
  compact?: boolean
}) {
  if (!tasks.length) return null

  return (
    <ul className={`ws-upload-list ${compact ? 'compact' : ''}`} aria-live="polite">
      {tasks.map((task) => {
        const Icon = icons[task.kind]
        const active = isUploadTaskActive(task)
        const isVideo = task.kind === 'video'
        const isSelected = Boolean(selectedJobId && task.jobId === selectedJobId)
        return (
          <li key={task.localId} className={`ws-upload-item ${task.phase}`}>
            <div className="ws-upload-item-head">
              <span className="ws-upload-item-icon">
                {task.phase === 'completed' ? (
                  <CheckCircle2 size={17} />
                ) : task.phase === 'failed' || task.phase === 'cancelled' ? (
                  <AlertCircle size={17} />
                ) : active ? (
                  <LoaderCircle size={17} className="spinner" />
                ) : (
                  <Icon size={17} />
                )}
              </span>
              <div className="ws-upload-item-meta">
                <strong>{task.fileName}</strong>
                <small>
                  {formatFileSize(task.fileSize)} · {task.stageLabel}
                  {task.phase === 'uploading_network' ? ` (${task.networkProgress}%)` : ''}
                </small>
              </div>
              <div className="ws-upload-item-actions">
                <span className="ws-upload-pct">{task.totalProgress}%</span>
                {onUseTask && task.kind === 'video' && task.jobId && task.phase !== 'failed' && task.phase !== 'cancelled' && (
                  <button
                    type="button"
                    className={`ws-button ${isSelected ? 'primary' : 'secondary'} ws-upload-use`}
                    onClick={() => onUseTask(task)}
                  >
                    {isSelected ? 'Sélectionnée' : 'Utiliser'}
                  </button>
                )}
                {active && task.phase !== 'processing_server' ? (
                  <button
                    type="button"
                    className="ws-icon"
                    aria-label={`Annuler ${task.fileName}`}
                    onClick={() => onCancel(task.localId)}
                  >
                    <X size={15} />
                  </button>
                ) : !active ? (
                  <button
                    type="button"
                    className="ws-icon"
                    aria-label={`Fermer ${task.fileName}`}
                    onClick={() => onDismiss(task.localId)}
                  >
                    <X size={15} />
                  </button>
                ) : null}
              </div>
            </div>

            <div
              className="ws-progress-track"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={task.totalProgress}
              aria-label={`Progression de ${task.fileName}`}
            >
              <div
                className={`ws-progress-fill ${task.phase}`}
                style={{ width: `${task.totalProgress}%` }}
              />
            </div>

            {isVideo && !compact && (
              <div className="ws-upload-stages">
                {VIDEO_STAGES.map((stage, index) => {
                  const state = videoStageState(task, index)
                  return (
                    <span key={stage.key} className={`ws-upload-stage ${state}`}>
                      {index + 1}. {stage.label}
                    </span>
                  )
                })}
              </div>
            )}

            {task.error && (
              <p className="ws-upload-error" role="alert">
                {task.error}
              </p>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function FloatingUploadDock() {
  const { uploadTasks, cancelMediaUpload, dismissMediaUpload, clearFinishedUploads } = useWorkspace()
  const [collapsed, setCollapsed] = useState(false)

  if (!uploadTasks.length) return null

  const activeCount = uploadTasks.filter(isUploadTaskActive).length
  const finishedCount = uploadTasks.length - activeCount

  return (
    <aside className="ws-upload-dock" aria-label="Transferts en arrière-plan">
      <div className="ws-upload-dock-head">
        <button
          type="button"
          className="ws-upload-dock-toggle"
          onClick={() => setCollapsed((v) => !v)}
        >
          <UploadCloud size={17} />
          <span>
            {activeCount > 0
              ? `${activeCount} import${activeCount > 1 ? 's' : ''} en cours…`
              : `${uploadTasks.length} import${uploadTasks.length > 1 ? 's' : ''} terminé${uploadTasks.length > 1 ? 's' : ''}`}
          </span>
          {collapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        {!collapsed && finishedCount > 0 && (
          <button
            type="button"
            className="ws-button ghost ws-upload-clear"
            onClick={clearFinishedUploads}
          >
            Effacer terminés
          </button>
        )}
      </div>
      {!collapsed && (
        <div className="ws-upload-dock-body">
          <MediaUploadProgressList
            tasks={uploadTasks}
            onCancel={cancelMediaUpload}
            onDismiss={dismissMediaUpload}
            compact
          />
        </div>
      )}
    </aside>
  )
}
