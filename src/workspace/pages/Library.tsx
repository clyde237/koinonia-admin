import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import {
  BookOpen,
  ExternalLink,
  FileText,
  Headphones,
  ImagePlus,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Trash2,
  Unlock,
  UploadCloud,
  X,
} from 'lucide-react'
import {
  bookStatusLabel,
  deleteAdminBook,
  fetchAdminBooks,
  fetchBookCategories,
  fetchBookPurchases,
  grantBookPurchase,
  revokeBookPurchase,
  saveAdminBook,
  slugifyCategoryName,
  type AdminBook,
  type BookAccessType,
  type BookCategory,
  type BookPurchase,
  type BookStatus,
} from '../../lib/books-client'
import { useWorkspace } from '../context'
import { MediaLibraryBrowser } from '../MediaLibraryBrowser'
import { formatDate } from '../model'
import {
  Badge,
  Button,
  EmptyState,
  LocalNote,
  Modal,
  PageHeading,
  Panel,
  SearchField,
} from '../ui'

export function MediaLibrary() {
  return (
    <>
      <PageHeading
        title="Médiathèque"
        description="Consultez et importez les images, vidéos, documents PDF et audios de l’espace de stockage."
      />
      <MediaLibraryBrowser />
    </>
  )
}

function CategoryTagsInput({
  value,
  suggestions,
  onChange,
  draft,
  onDraftChange,
}: {
  value: string[]
  suggestions: BookCategory[]
  onChange: (next: string[]) => void
  draft: string
  onDraftChange: (next: string) => void
}) {
  const [focused, setFocused] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const selectedSlugs = useMemo(
    () => new Set(value.map(slugifyCategoryName)),
    [value],
  )

  const filteredSuggestions = useMemo(() => {
    const q = draft.trim().toLowerCase()
    return suggestions
      .filter((cat) => !selectedSlugs.has(cat.slug))
      .filter((cat) => !q || cat.name.toLowerCase().includes(q) || cat.slug.includes(slugifyCategoryName(q)))
      .slice(0, 8)
  }, [draft, selectedSlugs, suggestions])

  const trimmedDraft = draft.replace(/\s+/g, ' ').trim()
  const draftSlug = slugifyCategoryName(trimmedDraft)
  const draftAlreadySelected = draftSlug ? selectedSlugs.has(draftSlug) : false
  const exactExistingMatch = suggestions.find((cat) => cat.slug === draftSlug)

  function addCategory(rawName: string) {
    const clean = rawName.replace(/\s+/g, ' ').trim().slice(0, 50)
    const slug = slugifyCategoryName(clean)
    if (!clean || !slug) return
    if (selectedSlugs.has(slug)) {
      onDraftChange('')
      return
    }
    const existing = suggestions.find((cat) => cat.slug === slug)
    onChange([...value, existing ? existing.name : clean])
    onDraftChange('')
  }

  function removeCategory(name: string) {
    const targetSlug = slugifyCategoryName(name)
    onChange(value.filter((item) => slugifyCategoryName(item) !== targetSlug))
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      if (trimmedDraft) {
        event.preventDefault()
        addCategory(exactExistingMatch ? exactExistingMatch.name : trimmedDraft)
      }
      return
    }
    if (event.key === 'Backspace' && !draft && value.length > 0) {
      event.preventDefault()
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div className="ws-tag-field">
      <div
        className={`ws-tag-input-box ${focused ? 'is-focused' : ''}`}
        onClick={() => inputRef.current?.focus()}
      >
        {value.map((catName) => (
          <span key={slugifyCategoryName(catName) || catName} className="ws-tag-chip">
            {catName}
            <button
              type="button"
              aria-label={`Retirer la catégorie ${catName}`}
              onClick={(e) => {
                e.stopPropagation()
                removeCategory(catName)
              }}
            >
              <X size={12} />
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 140)}
          onKeyDown={handleKeyDown}
          placeholder={
            value.length
              ? 'Ajouter une catégorie…'
              : 'Foi, Prière, Famille… (Entrée pour ajouter)'
          }
        />
      </div>

      {focused && (filteredSuggestions.length > 0 || (trimmedDraft && !draftAlreadySelected && !exactExistingMatch)) && (
        <div className="ws-tag-suggestions" role="listbox" aria-label="Suggestions de catégories">
          {filteredSuggestions.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                addCategory(cat.name)
              }}
            >
              <span>{cat.name}</span>
              <small>Existante</small>
            </button>
          ))}
          {trimmedDraft && !draftAlreadySelected && !exactExistingMatch && (
            <button
              type="button"
              className="is-new"
              onMouseDown={(e) => {
                e.preventDefault()
                addCategory(trimmedDraft)
              }}
            >
              <span>Créer et ajouter « {trimmedDraft} »</span>
              <small>Nouvelle catégorie</small>
            </button>
          )}
        </div>
      )}
      <p className="ws-field-hint">
        Sélectionnez une ou plusieurs catégories. Toute nouvelle catégorie saisie est créée automatiquement à l’enregistrement.
      </p>
    </div>
  )
}

function BookFormModal({
  open,
  editing,
  allCategories,
  onClose,
  onSaved,
}: {
  open: boolean
  editing: AdminBook | null
  allCategories: BookCategory[]
  onClose: () => void
  onSaved: (book: AdminBook, isNew: boolean) => void
}) {
  const { toast } = useWorkspace()
  const [title, setTitle] = useState(editing?.title ?? '')
  const [author, setAuthor] = useState(editing?.author ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [accessType, setAccessType] = useState<BookAccessType>(editing?.accessType ?? 'free')
  const [priceFcfa, setPriceFcfa] = useState(editing?.priceFcfa ? String(editing.priceFcfa) : '2500')
  const [status, setStatus] = useState<BookStatus>(editing?.status ?? 'published')
  const [categories, setCategories] = useState<string[]>(editing?.categories.map((c) => c.name) ?? [])
  const [categoryDraft, setCategoryDraft] = useState('')
  const [pdfFile, setPdfFile] = useState<File | null>(null)
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [coverPreview, setCoverPreview] = useState(editing?.coverUrl ?? '')
  const [removeCover, setRemoveCover] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function handleCoverSelect(file: File | null) {
    if (!file) return
    setCoverFile(file)
    setRemoveCover(false)
    setCoverPreview(URL.createObjectURL(file))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')

    const pendingDraft = categoryDraft.replace(/\s+/g, ' ').trim().slice(0, 50)
    const nextCategories = [...categories]
    if (pendingDraft) {
      const slug = slugifyCategoryName(pendingDraft)
      if (slug && !nextCategories.some((c) => slugifyCategoryName(c) === slug)) {
        const match = allCategories.find((c) => c.slug === slug)
        nextCategories.push(match ? match.name : pendingDraft)
      }
      setCategories(nextCategories)
      setCategoryDraft('')
    }

    if (!title.trim()) {
      setError('Renseignez le titre du livre.')
      return
    }
    if (!editing && !pdfFile) {
      setError('Joignez le fichier PDF du livre.')
      return
    }
    const parsedPrice = Number(priceFcfa || 0)
    if (accessType === 'paid' && (!Number.isFinite(parsedPrice) || parsedPrice <= 0)) {
      setError('Indiquez un prix en FCFA supérieur à 0 pour un livre payant.')
      return
    }

    setSaving(true)
    setUploadProgress(pdfFile || coverFile ? 0 : null)
    try {
      const saved = await saveAdminBook(
        {
          title: title.trim(),
          author: author.trim(),
          description: description.trim(),
          accessType,
          priceFcfa: accessType === 'free' ? 0 : Math.round(parsedPrice),
          status,
          categories: nextCategories,
          pdfFile,
          coverFile,
          removeCover,
        },
        editing?.id,
        (percent) => setUploadProgress(percent),
      )
      toast(editing ? 'Livre mis à jour dans la bibliothèque.' : 'Livre publié dans la bibliothèque.')
      onSaved(saved, !editing)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’enregistrer le livre.')
    } finally {
      setSaving(false)
      setUploadProgress(null)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title={editing ? 'Modifier le livre' : 'Nouveau livre'}
      description="Importez un document PDF et organisez ses catégories pour la page Librairie de Koinonia App."
    >
      <form className="ws-book-form" onSubmit={submit}>
        {error && <p className="ws-inline-alert" role="alert">{error}</p>}

        <div className="ws-book-form-grid">
          <label className="ws-folder-field">
            <span>Titre du livre *</span>
            <input
              className="ws-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex. : Les fondements de la prière"
              required
            />
          </label>
          <label className="ws-folder-field">
            <span>Auteur</span>
            <input
              className="ws-input"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Ex. : Pasteur Valéry Tchamekwen"
            />
          </label>
        </div>

        <label className="ws-folder-field">
          <span>Description / Résumé</span>
          <textarea
            className="ws-input"
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Présentation brève affichée dans la fiche du livre sur l’application…"
          />
        </label>

        <div className="ws-book-form-grid">
          <div className="ws-folder-field">
            <span>Type d’accès</span>
            <div className="ws-access-toggle" role="radiogroup" aria-label="Type de livre">
              <button
                type="button"
                className={accessType === 'free' ? 'is-active' : ''}
                onClick={() => setAccessType('free')}
              >
                <Unlock size={15} />
                Gratuit
              </button>
              <button
                type="button"
                className={accessType === 'paid' ? 'is-active' : ''}
                onClick={() => setAccessType('paid')}
              >
                <Lock size={15} />
                Payant
              </button>
            </div>
            <p className="ws-field-hint">
              {accessType === 'paid'
                ? 'Inclut la lecture audio vocale et le téléchargement hors ligne uniquement après paiement.'
                : 'Accessible gratuitement à la lecture et au téléchargement hors ligne (sans lecture audio).'}
            </p>
          </div>

          {accessType === 'paid' ? (
            <label className="ws-folder-field">
              <span>Tarif (FCFA) *</span>
              <input
                className="ws-input"
                type="number"
                min={100}
                step={50}
                value={priceFcfa}
                onChange={(e) => setPriceFcfa(e.target.value)}
                required
              />
            </label>
          ) : (
            <label className="ws-folder-field">
              <span>Statut de publication</span>
              <select
                className="ws-select"
                value={status}
                onChange={(e) => setStatus(e.target.value as BookStatus)}
              >
                <option value="published">Publié sur l’app</option>
                <option value="draft">Brouillon</option>
                <option value="archived">Archivé</option>
              </select>
            </label>
          )}
        </div>

        {accessType === 'paid' && (
          <label className="ws-folder-field">
            <span>Statut de publication</span>
            <select
              className="ws-select"
              value={status}
              onChange={(e) => setStatus(e.target.value as BookStatus)}
            >
              <option value="published">Publié sur l’app</option>
              <option value="draft">Brouillon</option>
              <option value="archived">Archivé</option>
            </select>
          </label>
        )}

        <div className="ws-folder-field">
          <span>Catégories</span>
          <CategoryTagsInput
            value={categories}
            suggestions={allCategories}
            onChange={setCategories}
            draft={categoryDraft}
            onDraftChange={setCategoryDraft}
          />
        </div>

        <div className="ws-book-form-grid">
          <div className="ws-folder-field">
            <span>Fichier du livre (PDF, max 50 Mo) {editing ? '' : '*'}</span>
            <label className="ws-book-upload-zone">
              <UploadCloud size={20} />
              <span>
                {pdfFile
                  ? `${pdfFile.name} (${(pdfFile.size / 1024 / 1024).toFixed(1)} Mo)`
                  : editing?.hasPdf
                    ? `PDF enregistré (${editing.pageCount} page${editing.pageCount > 1 ? 's' : ''}) — cliquer pour remplacer`
                    : 'Choisir un fichier PDF…'}
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <div className="ws-folder-field">
            <span>Couverture (image facultative, max 5 Mo)</span>
            <div className="ws-book-cover-picker">
              {coverPreview && !removeCover ? (
                <div className="ws-book-cover-thumb">
                  <img src={coverPreview} alt="" />
                  <button
                    type="button"
                    className="ws-button ghost small"
                    onClick={() => {
                      setCoverFile(null)
                      setCoverPreview('')
                      setRemoveCover(true)
                    }}
                  >
                    Retirer
                  </button>
                </div>
              ) : (
                <label className="ws-book-upload-zone">
                  <ImagePlus size={18} />
                  <span>Choisir une couverture…</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => handleCoverSelect(e.target.files?.[0] ?? null)}
                  />
                </label>
              )}
            </div>
          </div>
        </div>

        {uploadProgress !== null && (
          <div className="ws-upload-progress-bar" aria-live="polite">
            <div style={{ width: `${uploadProgress}%` }} />
            <span>Téléversement du livre… {uploadProgress}%</span>
          </div>
        )}

        <div className="ws-modal-actions">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            Annuler
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Enregistrement…' : editing ? 'Mettre à jour' : 'Enregistrer le livre'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function BookPurchasesModal({
  book,
  onClose,
  onChanged,
}: {
  book: AdminBook | null
  onClose: () => void
  onChanged: () => void
}) {
  const { toast } = useWorkspace()
  const [purchases, setPurchases] = useState<BookPurchase[]>([])
  const [loading, setLoading] = useState(true)
  const [identifier, setIdentifier] = useState('')
  const [reference, setReference] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!book) return
    const controller = new AbortController()
    let active = true
    fetchBookPurchases(book.id, controller.signal)
      .then((rows) => {
        if (active) {
          setPurchases(rows)
          setError('')
        }
      })
      .catch((err) => {
        if (active && !controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Chargement impossible.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      controller.abort()
    }
  }, [book])

  async function handleGrant(e: FormEvent) {
    e.preventDefault()
    if (!book || !identifier.trim()) return
    setSubmitting(true)
    setError('')
    try {
      const granted = await grantBookPurchase(book.id, identifier.trim(), reference.trim())
      setPurchases((prev) => [
        granted,
        ...prev.filter((item) => item.userId !== granted.userId),
      ])
      setIdentifier('')
      setReference('')
      toast('Accès au livre débloqué pour ce membre.')
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’accorder l’accès.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleRevoke(userId: string) {
    if (!book) return
    try {
      await revokeBookPurchase(book.id, userId)
      setPurchases((prev) =>
        prev.map((item) => (item.userId === userId ? { ...item, status: 'revoked' } : item)),
      )
      toast('Accès révoqué.')
      onChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Révocation impossible.')
    }
  }

  return (
    <Modal
      open={Boolean(book)}
      onClose={onClose}
      wide
      title={book ? `Accès payants · ${book.title}` : 'Accès payants'}
      description="Débloquez la lecture intégrale, le mode audio et le téléchargement hors ligne pour un membre après paiement."
    >
      <div className="ws-book-purchases">
        {error && <p className="ws-inline-alert" role="alert">{error}</p>}
        <form className="ws-book-grant-form" onSubmit={handleGrant}>
          <input
            className="ws-input"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="E-mail ou identifiant du membre…"
            required
          />
          <input
            className="ws-input"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Réf. paiement (facultatif)"
          />
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Validation…' : 'Débloquer'}
          </Button>
        </form>

        {loading ? (
          <p className="ws-muted">Chargement des accès…</p>
        ) : purchases.length === 0 ? (
          <p className="ws-muted">Aucun achat ou accès accordé pour ce livre pour le moment.</p>
        ) : (
          <div className="ws-book-purchase-list">
            {purchases.map((purchase) => (
              <div key={purchase.userId} className="ws-book-purchase-row">
                <div>
                  <strong>{purchase.displayName || purchase.email || purchase.userId}</strong>
                  <small>
                    {purchase.email ? `${purchase.email} · ` : ''}
                    {purchase.reference ? `Réf. ${purchase.reference} · ` : ''}
                    {formatDate(purchase.paidAt)}
                  </small>
                </div>
                <div className="ws-row-actions">
                  <Badge status={purchase.status === 'paid' ? 'Publié' : 'Archivé'}>
                    {purchase.status === 'paid' ? 'Débloqué' : 'Révoqué'}
                  </Badge>
                  {purchase.status === 'paid' && (
                    <Button
                      type="button"
                      variant="ghost"
                      className="small"
                      onClick={() => handleRevoke(purchase.userId)}
                    >
                      Révoquer
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}

type BookFilter = 'all' | 'published' | 'draft' | 'free' | 'paid'

export function LibraryBooks() {
  const { toast, preview } = useWorkspace()
  const [books, setBooks] = useState<AdminBook[]>([])
  const [categories, setCategories] = useState<BookCategory[]>([])
  const [loading, setLoading] = useState(!preview)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<BookFilter>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AdminBook | null>(null)
  const [purchasesBook, setPurchasesBook] = useState<AdminBook | null>(null)

  async function reloadBooks() {
    setError('')
    setLoading(true)
    try {
      const [bookRows, catRows] = await Promise.all([
        fetchAdminBooks(),
        fetchBookCategories(),
      ])
      setBooks(bookRows)
      setCategories(catRows)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chargement de la bibliothèque impossible.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (preview) return
    let active = true
    Promise.all([fetchAdminBooks(), fetchBookCategories()])
      .then(([bookRows, catRows]) => {
        if (!active) return
        setBooks(bookRows)
        setCategories(catRows)
        setError('')
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Chargement de la bibliothèque impossible.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [preview])

  const filteredBooks = useMemo(() => {
    const q = search.trim().toLowerCase()
    return books.filter((book) => {
      if (filter === 'published' && book.status !== 'published') return false
      if (filter === 'draft' && book.status !== 'draft') return false
      if (filter === 'free' && book.accessType !== 'free') return false
      if (filter === 'paid' && book.accessType !== 'paid') return false
      if (!q) return true
      const hay = [
        book.title,
        book.author,
        book.description,
        ...book.categories.map((c) => c.name),
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [books, filter, search])

  function handleSaved(saved: AdminBook, isNew: boolean) {
    setBooks((prev) =>
      isNew ? [saved, ...prev] : prev.map((item) => (item.id === saved.id ? saved : item)),
    )
    setCategories((prev) => {
      const map = new Map(prev.map((c) => [c.slug, c]))
      for (const c of saved.categories) map.set(c.slug, c)
      return [...map.values()].sort((a, b) => a.name.localeCompare(b.name))
    })
    setModalOpen(false)
    setEditing(null)
  }

  async function handleDelete(book: AdminBook) {
    if (!window.confirm(`Supprimer le livre « ${book.title} » et son PDF ?`)) return
    try {
      await deleteAdminBook(book.id)
      setBooks((prev) => prev.filter((item) => item.id !== book.id))
      toast('Livre supprimé.')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Suppression impossible.')
    }
  }

  return (
    <>
      <PageHeading
        title="Bibliothèque"
        description="Publiez les livres gratuits et payants disponibles dans la Librairie de Koinonia App."
      >
        <Button
          variant="primary"
          onClick={() => {
            setEditing(null)
            setModalOpen(true)
          }}
        >
          <Plus size={17} />
          Nouveau livre
        </Button>
      </PageHeading>

      {preview && (
        <LocalNote>
          Connectez un compte administrateur pour importer des livres PDF et gérer les accès payants.
        </LocalNote>
      )}

      {error && <p className="ws-inline-alert" role="alert">{error}</p>}

      <div className="ws-toolbar">
        <div className="ws-tabs" role="tablist" aria-label="Filtrer les livres">
          {(
            [
              ['all', `Tous (${books.length})`],
              ['published', `Publiés (${books.filter((b) => b.status === 'published').length})`],
              ['free', `Gratuits (${books.filter((b) => b.accessType === 'free').length})`],
              ['paid', `Payants (${books.filter((b) => b.accessType === 'paid').length})`],
              ['draft', `Brouillons (${books.filter((b) => b.status === 'draft').length})`],
            ] as Array<[BookFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`ws-tab ${filter === key ? 'active' : ''}`}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Rechercher un titre, un auteur, une catégorie…"
        />
      </div>

      <Panel title="Catalogue des livres">
        {loading ? (
          <p className="ws-muted">Chargement du catalogue…</p>
        ) : filteredBooks.length === 0 ? (
          <EmptyState
            title="Aucun livre dans cette vue"
            description="Ajoutez un livre gratuit ou payant au format PDF pour l’afficher dans l’application mobile."
          >
            <Button
              variant="primary"
              onClick={() => {
                setEditing(null)
                setModalOpen(true)
              }}
            >
              <Plus size={16} />
              Ajouter un livre
            </Button>
          </EmptyState>
        ) : (
          <div className="ws-table-wrap">
            <table className="ws-table">
              <thead>
                <tr>
                  <th>Livre</th>
                  <th>Catégories</th>
                  <th>Accès</th>
                  <th>PDF & Lecture</th>
                  <th>Statut</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {filteredBooks.map((book) => (
                  <tr key={book.id}>
                    <td>
                      <div className="ws-book-cell">
                        {book.coverUrl ? (
                          <img src={book.coverUrl} alt="" className="ws-book-thumb" />
                        ) : (
                          <span className="ws-book-thumb placeholder">
                            <BookOpen size={18} />
                          </span>
                        )}
                        <div>
                          <strong>{book.title}</strong>
                          <small>{book.author || 'Auteur non précisé'}</small>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="ws-book-cats">
                        {book.categories.length ? (
                          book.categories.map((cat) => (
                            <Badge key={cat.id} status={cat.name} />
                          ))
                        ) : (
                          <span className="ws-muted">Sans catégorie</span>
                        )}
                      </div>
                    </td>
                    <td>
                      {book.accessType === 'paid' ? (
                        <div className="ws-book-access-meta">
                          <Badge status="Programmé">{book.priceFcfa} FCFA</Badge>
                          <small>
                            <Headphones size={12} /> Audio inclus · {book.purchaseCount} accès
                          </small>
                        </div>
                      ) : (
                        <Badge status="Actif">Gratuit</Badge>
                      )}
                    </td>
                    <td>
                      <div className="ws-book-pdf-meta">
                        <span>
                          <FileText size={14} /> {book.pageCount} page{book.pageCount > 1 ? 's' : ''}
                        </span>
                        {book.hasPdf && (
                          <a
                            href={`/api/admin/library/books/${encodeURIComponent(book.id)}/pdf`}
                            target="_blank"
                            rel="noreferrer"
                            className="ws-inline-link"
                          >
                            Aperçu PDF <ExternalLink size={12} />
                          </a>
                        )}
                      </div>
                    </td>
                    <td>
                      <Badge status={bookStatusLabel(book.status)} />
                    </td>
                    <td>
                      <div className="ws-row-actions">
                        {book.accessType === 'paid' && (
                          <Button
                            type="button"
                            variant="ghost"
                            className="small"
                            title="Gérer les accès payants"
                            onClick={() => setPurchasesBook(book)}
                          >
                            <KeyRound size={15} />
                            Accès
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          className="small"
                          title="Modifier"
                          onClick={() => {
                            setEditing(book)
                            setModalOpen(true)
                          }}
                        >
                          <Pencil size={15} />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          className="small"
                          title="Supprimer"
                          onClick={() => handleDelete(book)}
                        >
                          <Trash2 size={15} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {modalOpen && (
        <BookFormModal
          key={editing?.id ?? 'new-book'}
          open={modalOpen}
          editing={editing}
          allCategories={categories}
          onClose={() => {
            setModalOpen(false)
            setEditing(null)
          }}
          onSaved={handleSaved}
        />
      )}

      {purchasesBook && (
        <BookPurchasesModal
          key={purchasesBook.id}
          book={purchasesBook}
          onClose={() => setPurchasesBook(null)}
          onChanged={() => {
            void reloadBooks()
          }}
        />
      )}
    </>
  )
}
