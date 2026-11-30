import test from 'node:test'
import assert from 'node:assert/strict'
import { importLibraryMedia, listLibraryMedia } from '../src/lib/media-library-client.ts'

test('the media catalogue follows R2 pagination and sorts the complete list', async t => {
  const earlier = { key: 'a.pdf', name: 'a.pdf', modifiedAt: '2026-11-25' }
  const newer = { key: 'b.mp4', name: 'b.mp4', modifiedAt: '2026-11-26' }
  const signal = new AbortController().signal
  const fetch = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.signal, signal)
    return Response.json(url === '/api/admin/media'
      ? { items: [earlier], nextCursor: 'cursor+/=' }
      : { items: [earlier, newer] })
  })

  assert.deepEqual(await listLibraryMedia(signal), [newer, earlier])
  assert.equal(fetch.mock.calls[1].arguments[0], '/api/admin/media?cursor=cursor%2B%2F%3D')
})

test('an import sends the original file and preserves its filename and expected category', async t => {
  const file = new File(['%PDF-1.7'], 'Méditation du jour.pdf')
  const item = { key: 'library/pdf/123/Méditation du jour.pdf', kind: 'pdf' }
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    const url = new URL(path, 'https://admin.example.invalid')
    assert.equal(url.pathname, '/api/admin/media')
    assert.equal(url.searchParams.get('filename'), file.name)
    assert.equal(url.searchParams.get('kind'), 'pdf')
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['Content-Type'], 'application/octet-stream')
    assert.equal(options.body, file)
    return Response.json({ item }, { status: 201 })
  })

  assert.deepEqual(await importLibraryMedia(file, 'pdf'), { item })
})
