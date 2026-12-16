import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cancelFacebookPublication,
  deleteFacebookPublication,
  fetchFacebookAnalytics,
  fetchFacebookStatus,
  formatBreakfastFacebookDraft,
  publishFacebookPost,
  selectFacebookPage,
} from '../src/lib/facebook-client.ts'
import { mapApiBreakfast } from '../src/lib/breakfasts-client.ts'

test('formatBreakfastFacebookDraft formats title, reference, summary and prayer', () => {
  const text = formatBreakfastFacebookDraft({
    title: 'Allié de Dieu',
    reference: '2 Samuel 8:6',
    scriptureText: 'L’Éternel protégeait David.',
    summary: 'Cherche premièrement son royaume.',
    text: 'Texte long.',
    prayer: 'Seigneur, conduis nos pas.',
  })

  assert.match(text, /🥐 Allié de Dieu — 2 Samuel 8:6/)
  assert.match(text, /« L’Éternel protégeait David\. »/)
  assert.match(text, /Cherche premièrement son royaume\./)
  assert.match(text, /🙏 Seigneur, conduis nos pas\./)
})

test('mapApiBreakfast preserves Facebook publication statuses', () => {
  const mapped = mapApiBreakfast({
    id: 'test-fb',
    title: 'Test FB',
    format: 'both',
    status: 'published',
    facebookPublications: [
      {
        id: 'fp-1',
        formatKind: 'video',
        status: 'published',
        platformPostUrl: 'https://facebook.com/post/1',
        errorMessage: null,
        publishedAt: '2026-11-30T08:00:00.000Z',
      },
    ],
  })

  assert.equal(mapped.facebookPublications?.length, 1)
  assert.equal(mapped.facebookPublications?.[0]?.formatKind, 'video')
  assert.equal(mapped.facebookPublications?.[0]?.status, 'published')
})

test('facebook-client calls admin Facebook endpoints cleanly', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    calls.push({ url, method })
    if (url.startsWith('/api/admin/facebook/status')) {
      if (url.includes('/publications/pub-123/cancel')) {
      return Response.json({
        publication: { id: 'pub-123', status: 'cancelled' },
      })
    }
    if (url.includes('/publications/pub-123') && method === 'DELETE') {
      return Response.json({ ok: true })
    }
    return Response.json({
        configured: true,
        connected: true,
        hasAnalyticsAccess: true,
        accounts: [{ accountId: 'acc-1', isActive: true }],
        pages: [{ id: 'pg-1', name: 'Koinonia Officiel' }],
        selectedPageId: 'pg-1',
        selectedPageName: 'Koinonia Officiel',
      })
    }
    if (url === '/api/admin/facebook/page' && method === 'PUT') {
      if (url.includes('/publications/pub-123/cancel')) {
      return Response.json({
        publication: { id: 'pub-123', status: 'cancelled' },
      })
    }
    if (url.includes('/publications/pub-123') && method === 'DELETE') {
      return Response.json({ ok: true })
    }
    return Response.json({ accountId: 'acc-1', pageId: 'pg-2', pageName: 'Koinonia 2', updatedBy: 'a1', updatedAt: null })
    }
    if (url === '/api/admin/facebook/posts' && method === 'POST') {
      if (url.includes('/publications/pub-123/cancel')) {
      return Response.json({
        publication: { id: 'pub-123', status: 'cancelled' },
      })
    }
    if (url.includes('/publications/pub-123') && method === 'DELETE') {
      return Response.json({ ok: true })
    }
    return Response.json({
        publications: [{ id: 'p-1', formatKind: 'manual', status: 'published', platformPostUrl: 'https://fb.com/1' }],
      }, { status: 201 })
    }
    if (url.includes('/publications/pub-123/cancel')) {
      return Response.json({
        publication: { id: 'pub-123', status: 'cancelled' },
      })
    }
    if (url.includes('/publications/pub-123') && method === 'DELETE') {
      return Response.json({ ok: true })
    }
    return Response.json({
      configured: true,
      connected: true,
      analyticsAvailable: true,
      dateRange: { from: '2026-11-01', to: '2026-11-30' },
      kpis: { pageViews: 10, mediaViews: 200, uniqueReach: 150, postEngagements: 30, videoViews: 80, followers: 500, followersGained: 12, followersLost: 1, followerGrowth: 11, followerGrowthPercentage: 2.2 },
      metrics: {},
      followerTimeline: [],
      posts: [],
      demographics: { countries: [], cities: [] },
      unavailableMetrics: [],
    })
  })

  const status = await fetchFacebookStatus(true)
  assert.equal(status.connected, true)
  const saved = await selectFacebookPage('acc-1', 'pg-2')
  assert.equal(saved.pageId, 'pg-2')
  const published = await publishFacebookPost({ content: 'Bonjour !' })
  assert.equal(published.publications.length, 1)
  const report = await fetchFacebookAnalytics({ fromDate: '2026-11-01', toDate: '2026-11-30' })
  assert.equal(report.kpis.mediaViews, 200)
  const cancelled = await cancelFacebookPublication('pub-123')
  assert.equal(cancelled.status, 'cancelled')
  await deleteFacebookPublication('pub-123')

  assert.deepEqual(calls.map((c) => `${c.method} ${c.url}`), [
    'GET /api/admin/facebook/status?refresh=1',
    'PUT /api/admin/facebook/page',
    'POST /api/admin/facebook/posts',
    'GET /api/admin/facebook/analytics?fromDate=2026-11-01&toDate=2026-11-30',
    'POST /api/admin/facebook/publications/pub-123/cancel',
    'DELETE /api/admin/facebook/publications/pub-123',
  ])
})
