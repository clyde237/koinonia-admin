import { roleDescriptions, roleLabels } from '../../lib/admin-roles'
import { useEffect, useState } from 'react'
import {
  Bell,
  BookOpen,
  CalendarDays,
  CircleHelp,
  ExternalLink,
  FileText,
  HeartHandshake,
  LockKeyhole,
  RefreshCw,
  Save,
  ShieldCheck,
  UserRound,
  Video,
} from 'lucide-react'
import {
  fetchFacebookAnalytics,
  type FacebookAnalyticsReport,
} from '../../lib/facebook-client'
import { useWorkspace } from '../context'
import { AccountManagement } from '../../components/AccountManagement'
import { formatDate } from '../model'
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  LocalNote,
  PageHeading,
  Panel,
  SearchField,
  SectionLink,
} from '../ui'

export function Team() {
  const { preview } = useWorkspace()
  return (
    <>
      <PageHeading
        title="Équipe & accès"
        description="Créez des accès et affectez les responsables à leurs communautés."
      >
        <Badge status={preview ? 'Aperçu' : 'Connecté'} />
      </PageHeading>
      <div className="ws-role-summary">
        {([
          ['administrator', ShieldCheck],
          ['breakfast_editor', FileText],
          ['community_admin', ShieldCheck],
          ['community_animator', FileText],
        ] as const).map(([role, Icon]) => (
          <div key={role}>
            <Icon size={22} />
            <span><strong>{roleLabels[role]}</strong><small>{roleDescriptions[role]}</small></span>
          </div>
        ))}
      </div>
      <AccountManagement preview={preview} />
    </>
  )
}
export function Settings() {
  const { data, setData, toast, log } = useWorkspace()
  const [tab, setTab] = useState('Général')
  return (
    <>
      <PageHeading
        title="Paramètres"
        description="Les repères communs de votre espace de gestion."
      />
      <div className="ws-settings-layout">
        <aside className="ws-settings-nav">
          {['Général', 'Publications', 'Notifications', 'Services'].map(
            (label) => (
              <button
                key={label}
                className={tab === label ? 'active' : ''}
                onClick={() => setTab(label)}
              >
                {label}
              </button>
            ),
          )}
        </aside>
        <Panel
          title={tab}
          description="Préférences enregistrées sur cet appareil."
        >
          <form
            className="ws-form"
            onSubmit={(e) => {
              e.preventDefault()
              log('Préférences locales enregistrées', tab)
              toast(
                'Les préférences de cet espace ont été enregistrées localement.',
              )
            }}
          >
            {tab === 'Général' && (
              <>
                <label>
                  Nom de la plateforme
                  <input
                    value={data.settings.name}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        settings: { ...d.settings, name: e.target.value },
                      }))
                    }
                    required
                  />
                </label>
                <label>
                  Signature
                  <textarea
                    value={data.settings.description}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        settings: {
                          ...d.settings,
                          description: e.target.value,
                        },
                      }))
                    }
                    rows={3}
                  />
                </label>
                <label>
                  Fuseau horaire
                  <select
                    value={data.settings.timezone}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        settings: { ...d.settings, timezone: e.target.value },
                      }))
                    }
                  >
                    <option value="Africa/Douala">
                      Afrique / Douala · UTC+1
                    </option>
                  </select>
                </label>
              </>
            )}
            {tab === 'Publications' && (
              <>
                <label>
                  Heure habituelle des Breakfasts
                  <input
                    type="time"
                    value={data.settings.time}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        settings: { ...d.settings, time: e.target.value },
                      }))
                    }
                  />
                </label>
                <p className="ws-muted">
                  Ce repère facilite la préparation des prochaines méditations.
                  Chaque brouillon conserve sa date et son heure.
                </p>
              </>
            )}
            {tab === 'Notifications' && (
              <>
                <div className="ws-switch-row">
                  <div>
                    <strong>Retours de préparation</strong>
                    <p>
                      Afficher les confirmations des actions dans cet espace.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-label="Retours de préparation"
                    checked={data.settings.notifications}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        settings: {
                          ...d.settings,
                          notifications: e.target.checked,
                        },
                      }))
                    }
                  />
                </div>
                <p className="ws-muted">
                  Les notifications envoyées aux membres se préparent dans leur
                  rubrique dédiée.
                </p>
              </>
            )}
            {tab === 'Services' && (
              <>
                <div className="ws-service-row">
                  <span>
                    <BookOpen size={20} />
                    Catalogue Breakfast & Bible
                  </span>
                  <Badge status="Consultation" />
                </div>
                <div className="ws-service-row">
                  <span>
                    <ShieldCheck size={20} />
                    Comptes administratifs
                  </span>
                  <Badge status="Session indépendante" />
                </div>
                <div className="ws-service-row">
                  <span>
                    <ExternalLink size={20} />
                    Facebook
                  </span>
                  <Badge status="À connecter" />
                </div>
                <div className="ws-service-row">
                  <span>
                    <Bell size={20} />
                    Envoi des notifications
                  </span>
                  <Badge status="À raccorder" />
                </div>
              </>
            )}
            <LocalNote />
            <Button type="submit" icon={Save}>
              Enregistrer les préférences
            </Button>
          </form>
        </Panel>
      </div>
    </>
  )
}
export function Profile() {
  const { user, preview } = useWorkspace()
  return (
    <>
      <PageHeading
        title="Mon compte"
        description="Votre accès personnel à l’administration Koinonia."
      />
      <div className="ws-profile-layout">
        <Panel>
          <div className="ws-profile-identity">
            <Avatar name={user.name} />
            <h2>{user.name}</h2>
            <p>{user.email}</p>
            <Badge
              status={
                user.role === 'owner'
                  ? 'Responsable de la plateforme'
                  : user.role === 'administrator'
                    ? 'Administrateur'
                    : 'Éditeur Breakfast'
              }
            />
          </div>
        </Panel>
        <Panel title="Votre espace de confiance">
          <div className="ws-service-row">
            <span>
              <LockKeyhole size={20} />
              Compte administratif indépendant
            </span>
            <Badge status={preview ? 'Aperçu' : 'Actif'} />
          </div>
          <p className="ws-muted">
            Ce compte possède son propre mot de passe et ses sessions
            d’administration. L’accès à l’application mobile est géré
            séparément.
          </p>
          <h3>Autorisations</h3>
          <ul className="ws-permission-list">
            <li>Préparer des Breakfasts</li>
            <li>Organiser le calendrier de publication</li>
            {user.permissions.includes('admins:manage') && (
              <li>Créer et gérer les accès de l’équipe</li>
            )}
          </ul>
          <LocalNote>
            La modification du profil et la gestion avancée des sessions
            personnelles seront proposées avec le module Compte.
          </LocalNote>
        </Panel>
      </div>
    </>
  )
}
export function Activity() {
  const { data } = useWorkspace(),
    [search, setSearch] = useState('')
  const rows = data.logs.filter((l) =>
    `${l.action} ${l.subject}`.toLowerCase().includes(search.toLowerCase()),
  )
  return (
    <>
      <PageHeading
        title="Journal d’activité"
        description="Retrouver le fil des préparations de cet espace."
      />
      <div className="ws-list-toolbar">
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Rechercher une action ou un contenu…"
        />
        <span className="ws-muted">{rows.length} action(s) locale(s)</span>
      </div>
      <Panel>
        {rows.length ? (
          <ol className="ws-timeline ws-full-timeline">
            {rows.map((log) => (
              <li key={log.id}>
                <span />
                <div>
                  <strong>{log.action}</strong>
                  <p>{log.subject}</p>
                  <small>
                    {formatDate(log.date, true)} ·{' '}
                    {new Date(log.date).toLocaleTimeString('fr-FR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </small>
                </div>
                <Badge status="Local" />
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState
            title="Vos prochaines actions s’inscriront ici"
            description="Le journal conserve les préparations de cet appareil, sans prétendre remplacer un journal d’audit serveur."
          />
        )}
      </Panel>
    </>
  )
}
function daysAgoIso(days: number): string {
  const d = new Date(Date.now() - days * 86_400_000)
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Douala' }).format(d)
}

export function Statistics() {
  const { breakfasts, data, preview } = useWorkspace()
  const [tab, setTab] = useState<'overview' | 'pages'>('overview')
  const [rangeDays, setRangeDays] = useState<'7' | '30' | '90'>('30')
  const [analytics, setAnalytics] = useState<FacebookAnalyticsReport | null>(null)
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  const [analyticsError, setAnalyticsError] = useState('')
  const [reloadNonce, setReloadNonce] = useState(0)

  useEffect(() => {
    if (preview || tab !== 'pages') return
    const controller = new AbortController()
    const fromDate = daysAgoIso(Number(rangeDays) - 1)
    const toDate = daysAgoIso(0)
    Promise.resolve()
      .then(() => {
        if (!controller.signal.aborted) {
          setAnalyticsLoading(true)
          setAnalyticsError('')
        }
        return fetchFacebookAnalytics({ fromDate, toDate }, controller.signal)
      })
      .then((report) => {
        setAnalytics(report)
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        setAnalyticsError(err instanceof Error ? err.message : 'Impossible de charger les statistiques Facebook.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setAnalyticsLoading(false)
      })
    return () => controller.abort()
  }, [preview, tab, rangeDays, reloadNonce])

  const dates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - 6 + i)
    return d
  })
  const values = dates.map(
    (d) =>
      breakfasts.filter(
        (b) =>
          b.status === 'Publié' &&
          b.date ===
            new Intl.DateTimeFormat('sv-SE', {
              timeZone: 'Africa/Douala',
            }).format(d),
      ).length,
  )
  const max = Math.max(...values, 1)
  const total = breakfasts.filter((b) => b.status === 'Publié').length

  const mediaViewSeries = analytics?.metrics.page_media_view?.values ?? []
  const maxMediaViews = Math.max(...mediaViewSeries.map((v) => v.value), 1)

  return (
    <>
      <PageHeading
        title="Statistiques"
        description="Suivez les contenus Koinonia et les performances de la page Facebook connectée à Zernio."
      >
        <Badge
          status={
            preview
              ? 'Données de démonstration'
              : tab === 'pages'
                ? (analytics?.connected ? 'Connecté' : 'Zernio')
                : 'Catalogue & espace connecté'
          }
        />
      </PageHeading>

      <div className="ws-tabs" role="tablist" aria-label="Vues statistiques">
        <button
          role="tab"
          aria-selected={tab === 'overview'}
          onClick={() => setTab('overview')}
        >
          Vue d’ensemble
        </button>
        <button
          role="tab"
          aria-selected={tab === 'pages'}
          onClick={() => setTab('pages')}
        >
          Analyse des pages
        </button>
      </div>

      {tab === 'overview' ? (
        <>
          <div className="ws-metrics stats">
            {[
              ['Publications disponibles', total],
              [
                'Préparations en cours',
                data.breakfasts.filter((b) => b.status !== 'Publié').length,
              ],
              ['Fiches membres locales', data.members.length],
              ['Espaces communautaires', data.communities.length],
            ].map(([label, value]) => (
              <section className="ws-metric" key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
                <p>{preview ? 'Exemple de données' : 'Comptage dans cet espace'}</p>
              </section>
            ))}
          </div>
          <div className="ws-chart-layout">
            <Panel
              title="Rythme des publications"
              description="Nombre de Breakfasts publiés dans les sept derniers jours."
            >
              <div
                className="ws-bars"
                role="img"
                aria-label={dates
                  .map(
                    (d, i) =>
                      `${d.toLocaleDateString('fr-FR')}: ${values[i]} publication`,
                  )
                  .join(', ')}
              >
                {dates.map((d, i) => (
                  <div key={d.toISOString()}>
                    <span>{values[i]}</span>
                    <div>
                      <i
                        style={{
                          height: `${Math.max(3, (values[i] / max) * 100)}%`,
                        }}
                      />
                    </div>
                    <small>
                      {d.toLocaleDateString('fr-FR', { weekday: 'short' })}
                    </small>
                  </div>
                ))}
              </div>
            </Panel>
            <Panel
              title="Répartition des formats"
              description="Les différentes façons de recevoir la Parole."
            >
              {['Vidéo + lecture', 'Vidéo', 'Lecture'].map((format) => {
                const count = breakfasts.filter((b) => b.format === format).length
                return (
                  <div className="ws-format-stat" key={format}>
                    <div>
                      <strong>{format}</strong>
                      <span>{count}</span>
                    </div>
                    <progress value={count} max={Math.max(1, breakfasts.length)} />
                  </div>
                )
              })}
              <LocalNote>
                Consultez l’onglet « Analyse des pages » pour suivre la portée, les vues et l’engagement Facebook via Zernio.
              </LocalNote>
            </Panel>
          </div>
        </>
      ) : preview ? (
        <Panel
          title="Analyse des pages Facebook"
          description="Indicateurs collectés depuis votre page Facebook connectée à Zernio."
        >
          <EmptyState
            title="Analyse en direct disponible en espace connecté"
            description="Connectez-vous à l’administration réelle avec ZERNIO_API_KEY configuré pour consulter les vues, la portée, les abonnés et les publications Facebook."
          />
        </Panel>
      ) : (
        <>
          <div className="ws-list-toolbar">
            <div className="ws-inline-fields">
              <label className="ws-field-label" style={{ minWidth: 190 }}>
                Période d’analyse
                <select
                  value={rangeDays}
                  onChange={(e) => setRangeDays(e.target.value as '7' | '30' | '90')}
                >
                  <option value="7">7 derniers jours</option>
                  <option value="30">30 derniers jours</option>
                  <option value="90">89 derniers jours</option>
                </select>
              </label>
            </div>
            <Button
              variant="secondary"
              icon={RefreshCw}
              disabled={analyticsLoading}
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              {analyticsLoading ? 'Chargement…' : 'Actualiser'}
            </Button>
          </div>

          {analyticsError ? (
            <Panel title="Analyse des pages Facebook">
              <p className="ws-inline-alert" role="alert">{analyticsError}</p>
            </Panel>
          ) : analyticsLoading && !analytics ? (
            <Panel title="Analyse des pages Facebook">
              <p className="ws-muted" role="status">Récupération des statistiques Facebook depuis Zernio…</p>
            </Panel>
          ) : analytics && !analytics.analyticsAvailable ? (
            <Panel
              title={analytics.page?.name ? `Page : ${analytics.page.name}` : 'Analyse des pages Facebook'}
              description={`Période : ${formatDate(analytics.dateRange.from, true)} – ${formatDate(analytics.dateRange.to, true)}`}
            >
              <EmptyState
                title={
                  analytics.unavailableReason === 'not_configured'
                    ? 'Zernio non configuré'
                    : analytics.unavailableReason === 'no_account'
                      ? 'Aucune page Facebook connectée'
                      : analytics.unavailableReason === 'addon_required'
                        ? 'Module Analytics Zernio requis'
                        : 'Analyse de page indisponible'
                }
                description={analytics.message || 'Vérifiez la configuration Zernio dans koinonia-api/.env.'}
              >
                <SectionLink to="/diffusion">Ouvrir Diffusion Facebook</SectionLink>
              </EmptyState>
            </Panel>
          ) : analytics ? (
            <>
              <div className="ws-summary-strip">
                <span className="ws-facebook-mark">f</span>
                <div>
                  <strong>
                    {analytics.page?.name || analytics.account?.displayName || analytics.account?.username || 'Page Facebook'}
                  </strong>
                  <p>
                    Du {formatDate(analytics.dateRange.from, true)} au {formatDate(analytics.dateRange.to, true)}
                    {analytics.page?.category ? ` · ${analytics.page.category}` : ''}
                  </p>
                </div>
                <Badge status="Connecté" />
              </div>

              <div className="ws-metrics stats">
                {[
                  ['Vues média', analytics.kpis.mediaViews.toLocaleString('fr-FR'), 'Impressions médias'],
                  ['Portée unique', analytics.kpis.uniqueReach.toLocaleString('fr-FR'), 'Personnes atteintes'],
                  ['Interactions', analytics.kpis.postEngagements.toLocaleString('fr-FR'), 'Réactions, commentaires, partages'],
                  ['Vues vidéo', analytics.kpis.videoViews.toLocaleString('fr-FR'), 'Lectures vidéos'],
                  [
                    'Abonnés',
                    analytics.kpis.followers.toLocaleString('fr-FR'),
                    `+${analytics.kpis.followersGained} / -${analytics.kpis.followersLost} sur la période`,
                  ],
                  ['Vues de la page', analytics.kpis.pageViews.toLocaleString('fr-FR'), 'Visites sur la page'],
                ].map(([label, value, hint]) => (
                  <section className="ws-metric" key={String(label)}>
                    <span>{label}</span>
                    <strong>{value}</strong>
                    <p>{hint}</p>
                  </section>
                ))}
              </div>

              <div className="ws-chart-layout">
                <Panel
                  title="Vues média quotidiennes"
                  description="Évolution journalière sur la période sélectionnée."
                >
                  {mediaViewSeries.length ? (
                    <div className="ws-bars" role="img" aria-label="Vues média quotidiennes Facebook">
                      {mediaViewSeries.slice(-14).map((point) => (
                        <div key={point.date}>
                          <span>{point.value}</span>
                          <div>
                            <i
                              style={{
                                height: `${Math.max(3, (point.value / maxMediaViews) * 100)}%`,
                              }}
                            />
                          </div>
                          <small>{point.date.slice(5)}</small>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title="Aucune série journalière disponible"
                      description="Les données quotidiennes apparaîtront dès les premières impressions mesurées par Meta."
                    />
                  )}
                </Panel>

                <Panel
                  title="Audience & répartition"
                  description="Principaux pays et villes des abonnés Facebook."
                >
                  {analytics.demographics.countries.length ? (
                    analytics.demographics.countries.slice(0, 6).map((c) => (
                      <div className="ws-format-stat" key={c.dimension}>
                        <div>
                          <strong>{c.dimension}</strong>
                          <span>{c.value.toLocaleString('fr-FR')}</span>
                        </div>
                        <progress
                          value={c.value}
                          max={Math.max(1, analytics.demographics.countries[0]?.value ?? 1)}
                        />
                      </div>
                    ))
                  ) : (
                    <p className="ws-muted">
                      Meta publie la répartition géographique à partir d’environ 100 abonnés sur la page.
                    </p>
                  )}
                </Panel>
              </div>

              <Panel
                title="Publications Facebook récentes"
                description="Performances détaillées des publications mesurées par Zernio."
              >
                {analytics.posts.length ? (
                  <div className="ws-table-wrap">
                    <table className="ws-table">
                      <thead>
                        <tr>
                          <th>Publication</th>
                          <th>Vues / Imp.</th>
                          <th>Portée</th>
                          <th>Réactions</th>
                          <th>Partages</th>
                          <th>Lien</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analytics.posts.map((post) => (
                          <tr key={post.id}>
                            <td>
                              <strong>{post.content ? post.content.slice(0, 72) : 'Publication Facebook'}</strong>
                              <small style={{ display: 'block' }}>
                                {post.publishedAt ? formatDate(post.publishedAt.slice(0, 10), true) : 'Date inconnue'} · {post.mediaType}
                              </small>
                            </td>
                            <td>{Math.max(post.impressions, post.views).toLocaleString('fr-FR')}</td>
                            <td>{post.reach.toLocaleString('fr-FR')}</td>
                            <td>{post.likes.toLocaleString('fr-FR')} · {post.comments} comm.</td>
                            <td>{post.shares.toLocaleString('fr-FR')}</td>
                            <td>
                              {post.platformPostUrl ? (
                                <a
                                  href={post.platformPostUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="ws-inline-link"
                                >
                                  Ouvrir <ExternalLink size={14} />
                                </a>
                              ) : (
                                <span className="ws-muted">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState
                    title="Aucune publication analysée sur la période"
                    description="Dès qu’une publication Facebook est diffusée sur la période, ses performances apparaîtront ici."
                  />
                )}
              </Panel>
            </>
          ) : null}
        </>
      )}
    </>
  )
}
export function Help() {
  return (
    <>
      <PageHeading
        title="Centre d’aide"
        description="Les repères pour prendre soin de votre espace Koinonia."
      />
      <div className="ws-help-grid">
        {[
          {
            icon: BookOpen,
            title: 'Préparer un Breakfast',
            text: 'Rédigez votre méditation, choisissez sa couverture et ajoutez sa référence biblique.',
            link: '/breakfasts/nouveau',
            action: 'Commencer une rédaction',
          },
          {
            icon: CalendarDays,
            title: 'Organiser les publications',
            text: 'Retrouvez les dates préparées dans le calendrier et gardez une vue sur les jours à venir.',
            link: '/programmation',
            action: 'Consulter le calendrier',
          },
          {
            icon: ShieldCheck,
            title: 'Les accès de l’équipe',
            text: 'Les administrateurs créent les comptes. Les éditeurs préparent les Breakfasts et leur programmation.',
            link: '/equipe',
            action: 'Voir l’équipe',
          },
        ].map((item) => (
          <Panel key={item.title}>
            <span className="ws-task-icon mint">
              <item.icon size={23} />
            </span>
            <h2>{item.title}</h2>
            <p className="ws-muted">{item.text}</p>
            <SectionLink to={item.link}>{item.action}</SectionLink>
          </Panel>
        ))}
      </div>
      <Panel title="Questions fréquentes">
        <div className="ws-faq">
          {[
            [
              'Mes modifications sont-elles déjà visibles dans l’app ?',
              'Les préparations de contenu restent sur cet appareil. La publication et les opérations communautaires seront raccordées aux services métier. Les créations de comptes administratifs, après connexion, utilisent déjà le service central.',
            ],
            [
              'Comment conserver une rédaction ?',
              'Utilisez « Enregistrer le brouillon ». Le contenu reste disponible dans ce navigateur après rechargement. Exportez les informations utiles avant de vider les données du navigateur.',
            ],
            [
              'Le compte admin est-il celui de l’app ?',
              'Les deux espaces sont indépendants : même adresse possible, mais mots de passe et sessions distincts.',
            ],
            [
              'À quoi sert le mode aperçu ?',
              'Il présente les écrans avec des exemples. Les données de démonstration sont séparées de votre espace connecté.',
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </Panel>
    </>
  )
}

export function Roadmap() {
  return (
    <>
      <PageHeading
        title="Modules à venir"
        description="Les prochaines possibilités, au rythme du projet."
      />
      <Panel
        title="Les fondations sont posées"
        description="Ces modules figurent au cadrage comme évolutions après le lancement."
      >
        <div className="ws-roadmap-list">
          {[
            {
              icon: BookOpen,
              title: 'Cantiques',
              text: 'Paroles, classement et recherche des chants.',
            },
            {
              icon: FileText,
              title: 'Bibliothèque',
              text: 'Ressources de lecture et documents spirituels.',
            },
            {
              icon: HeartHandshake,
              title: 'Boutique & paiements',
              text: 'Catalogue, commandes et suivi des contributions.',
            },
            {
              icon: UserRound,
              title: 'Inscriptions aux événements',
              text: 'Participants, confirmations et listes de présence.',
            },
            {
              icon: Video,
              title: 'Médias dans les conversations',
              text: 'Pièces jointes et partage de contenus dans les communautés.',
            },
            {
              icon: CircleHelp,
              title: 'Recherche transversale & assistance',
              text: 'Retrouver les ressources et faciliter les parcours.',
            },
          ].map((item) => (
            <div key={item.title}>
              <span className="ws-task-icon mint">
                <item.icon size={21} />
              </span>
              <div>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </div>
              <Badge status="Après le lancement" />
            </div>
          ))}
        </div>
      </Panel>
    </>
  )
}
