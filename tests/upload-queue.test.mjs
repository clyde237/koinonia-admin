import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { inferMediaKind } from '../src/lib/media-library-client.ts'
import {
  MAX_CONCURRENT_MEDIA_UPLOADS,
  applyServerJobToTask,
  computeOverallUploadProgress,
  isUploadTaskActive,
} from '../src/lib/upload-queue.ts'

test('upload queue calculates monotonic progress across network upload and video server stages', () => {
  assert.equal(MAX_CONCURRENT_MEDIA_UPLOADS, 2)
  assert.equal(inferMediaKind('culte.mov'), 'video')
  assert.equal(inferMediaKind('feuille.pdf'), 'pdf')
  assert.equal(inferMediaKind('chant.mp3'), 'audio')
  assert.equal(inferMediaKind('couverture.webp'), 'image')

  const videoTask = {
    localId: 'u-1',
    fileName: 'meditation.mp4',
    fileSize: 90_000_000,
    kind: 'video',
    phase: 'uploading_network',
    networkProgress: 50,
    serverProgress: 0,
    totalProgress: 0,
    stageLabel: 'Envoi vers le serveur…',
    jobId: 'job-1',
  }

  assert.equal(computeOverallUploadProgress(videoTask), 20)
  assert.equal(isUploadTaskActive(videoTask), true)

  const compressing = applyServerJobToTask(videoTask, {
    id: 'job-1',
    kind: 'video',
    filename: 'meditation.mp4',
    status: 'compressing',
    stageLabel: 'Compression vidéo en cours…',
    progress: 35,
    durationSeconds: 0,
    originalBytes: 90_000_000,
    compressedBytes: 0,
    createdAt: '2026-12-08T10:00:00Z',
    updatedAt: '2026-12-08T10:00:02Z',
  })
  assert.equal(compressing.phase, 'processing_server')
  assert.equal(compressing.totalProgress, 61)

  const extracting = applyServerJobToTask(compressing, {
    id: 'job-1',
    kind: 'video',
    filename: 'meditation.mp4',
    status: 'extracting_audio',
    stageLabel: 'Extraction audio MP3 et miniature…',
    progress: 72,
    durationSeconds: 0,
    originalBytes: 90_000_000,
    compressedBytes: 0,
    createdAt: '2026-12-08T10:00:00Z',
    updatedAt: '2026-12-08T10:00:20Z',
  })
  assert.equal(extracting.totalProgress, 83)

  const completed = applyServerJobToTask(extracting, {
    id: 'job-1',
    kind: 'video',
    filename: 'meditation.mp4',
    status: 'completed',
    stageLabel: 'Vidéo prête dans la médiathèque',
    progress: 100,
    mediaKey: 'library/video/1/meditation.mp4',
    durationSeconds: 180,
    originalBytes: 90_000_000,
    compressedBytes: 22_000_000,
    item: {
      key: 'library/video/1/meditation.mp4',
      name: 'meditation.mp4',
      url: '/api/admin/media/file?key=...',
      kind: 'video',
      mime: 'video/mp4',
      size: 22_000_000,
    },
    createdAt: '2026-12-08T10:00:00Z',
    updatedAt: '2026-12-08T10:00:30Z',
  })
  assert.equal(completed.phase, 'completed')
  assert.equal(completed.totalProgress, 100)
  assert.equal(isUploadTaskActive(completed), false)
})

test('admin UI components hide internal vendor and infrastructure names', () => {
  const uiDirs = [
    path.join(import.meta.dirname, '../src/pages'),
    path.join(import.meta.dirname, '../src/workspace'),
  ]
  const walk = (dir) => {
    const out = []
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) out.push(...walk(full))
      else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full)
    }
    return out
  }

  const files = [
    path.join(import.meta.dirname, '../src/App.tsx'),
    ...uiDirs.flatMap(walk),
  ]

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8')
    assert.doesNotMatch(content, /Cloudflare/i, `Cloudflare mention found in ${file}`)
    assert.doesNotMatch(content, /\bNeon\b/i, `Neon mention found in ${file}`)
    assert.doesNotMatch(content, /Zernio/i, `Zernio mention found in ${file}`)
    assert.doesNotMatch(content, /\bZERNIO_API_KEY\b/, `Env var leak found in ${file}`)
  }
})
