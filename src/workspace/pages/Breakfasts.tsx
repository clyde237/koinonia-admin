import { MediaImage } from '../MediaLibraryBrowser'
import { downloadText } from '../downloads'
import { useState } from 'react'
import {
  Archive,
  ArrowDownToLine,
  BookOpen,
  ChevronRight,
  Copy,
  HardDrive,
  LayoutGrid,
  List,
  Plus,
  Trash2,
  Video,
  Share2,
} from 'lucide-react'
import {
  deleteAdminBreakfast,
  formatFileSize,
  formatToApi,
  saveAdminBreakfast,
} from '../../lib/breakfasts-client'
import { publishBreakfastOnFacebook } from '../../lib/facebook-client'
import { useWorkspace } from '../context'
import { exportCsv, formatDate, type Breakfast, type PublicationStatus } from '../model'
import {
  Badge,
  Button,
  EmptyState,
  PageHeading,
  SearchField,
  WLink,
  Modal,
} from '../ui'

export function Breakfasts() {
  const {
    breakfasts,
    setData,
    toast,
    log,
    catalogueLoading,
    preview,
    r2Status,
    upsertCatalogueItem,
    removeCatalogueItem,
  } = useWorkspace()
  const [search, setSearch] = useState(''),
    [status, setStatus] = useState('Tous les Breakfasts'),
    [grid, setGrid] = useState(false),
    [deleteTarget, setDeleteTarget] = useState<Breakfast | null>(null),
    [busyId, setBusyId] = useState('')
  const [page, setPage] = useState(1)
  const filtered = breakfasts.filter(
    (b) =>
      (!search ||
        `${b.title} ${b.author} ${b.tags.join(' ')}`
          .toLowerCase()
          .includes(search.toLowerCase())) &&
      (status === 'Tous les Breakfasts' || b.status === status),
  )
  const items = filtered.slice((page - 1) * 8, page * 8)

  async function duplicate(item: Breakfast) {
    if (preview) {
      setData((d) => ({
        ...d,
        breakfasts: [
          {
            ...item,
            id: crypto.randomUUID(),
            title: item.title + ' · copie',
            status: 'Brouillon',
            source: 'local',
          },
          ...d.breakfasts,
        ],
      }))
      log('Brouillon créé', item.title)
      toast('Une copie a été ajoutée aux brouillons locaux.')
      return
    }

    setBusyId(item.id)
    try {
      const { item: created } = await saveAdminBreakfast(undefined, true, {
        title: `${item.title} · copie`,
        summary: item.summary,
        text: item.text,
        prayer: item.prayer,
        author: item.author,
        scriptureRef: item.reference,
        scriptureText: item.scriptureText,
        dailyVerseRef: item.dailyVerseRef,
        dailyVerseRefEn: item.dailyVerseRefEn,
        tags: item.tags,
        format: formatToApi(item.format),
        status: 'draft',
        publishedOn: item.date || null,
        publishTime: item.time || '06:00',
      })
      upsertCatalogueItem(created)
      log('Brouillon dupliqué', created.title)
      toast('Une copie brouillon a été créée.')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Duplication impossible.')
    } finally {
      setBusyId('')
    }
  }

  async function archive(item: Breakfast) {
    if (preview) {
      setData((d) => ({
        ...d,
        breakfasts: d.breakfasts.map((b) =>
          b.id === item.id
            ? { ...b, status: 'Archivé' as PublicationStatus }
            : b,
        ),
      }))
      log('Brouillon archivé', item.title)
      toast('Le brouillon a été archivé en aperçu.')
      return
    }

    setBusyId(item.id)
    try {
      const { item: updated } = await saveAdminBreakfast(item.id, false, {
        title: item.title,
        summary: item.summary,
        text: item.text,
        prayer: item.prayer,
        author: item.author,
        scriptureRef: item.reference,
        scriptureText: item.scriptureText,
        dailyVerseRef: item.dailyVerseRef,
        dailyVerseRefEn: item.dailyVerseRefEn,
        tags: item.tags,
        format: formatToApi(item.format),
        status: 'archived',
        publishedOn: item.date || null,
        publishTime: item.time || '06:00',
      })
      upsertCatalogueItem(updated)
      log('Breakfast archivé', item.title)
      toast('Le Breakfast a été archivé.')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Archivage impossible.')
    } finally {
      setBusyId('')
    }
  }

  async function confirmRemove() {
    if (!deleteTarget) return
    const target = deleteTarget
    if (preview) {
      setData((d) => ({
        ...d,
        breakfasts: d.breakfasts.filter((b) => b.id !== target.id),
      }))
      log('Breakfast supprimé (aperçu)', target.title)
      setDeleteTarget(null)
      toast('Le Breakfast a été supprimé de l’aperçu.')
      return
    }

    setBusyId(target.id)
    try {
      await deleteAdminBreakfast(target.id)
      removeCatalogueItem(target.id)
      log('Breakfast supprimé', target.title)
      setDeleteTarget(null)
      toast('Le Breakfast a été supprimé. Ses fichiers restent dans la médiathèque.')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Suppression impossible.')
      setDeleteTarget(null)
    } finally {
      setBusyId('')
    }
  }

  return (
    <>
      <PageHeading
        title="Breakfasts"
        description="Chaque jour, une Parole à préparer et à partager."
      >
        <Button
          variant="secondary"
          icon={ArrowDownToLine}
          onClick={() =>
            downloadText(
              'breakfasts.csv',
              exportCsv([
                ['Titre', 'Statut', 'Date', 'Format'],
                ...filtered.map((b) => [b.title, b.status, b.date, b.format]),
              ]),
            )
          }
        >
          Exporter
        </Button>
        <WLink to="/breakfasts/nouveau" className="ws-button primary">
          <Plus size={17} />
          Nouveau Breakfast
        </WLink>
      </PageHeading>

      {!preview && r2Status && (
        <div
          className="ws-field-hint"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 14,
          }}
        >
          <HardDrive size={15} />
          {r2Status.configured
            ? `Stockage média : ${formatFileSize(r2Status.totalBytes)} utilisés sur 10 Go (${r2Status.objectCount} fichier(s))`
            : 'Stockage média externe indisponible. Configurez le serveur pour importer des médias.'}
        </div>
      )}

      <div
        className="ws-tabs"
        role="tablist"
        aria-label="Statut des Breakfasts"
      >
        {[
          'Tous les Breakfasts',
          'Publié',
          'Programmé',
          'Brouillon',
          'Archivé',
        ].map((label) => (
          <button
            key={label}
            role="tab"
            aria-selected={status === label}
            onClick={() => {
              setStatus(label)
              setPage(1)
            }}
          >
            {label}
            <span>
              {label === 'Tous les Breakfasts'
                ? breakfasts.length
                : breakfasts.filter((b) => b.status === label).length}
            </span>
          </button>
        ))}
      </div>
      <div className="ws-list-toolbar">
        <SearchField
          value={search}
          onChange={(v) => {
            setSearch(v)
            setPage(1)
          }}
          placeholder="Rechercher un titre, un thème, un auteur…"
        />
        <div className="ws-view-toggle" aria-label="Affichage">
          <button
            aria-label="Afficher en liste"
            aria-pressed={!grid}
            onClick={() => setGrid(false)}
          >
            <List size={19} />
          </button>
          <button
            aria-label="Afficher en grille"
            aria-pressed={grid}
            onClick={() => setGrid(true)}
          >
            <LayoutGrid size={18} />
          </button>
        </div>
      </div>
      {!items.length ? (
        <div className="ws-panel">
          <EmptyState
            title={
              catalogueLoading
                ? 'Chargement du catalogue…'
                : search
                  ? 'Aucun Breakfast ne correspond'
                  : 'Une page à écrire'
            }
            description={
              search
                ? 'Essayez un autre mot ou un autre statut.'
                : 'Créez votre premier Breakfast (texte ou vidéo) et publiez-le directement dans l’application.'
            }
          >
            <WLink to="/breakfasts/nouveau" className="ws-button primary">
              <Plus size={16} />
              Créer un Breakfast
            </WLink>
          </EmptyState>
        </div>
      ) : grid ? (
        <div className="ws-breakfast-grid">
          {items.map((b) => (
            <article className="ws-breakfast-card" key={b.id}>
              <WLink to={'/breakfasts/' + b.id}>
                <MediaImage src={b.image} className="ws-breakfast-photo" />
                <div>
                  <Badge status={b.status} />
                  <h2>{b.title}</h2>
                  <p>
                    {formatDate(b.date)} · {b.author}
                  </p>
                </div>
              </WLink>
              <div className="ws-card-footer">
                <span>
                  {b.format}
                  {b.videoSizeBytes ? ` · ${formatFileSize(b.videoSizeBytes)}` : ''}
                </span>
                <WLink to={'/breakfasts/' + b.id} className="ws-inline-link">
                  Modifier
                  <ChevronRight size={15} />
                </WLink>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="ws-table-wrap">
          <table className="ws-table">
            <thead>
              <tr>
                <th>Breakfast</th>
                <th>Publication</th>
                <th>Formats</th>
                <th>Statut</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((b) => (
                <tr key={b.id}>
                  <td>
                    <WLink className="ws-item-title" to={'/breakfasts/' + b.id}>
                      <MediaImage src={b.image} className="ws-breakfast-photo" />
                      <span>
                        <strong>{b.title}</strong>
                        <small>
                          {b.author} · {b.reference || 'Référence à compléter'}
                          {b.videoSizeBytes ? ` · ${formatFileSize(b.videoSizeBytes)}` : ''}
                        </small>
                      </span>
                    </WLink>
                  </td>
                  <td>
                    <span>{formatDate(b.date, true)}</span>
                    <small>{b.time} · Douala</small>
                  </td>
                  <td>
                    <span className="ws-formats">
                      {b.format.includes('Vidéo') && (
                        <span title="Vidéo">
                          <Video size={16} />
                        </span>
                      )}
                      {b.format !== 'Vidéo' && (
                        <span title="Lecture">
                          <BookOpen size={16} />
                        </span>
                      )}
                    </span>
                  </td>
                  <td>
                    <Badge status={b.status} />
                    {b.pendingVideoJob ? (
                      <small className="ws-fb-inline-status">
                        {b.pendingVideoJob.status === 'failed'
                          ? `Vidéo en erreur : ${b.pendingVideoJob.errorMessage || 'à réimporter'}`
                          : `Vidéo en traitement (${b.pendingVideoJob.progress}%)`}
                      </small>
                    ) : null}
                    {b.facebookPublications?.length ? (
                      <small className="ws-fb-inline-status">
                        {b.facebookPublications.every((p) => p.status === 'published')
                          ? `Facebook ✓ (${b.facebookPublications.length})`
                          : b.facebookPublications.some((p) => p.status === 'failed')
                            ? 'Facebook : échec'
                            : 'Facebook : partiel'}
                      </small>
                    ) : null}
                  </td>
                  <td>
                    <div className="ws-row-actions">
                      {!preview && b.status === 'Publié' && (
                        <button
                          className="ws-icon"
                          disabled={busyId === b.id}
                          title="Diffuser / relancer sur Facebook"
                          aria-label={'Diffuser sur Facebook : ' + b.title}
                          onClick={async () => {
                            setBusyId(b.id)
                            try {
                              const res = await publishBreakfastOnFacebook(b.id, true)
                              upsertCatalogueItem({ ...b, facebookPublications: res.publications })
                              const okCount = res.publications.filter((p) => p.status === 'published').length
                              const failCount = res.publications.filter((p) => p.status === 'failed').length
                              if (okCount && !failCount) {
                                toast(`Diffusé sur Facebook (${okCount} format${okCount > 1 ? 's' : ''}).`)
                              } else if (failCount) {
                                toast('Diffusion Facebook incomplète : consultez Diffusion Facebook.')
                              } else {
                                toast('Aucune publication Facebook créée.')
                              }
                            } catch (err) {
                              toast(err instanceof Error ? err.message : 'Diffusion Facebook impossible.')
                            } finally {
                              setBusyId('')
                            }
                          }}
                        >
                          <Share2 size={16} />
                        </button>
                      )}
                      <button
                        className="ws-icon"
                        disabled={busyId === b.id}
                        aria-label={'Dupliquer ' + b.title}
                        onClick={() => duplicate(b)}
                      >
                        <Copy size={16} />
                      </button>
                      {b.status !== 'Archivé' && (
                        <button
                          className="ws-icon"
                          disabled={busyId === b.id}
                          aria-label={'Archiver ' + b.title}
                          onClick={() => archive(b)}
                        >
                          <Archive size={16} />
                        </button>
                      )}
                      <button
                        className="ws-icon"
                        disabled={busyId === b.id}
                        aria-label={'Supprimer ' + b.title}
                        onClick={() => setDeleteTarget(b)}
                      >
                        <Trash2 size={16} />
                      </button>
                      <WLink to={'/breakfasts/' + b.id} className="ws-icon">
                        <ChevronRight size={17} />
                        <span className="sr-only">Modifier {b.title}</span>
                      </WLink>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="ws-pagination">
        <span>
          {filtered.length} Breakfast{filtered.length > 1 ? 's' : ''} ·{' '}
          {filtered.length ? Math.min((page - 1) * 8 + 1, filtered.length) : 0}–
          {Math.min(page * 8, filtered.length)} affiché(s)
        </span>
        <div>
          <Button
            variant="secondary"
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Précédent
          </Button>
          <span>{page}</span>
          <Button
            variant="secondary"
            disabled={page * 8 >= filtered.length}
            onClick={() => setPage((p) => p + 1)}
          >
            Suivant
          </Button>
        </div>
      </div>
      <Modal
        open={!!deleteTarget}
        onClose={() => !busyId && setDeleteTarget(null)}
        title="Supprimer ce Breakfast ?"
        description={
          deleteTarget
            ? `« ${deleteTarget.title} » sera retiré définitivement (ses médias restent disponibles dans la médiathèque).`
            : ''
        }
      >
        <div className="ws-modal-actions">
          <Button variant="secondary" disabled={!!busyId} onClick={() => setDeleteTarget(null)}>
            Annuler
          </Button>
          <Button variant="danger" disabled={!!busyId} onClick={confirmRemove} icon={Trash2}>
            {busyId ? 'Suppression…' : 'Supprimer définitivement'}
          </Button>
        </div>
      </Modal>
    </>
  )
}
