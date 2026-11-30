import test from 'node:test'
import assert from 'node:assert/strict'
import {
  archiveAdminEvent,
  createAdminEvent,
  deleteAdminEvent,
  eventStatusLabel,
  fetchAdminEvents,
  restoreAdminEvent,
  setAdminEventFeatured,
  updateAdminEvent,
} from '../src/lib/events-client.ts'

test('events-client translates statuses and dispatches admin event lifecycle endpoints', async t => {
  assert.equal(eventStatusLabel('published'), 'Publié')
  assert.equal(eventStatusLabel('draft'), 'Brouillon')
  assert.equal(eventStatusLabel('archived'), 'Archivé')

  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : null })
    if (url === '/api/admin/events' && (!init.method || init.method === 'GET')) {
      return Response.json([])
    }
    if (url === '/api/admin/events' && init.method === 'POST') {
      return Response.json({ id: 'veillee', title: 'Veillée', status: 'published', featured: true }, { status: 201 })
    }
    if (url.endsWith('/feature')) {
      return Response.json({ id: 'veillee', featured: false })
    }
    if (url.endsWith('/archive')) {
      return Response.json({ id: 'veillee', status: 'archived', featured: false })
    }
    if (url.endsWith('/restore')) {
      return Response.json({ id: 'veillee', status: 'draft', featured: false })
    }
    if (init.method === 'DELETE') {
      return Response.json({ deleted: 'veillee' })
    }
    return Response.json({ id: 'veillee', title: 'Veillée modifiée', status: 'published', featured: false })
  })

  assert.deepEqual(await fetchAdminEvents(), [])

  const created = await createAdminEvent({
    title: 'Veillée',
    description: 'Prière',
    eventDate: '2026-12-05',
    eventTime: '20:00',
    location: 'Douala',
    status: 'published',
    featured: true,
  })
  assert.equal(created.id, 'veillee')

  const updated = await updateAdminEvent('veillee', { title: 'Veillée modifiée' })
  assert.equal(updated.title, 'Veillée modifiée')

  const unfeatured = await setAdminEventFeatured('veillee', false)
  assert.equal(unfeatured.featured, false)

  const archived = await archiveAdminEvent('veillee')
  assert.equal(archived.status, 'archived')

  const restored = await restoreAdminEvent('veillee', 'draft')
  assert.equal(restored.status, 'draft')

  await deleteAdminEvent('veillee')

  assert.deepEqual(
    calls.map(c => [c.method, c.url]),
    [
      ['GET', '/api/admin/events'],
      ['POST', '/api/admin/events'],
      ['PATCH', '/api/admin/events/veillee'],
      ['POST', '/api/admin/events/veillee/feature'],
      ['POST', '/api/admin/events/veillee/archive'],
      ['POST', '/api/admin/events/veillee/restore'],
      ['DELETE', '/api/admin/events/veillee'],
    ],
  )
})
