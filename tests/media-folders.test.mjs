import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildFolderBreadcrumbs,
  buildFolderPathLabel,
  countDirectFolderContents,
  filterMediaBrowserView,
  flattenFolderTreeOptions,
  isFolderOrDescendant,
} from '../src/lib/media-folders.ts'
import {
  createMediaFolder,
  deleteMediaFolder,
  fetchMediaCatalogue,
  moveMediaItems,
  renameMediaFolder,
  reserveMediaJob,
} from '../src/lib/media-library-client.ts'

const sampleFolders = [
  { id: 'f1', name: 'Cultes', parentId: null },
  { id: 'f2', name: 'Noël 2026', parentId: 'f1' },
  { id: 'f3', name: 'Affiches', parentId: 'f2' },
  { id: 'f4', name: 'Musique', parentId: null },
]

const sampleItems = [
  { key: 'root.jpg', name: 'couverture.jpg', url: '/u/1', kind: 'image', mime: 'image/jpeg', size: 1200, folderId: null },
  { key: 'vid.mp4', name: 'Prédication Noël.mp4', url: '/u/2', kind: 'video', mime: 'video/mp4', size: 9000, folderId: 'f2' },
  { key: 'poster.png', name: 'Affiche Spéciale.png', url: '/u/3', kind: 'image', mime: 'image/png', size: 2200, folderId: 'f3' },
]

test('folder breadcrumbs, paths, counts and cycle guards handle nested trees safely', () => {
  assert.deepEqual(buildFolderBreadcrumbs(sampleFolders, null), [])
  assert.deepEqual(
    buildFolderBreadcrumbs(sampleFolders, 'f3').map((f) => f.id),
    ['f1', 'f2', 'f3'],
  )
  assert.equal(buildFolderPathLabel(sampleFolders, null), 'Racine')
  assert.equal(buildFolderPathLabel(sampleFolders, 'f3'), 'Cultes › Noël 2026 › Affiches')

  assert.equal(isFolderOrDescendant(sampleFolders, 'f1', 'f1'), true)
  assert.equal(isFolderOrDescendant(sampleFolders, 'f3', 'f1'), true)
  assert.equal(isFolderOrDescendant(sampleFolders, 'f4', 'f1'), false)
  assert.equal(isFolderOrDescendant(sampleFolders, null, 'f1'), false)

  const moveOptions = flattenFolderTreeOptions(sampleFolders, 'f2')
  assert.deepEqual(
    moveOptions.map((opt) => opt.id),
    [null, 'f1', 'f4'],
  )

  assert.deepEqual(countDirectFolderContents(sampleFolders, sampleItems, 'f2'), {
    subfolderCount: 1,
    itemCount: 1,
  })
})

test('filterMediaBrowserView scopes to active folder when idle and searches globally across folders when typing', () => {
  const rootView = filterMediaBrowserView(sampleItems, sampleFolders, {
    currentFolderId: null,
    activeKind: '',
    searchQuery: '',
  })
  assert.equal(rootView.isSearching, false)
  assert.deepEqual(rootView.visibleFolders.map((f) => f.name), ['Cultes', 'Musique'])
  assert.deepEqual(rootView.visibleItems.map((i) => i.key), ['root.jpg'])

  const globalSearch = filterMediaBrowserView(sampleItems, sampleFolders, {
    currentFolderId: null,
    activeKind: '',
    searchQuery: 'noel',
  })
  assert.equal(globalSearch.isSearching, true)
  assert.deepEqual(globalSearch.visibleFolders.map((f) => f.id), ['f3', 'f2'])
  assert.deepEqual(globalSearch.visibleItems.map((i) => i.key), ['vid.mp4', 'poster.png'])
})

test('media folder client dispatches CRUD, move and folder-aware job reservation requests', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options = {}) => {
    const parsedBody = typeof options.body === 'string' ? JSON.parse(options.body) : null
    calls.push({ url, method: options.method ?? 'GET', body: parsedBody })

    if (url.startsWith('/api/admin/media/folders/f2') && options.method === 'PATCH') {
      return Response.json({ folder: { id: 'f2', name: 'Nouveau Nom', parentId: null } })
    }
    if (url.startsWith('/api/admin/media/folders/f2') && options.method === 'DELETE') {
      return Response.json({ deletedId: 'f2', movedToParentId: 'f1' })
    }
    if (url === '/api/admin/media/folders' && options.method === 'POST') {
      return Response.json({ folder: { id: 'f9', name: 'Archives', parentId: 'f1' } }, { status: 201 })
    }
    if (url === '/api/admin/media/move') {
      return Response.json({ movedCount: 2, folderId: 'f9' })
    }
    if (url === '/api/admin/media/jobs') {
      return Response.json({
        job: {
          id: 'job-1',
          kind: 'video',
          filename: 'culte.mp4',
          status: 'queued',
          stageLabel: 'Envoi',
          progress: 0,
          durationSeconds: 0,
          originalBytes: 1000,
          compressedBytes: 0,
          createdAt: '2026-12-08',
          updatedAt: '2026-12-08',
        },
      })
    }
    return Response.json({ items: sampleItems, folders: sampleFolders })
  })

  const catalogue = await fetchMediaCatalogue(new AbortController().signal)
  assert.equal(catalogue.folders.length, 4)
  assert.equal(catalogue.items.length, 3)

  const created = await createMediaFolder({ name: 'Archives', parentId: 'f1' })
  assert.equal(created.id, 'f9')
  const renamed = await renameMediaFolder('f2', { name: 'Nouveau Nom', parentId: null })
  assert.equal(renamed.name, 'Nouveau Nom')
  const moved = await moveMediaItems(['root.jpg', 'vid.mp4'], 'f9')
  assert.equal(moved.movedCount, 2)
  const deleted = await deleteMediaFolder('f2')
  assert.equal(deleted.movedToParentId, 'f1')
  const job = await reserveMediaJob({ filename: 'culte.mp4', kind: 'video', originalBytes: 1000, folderId: 'f9' })
  assert.equal(job.id, 'job-1')
  assert.deepEqual(calls.at(-1)?.body, { filename: 'culte.mp4', kind: 'video', originalBytes: 1000, folderId: 'f9' })
})
