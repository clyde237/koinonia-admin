import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  SUGGESTION_IMAGE_MAX_BYTES,
  deleteAdminSuggestion,
  fetchAdminSuggestion,
  fetchAdminSuggestions,
  submitPublicSuggestion,
  suggestionKindLabel,
  suggestionStatusLabel,
  suggestionTargetLabel,
  updateAdminSuggestionStatus,
} from '../src/lib/suggestions-client.ts'

test('suggestion labels map targets, kinds, and statuses clearly in French', () => {
  assert.equal(suggestionTargetLabel('app'), 'App mobile')
  assert.equal(suggestionTargetLabel('admin'), 'Admin')
  assert.equal(suggestionTargetLabel('other'), 'Autre')

  assert.equal(suggestionKindLabel('bug'), 'Bug / Problème')
  assert.equal(suggestionKindLabel('improvement'), 'Amélioration')

  assert.equal(suggestionStatusLabel('pending'), 'À traiter')
  assert.equal(suggestionStatusLabel('done'), 'Archivée')
})

test('submitPublicSuggestion sends JSON or multipart FormData cleanly and rejects oversized images', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, init })
    return Response.json({
      id: 'sug-1',
      referenceCode: 'SUG-123456',
      target: 'app',
      kind: 'bug',
      status: 'pending',
      hasImage: init.body instanceof FormData,
      createdAt: '2026-12-08T10:00:00.000Z',
    })
  })

  const jsonReceipt = await submitPublicSuggestion({
    target: 'admin',
    kind: 'improvement',
    description: 'Ajouter un raccourci clavier.',
    proposedSolution: 'Ctrl+S pour enregistrer.',
  })
  assert.equal(jsonReceipt.referenceCode, 'SUG-123456')
  assert.equal(calls[0].url, '/api/suggestions')
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json')

  const smallPng = new File([new Uint8Array([137, 80, 78, 71])], 'ecran.png', { type: 'image/png' })
  const mediaReceipt = await submitPublicSuggestion({
    target: 'app',
    kind: 'bug',
    description: 'Bouton inaccessible.',
    imageFile: smallPng,
  })
  assert.equal(mediaReceipt.hasImage, true)
  assert.ok(calls[1].init.body instanceof FormData)

  const oversized = { size: SUGGESTION_IMAGE_MAX_BYTES + 1, name: 'grosse.png' }
  await assert.rejects(
    submitPublicSuggestion({
      target: 'app',
      kind: 'bug',
      description: 'Image trop grande.',
      imageFile: oversized,
    }),
    /5 Mo/,
  )
})

test('admin suggestions client covers list, detail, status transition, and deletion', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body })
    if (url === '/api/admin/suggestions' && (!init.method || init.method === 'GET')) {
      return Response.json([{ id: 'sug-1', status: 'pending' }])
    }
    if (url === '/api/admin/suggestions/sug-1' && init.method === 'DELETE') {
      return Response.json({ deleted: 'sug-1' })
    }
    return Response.json({ id: 'sug-1', status: 'done' })
  })

  assert.equal((await fetchAdminSuggestions()).length, 1)
  assert.equal((await fetchAdminSuggestion('sug-1')).id, 'sug-1')
  assert.equal((await updateAdminSuggestionStatus('sug-1', 'done')).status, 'done')
  await deleteAdminSuggestion('sug-1')

  assert.deepEqual(
    calls.map((c) => `${c.method} ${c.url}`),
    [
      'GET /api/admin/suggestions',
      'GET /api/admin/suggestions/sug-1',
      'PATCH /api/admin/suggestions/sug-1',
      'DELETE /api/admin/suggestions/sug-1',
    ],
  )
})

test('public portal route /retours bypasses admin auth gate and collects only requested fields', () => {
  const appSource = fs.readFileSync(path.join(import.meta.dirname, '../src/App.tsx'), 'utf8')
  const portalSource = fs.readFileSync(path.join(import.meta.dirname, '../src/pages/FeedbackPortal.tsx'), 'utf8')

  assert.match(appSource, /\/retours/)
  assert.match(appSource, /if \(isFeedbackPortal\) return <FeedbackPortal \/>/)
  assert.match(portalSource, /Élément concerné/)
  assert.match(portalSource, /Type de retour/)
  assert.match(portalSource, /Solution proposée \(facultatif\)/)
  assert.match(portalSource, /Capture d’écran \/ Image \(facultatif\)/)
  assert.doesNotMatch(portalSource, /téléphone|Nom du testeur/i)
})
