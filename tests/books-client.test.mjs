import test from 'node:test'
import assert from 'node:assert/strict'
import {
  bookStatusLabel,
  buildBookFormData,
  fetchAdminBooks,
  fetchBookCategories,
  grantBookPurchase,
  revokeBookPurchase,
  saveAdminBook,
  slugifyCategoryName,
} from '../src/lib/books-client.ts'

test('books-client normalizes category slugs, builds multipart payloads, and calls admin library endpoints', async t => {
  assert.equal(bookStatusLabel('published'), 'Publié')
  assert.equal(bookStatusLabel('draft'), 'Brouillon')
  assert.equal(bookStatusLabel('archived'), 'Archivé')
  assert.equal(slugifyCategoryName('Croissance Spirituelle & Prière !'), 'croissance-spirituelle-priere')

  const form = buildBookFormData({
    title: 'La foi vivante',
    author: 'Pasteur Koinonia',
    description: 'Méditation approfondie.',
    accessType: 'paid',
    priceFcfa: 3500,
    status: 'published',
    categories: ['Foi', 'Vie nouvelle'],
    pdfFile: new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], 'foi.pdf', { type: 'application/pdf' }),
  })
  assert.equal(form.get('accessType'), 'paid')
  assert.equal(form.get('priceFcfa'), '3500')
  assert.equal(form.get('categories'), JSON.stringify(['Foi', 'Vie nouvelle']))
  assert.ok(form.get('pdf') instanceof File)

  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET' })
    if (url === '/api/admin/library/categories') {
      return Response.json([{ id: 'cat-foi', name: 'Foi', slug: 'foi' }])
    }
    if (url === '/api/admin/library/books' && (!init.method || init.method === 'GET')) {
      return Response.json([])
    }
    if (url === '/api/admin/library/books' && init.method === 'POST') {
      return Response.json({ id: 'book-1', title: 'La foi vivante' }, { status: 201 })
    }
    if (url === '/api/admin/library/books/book-1/purchases' && init.method === 'POST') {
      return Response.json({ bookId: 'book-1', userId: 'u-1', status: 'paid' }, { status: 201 })
    }
    if (url === '/api/admin/library/books/book-1/purchases/u-1' && init.method === 'DELETE') {
      return Response.json({ revoked: 'u-1' })
    }
    return Response.json({})
  })

  const cats = await fetchBookCategories()
  assert.equal(cats.length, 1)
  assert.deepEqual(await fetchAdminBooks(), [])

  const created = await saveAdminBook({
    title: 'La foi vivante',
    author: 'Pasteur Koinonia',
    description: '',
    accessType: 'free',
    priceFcfa: 2500,
    status: 'published',
    categories: ['Foi'],
  })
  assert.equal(created.id, 'book-1')

  const granted = await grantBookPurchase('book-1', 'membre@example.com', 'TX-1')
  assert.equal(granted.status, 'paid')

  await revokeBookPurchase('book-1', 'u-1')

  assert.deepEqual(
    calls.map(c => [c.method, c.url]),
    [
      ['GET', '/api/admin/library/categories'],
      ['GET', '/api/admin/library/books'],
      ['POST', '/api/admin/library/books'],
      ['POST', '/api/admin/library/books/book-1/purchases'],
      ['DELETE', '/api/admin/library/books/book-1/purchases/u-1'],
    ],
  )
})
