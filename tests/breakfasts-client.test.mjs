import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatFileSize,
  formatFromApi,
  formatToApi,
  mapApiBreakfast,
  statusFromApi,
  statusToApi,
} from '../src/lib/breakfasts-client.ts'

test('format and status mappings translate bidirectionally between admin UI and API', () => {
  for (const [ui, api] of [
    ['Vidéo + lecture', 'both'],
    ['Vidéo', 'video'],
    ['Lecture', 'text'],
  ]) {
    assert.equal(formatToApi(ui), api)
    assert.equal(formatFromApi(api), ui)
  }

  for (const [ui, api] of [
    ['Publié', 'published'],
    ['Programmé', 'scheduled'],
    ['Brouillon', 'draft'],
    ['Archivé', 'archived'],
  ]) {
    assert.equal(statusToApi(ui), api)
    assert.equal(statusFromApi(api), ui)
  }
})

test('mapApiBreakfast maps Neon/R2 API item into workspace Breakfast model', () => {
  const mapped = mapApiBreakfast({
    id: 'lumiere',
    title: 'Marcher dans la lumière',
    summary: 'Court résumé',
    text: 'Texte complet',
    prayer: 'Seigneur, éclaire nos pas.',
    author: 'Pasteur Paul',
    scriptureRef: 'Jean 8.12',
    scriptureText: 'Je suis la lumière du monde.',
    tags: ['Lumière', 'Foi'],
    format: 'both',
    status: 'published',
    publishedOn: '2026-11-26',
    publishTime: '06:00',
    videoUrl: '/api/breakfasts/lumiere/media/video',
    audioUrl: '/api/breakfasts/lumiere/media/audio',
    pdfUrl: '/api/breakfasts/lumiere/download/pdf',
    thumbnailUrl: '/api/breakfasts/lumiere/media/thumbnail',
    hasVideo: true,
    hasAudio: true,
    hasPdf: false,
    videoSizeBytes: 5_242_880,
    storage: 'r2',
  })

  assert.equal(mapped.id, 'lumiere')
  assert.equal(mapped.status, 'Publié')
  assert.equal(mapped.format, 'Vidéo + lecture')
  assert.equal(mapped.reference, 'Jean 8.12')
  assert.equal(mapped.hasVideo, true)
  assert.equal(mapped.storage, 'r2')
  assert.equal(formatFileSize(mapped.videoSizeBytes), '5.0 Mo')
})

test('mapApiBreakfast preserves dailyVerseRef and dailyVerseRefEn separately from scriptureRef', () => {
  const mapped = mapApiBreakfast({
    id: 'nouvelle-creature',
    title: 'Nouvelle créature',
    scriptureRef: '2cor5: 10-21',
    dailyVerseRef: '2 Corinthiens 5:17',
    dailyVerseRefEn: '2 Corinthians 5:17',
    format: 'both',
    status: 'published',
  })

  assert.equal(mapped.reference, '2cor5: 10-21')
  assert.equal(mapped.dailyVerseRef, '2 Corinthiens 5:17')
  assert.equal(mapped.dailyVerseRefEn, '2 Corinthians 5:17')
})
