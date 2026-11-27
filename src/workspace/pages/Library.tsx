import { useEffect, useState } from 'react'
import { BookOpen } from 'lucide-react'
import { useWorkspace } from '../context'
import { MediaLibraryBrowser } from '../MediaLibraryBrowser'
import {
  Badge,
  LocalNote,
  PageHeading,
  Panel,
} from '../ui'

export function MediaLibrary() {
  return (
    <>
      <PageHeading title="Médiathèque" description="Consultez et importez les images, vidéos, documents PDF et audios stockés sur Cloudflare R2." />
      <MediaLibraryBrowser />
    </>
  )
}
type BibleBook = { id: string; name: string; chapters_count: number }
type Chapter = {
  book: { name: string }
  chapter: number
  verses: { number: number; text: string }[]
}
export function Bible() {
  const { preview, toast } = useWorkspace()
  const [book, setBook] = useState('jean'),
    [chapter, setChapter] = useState(15),
    [books, setBooks] = useState<BibleBook[]>([]),
    [revision, setRevision] = useState(0)
  const requestKey = `${book}/${chapter}/${revision}`
  const [response, setResponse] = useState<{
    key: string
    value?: Chapter
    error?: string
  }>()
  const result = preview
    ? {
        book: { name: 'Jean' },
        chapter: 15,
        verses: [
          {
            number: 4,
            text: 'Demeurez en moi, et je demeurerai en vous. Comme le sarment ne peut de lui-même porter du fruit, s’il ne demeure attaché au cep, ainsi vous ne le pouvez non plus, si vous ne demeurez en moi.',
          },
          {
            number: 5,
            text: 'Je suis le cep, vous êtes les sarments. Celui qui demeure en moi et en qui je demeure porte beaucoup de fruit, car sans moi vous ne pouvez rien faire.',
          },
        ],
      }
    : response?.key === requestKey
      ? response.value
      : undefined
  const error = response?.key === requestKey ? response.error : ''
  useEffect(() => {
    if (preview) return
    const controller = new AbortController()
    fetch('/api/bible/books', { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error('La Bible est indisponible.')
        return r.json()
      })
      .then((value) => {
        if (Array.isArray(value)) setBooks(value)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [preview])
  useEffect(() => {
    if (preview) return
    const controller = new AbortController()
    fetch(`/api/bible/chapters/${book}/${chapter}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            'Ce chapitre est indisponible. Vérifiez que le service Bible est démarré.',
          )
        const value: Chapter = await response.json()
        if (
          !value?.book ||
          typeof value.book.name !== 'string' ||
          !Array.isArray(value.verses) ||
          !value.verses.every(
            (v) => typeof v.text === 'string' && typeof v.number === 'number',
          )
        )
          throw new Error('Le chapitre reçu est invalide.')
        setResponse({ key: requestKey, value })
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setResponse({ key: requestKey, error: error.message })
      })
    return () => controller.abort()
  }, [book, chapter, preview, requestKey])

  return (
    <>
      <PageHeading
        title="Bible & verset du jour"
        description="La Parole au cœur de la vie de Koinonia."
      >
        <Badge status="LSG 1910" />
      </PageHeading>
      <div className="ws-editor-grid">
        <Panel title="Consulter la Bible">
          <div className="ws-form-row">
            <label className="ws-field-label">
              Livre
              <select
                disabled={preview}
                value={book}
                onChange={(e) => {
                  setBook(e.target.value)
                  setChapter(1)
                }}
              >
                {books.length ? (
                  books.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))
                ) : (
                  <option value="jean">Jean</option>
                )}
              </select>
            </label>
            <label className="ws-field-label">
              Chapitre
              <input
                type="number"
                disabled={preview}
                min={1}
                max={books.find((b) => b.id === book)?.chapters_count ?? 21}
                value={chapter}
                onChange={(e) =>
                  setChapter(Math.max(1, Number(e.target.value)))
                }
              />
            </label>
          </div>
          {error ? (
            <div className="ws-inline-alert" role="alert">
              {error}
              <button onClick={() => setRevision((r) => r + 1)}>
                Réessayer
              </button>
            </div>
          ) : result ? (
            <div className="ws-bible-text">
              <h2>
                {result.book.name} {result.chapter}
              </h2>
              {result.verses.map((v) => (
                <button
                  key={v.number}
                  onClick={() =>
                    toast(
                      `Référence sélectionnée : ${result.book.name} ${result.chapter}.${v.number}. La modification du verset quotidien sera raccordée au service.`,
                    )
                  }
                >
                  <sup>{v.number}</sup>
                  {v.text}
                </button>
              ))}
            </div>
          ) : (
            <p role="status" className="ws-loading">
              Chargement du chapitre…
            </p>
          )}
        </Panel>
        <aside>
          <Panel title="Verset à méditer">
            <span className="ws-task-icon mint">
              <BookOpen size={22} />
            </span>
            <blockquote className="ws-verse">
              « Je suis le cep, vous êtes les sarments. »
            </blockquote>
            <p className="ws-muted">Jean 15.5 · Louis Segond 1910</p>
            <LocalNote>
              La sélection éditoriale du verset du jour sera raccordée au
              service de publication.
            </LocalNote>
          </Panel>
          <Panel title="Édition du texte biblique">
            <p className="ws-muted">
              Le texte Louis Segond 1910 est consultable ici. Il est conservé
              comme source de référence pour l’application.
            </p>
          </Panel>
        </aside>
      </div>
    </>
  )
}
