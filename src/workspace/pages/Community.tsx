import { downloadText } from '../downloads'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowDownToLine,
  Ban,
  Check,
  CheckCircle2,
  HeartHandshake,
  ImagePlus,
  Lock,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  Smile,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import {
  addMemberToCommunity,
  COMMUNITY_CATEGORIES,
  COMMUNITY_COLOR_TOKENS,
  COMMUNITY_COLORS,
  communityColorTokens,
  createAdminCommunity,
  decideMembership,
  deleteAdminCommunity,
  deleteCommunityMessage,
  fetchAssignableCommunityAdmins,
  fetchCommunityMessages,
  postCommunityMessage,
  removeMemberFromCommunity,
  updateAdminCommunity,
  updateCommunityMember,
  updatePlatformMemberStatus,
  type AdminCommunity,
  type AssignableAdmin,
  type CommunityMember,
  type CommunityMessage,
  type MembershipStatus,
  type PlatformMember,
} from '../../lib/communities-client'
import { importLibraryMedia } from '../../lib/media-library-client'
import { MediaLibraryBrowser } from '../MediaLibraryBrowser'
import { useWorkspace } from '../context'
import { dayISO, exportCsv, formatDate, type Community, type Member } from '../model'
import {
  Avatar,
  Badge,
  Button,
  EmptyState,
  LocalNote,
  Modal,
  PageHeading,
  Panel,
  SearchField,
} from '../ui'

const membershipStatusLabel: Record<MembershipStatus, string> = {
  pending: 'En attente',
  member: 'Acceptée',
  rejected: 'Refusée',
  suspended: 'Suspendu',
}

export function Members() {
  const {
    preview,
    data,
    setData,
    platformMembers,
    communitiesLoading,
    setPlatformMemberStatusLocal,
    reloadCommunities,
    toast,
    log,
  } = useWorkspace()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('Tous')
  const [selectedLocal, setSelectedLocal] = useState<Member | null>(null)
  const [openLocal, setOpenLocal] = useState(false)
  const [selectedMember, setSelectedMember] = useState<PlatformMember | null>(null)
  const [busy, setBusy] = useState(false)

  if (preview) {
    const localMembers = data.members.filter(
      (m) =>
        `${m.name} ${m.email} ${m.country}`.toLowerCase().includes(search.toLowerCase()) &&
        (filter === 'Tous' || m.status === filter),
    )
    function saveLocal(e: FormEvent<HTMLFormElement>) {
      e.preventDefault()
      const f = new FormData(e.currentTarget)
      const item: Member = {
        id: selectedLocal?.id ?? crypto.randomUUID(),
        name: String(f.get('name')).trim(),
        email: String(f.get('email')).trim(),
        country: String(f.get('country')),
        joined: selectedLocal?.joined ?? dayISO(),
        status: selectedLocal?.status ?? 'Actif',
        groups: selectedLocal?.groups ?? [],
      }
      setData((d) => ({ ...d, members: [item, ...d.members.filter((m) => m.id !== item.id)] }))
      log('Fiche locale enregistrée', item.name)
      setOpenLocal(false)
      toast('La fiche est enregistrée en mode aperçu.')
    }
    return (
      <>
        <PageHeading title="Membres (aperçu)" description="Aperçu local des fiches membres.">
          <Button icon={Plus} onClick={() => { setSelectedLocal(null); setOpenLocal(true) }}>
            Préparer une fiche
          </Button>
        </PageHeading>
        <LocalNote>Mode aperçu : connectez-vous pour gérer les membres enregistrés.</LocalNote>
        <div className="ws-table-wrap">
          <table className="ws-table">
            <thead>
              <tr><th>Membre</th><th>Pays</th><th>Inscription</th><th>Statut</th></tr>
            </thead>
            <tbody>
              {localMembers.map((m, i) => (
                <tr key={m.id} onClick={() => { setSelectedLocal(m); setOpenLocal(true) }}>
                  <td><Avatar name={m.name} index={i} /> <strong>{m.name}</strong></td>
                  <td>{m.country}</td>
                  <td>{formatDate(m.joined)}</td>
                  <td><Badge status={m.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Modal open={openLocal} onClose={() => setOpenLocal(false)} title="Fiche aperçu">
          <form className="ws-form" onSubmit={saveLocal}>
            <label>Nom<input name="name" defaultValue={selectedLocal?.name} required minLength={2} /></label>
            <label>E-mail<input name="email" type="email" defaultValue={selectedLocal?.email} required /></label>
            <label>Pays<input name="country" defaultValue={selectedLocal?.country ?? 'Cameroun'} required /></label>
            <div className="ws-modal-actions">
              <Button variant="secondary" onClick={() => setOpenLocal(false)}>Annuler</Button>
              <Button type="submit">Enregistrer</Button>
            </div>
          </form>
        </Modal>
      </>
    )
  }

  const members = platformMembers.filter((m) => {
    const q = search.trim().toLowerCase()
    const matchText =
      !q ||
      `${m.displayName} ${m.email} ${m.country} ${m.city} ${m.church}`.toLowerCase().includes(q)
    const statusFr = m.status === 'active' ? 'Actif' : 'Suspendu'
    return matchText && (filter === 'Tous' || filter === statusFr)
  })

  async function togglePlatformSuspension(member: PlatformMember) {
    if (busy) return
    const nextStatus = member.status === 'active' ? 'suspended' : 'active'
    setBusy(true)
    try {
      await updatePlatformMemberStatus(member.userId, nextStatus)
      setPlatformMemberStatusLocal(member.userId, nextStatus)
      setSelectedMember((cur) => (cur ? { ...cur, status: nextStatus } : null))
      log(nextStatus === 'suspended' ? 'Membre suspendu' : 'Membre réactivé', member.displayName)
      toast(
        nextStatus === 'suspended'
          ? `« ${member.displayName} » a été suspendu : ses communautés sont masquées.`
          : `« ${member.displayName} » a été réactivé.`,
      )
      reloadCommunities()
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action impossible.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeading title="Membres" description="Comptes membres enregistrés dans l’application.">
        <Button
          variant="secondary"
          icon={ArrowDownToLine}
          onClick={() =>
            downloadText(
              'membres-koinonia.csv',
              exportCsv([
                ['Nom', 'E-mail', 'Pays', 'Ville', 'Église', 'Statut', 'Communautés'],
                ...members.map((m) => [
                  m.displayName,
                  m.email,
                  m.country,
                  m.city,
                  m.noChurch ? 'Aucune' : m.church,
                  m.status === 'active' ? 'Actif' : 'Suspendu',
                  m.communities.filter((c) => c.status === 'member').map((c) => c.communityName).join(', '),
                ]),
              ]),
            )
          }
        >
          Exporter
        </Button>
      </PageHeading>
      <div className="ws-list-toolbar">
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Rechercher un nom, un e-mail, un pays, une assemblée…"
        />
        <select
          className="ws-select"
          aria-label="Statut des membres"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option>Tous</option>
          <option>Actif</option>
          <option>Suspendu</option>
        </select>
      </div>
      <div className="ws-table-wrap">
        <table className="ws-table">
          <thead>
            <tr>
              <th>Membre</th>
              <th>Localisation</th>
              <th>Communautés</th>
              <th>Inscription</th>
              <th>Statut</th>
              <th>
                <span className="sr-only">Détails</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {members.map((m, i) => {
              const activeCount = m.communities.filter((c) => c.status === 'member').length
              return (
                <tr key={m.userId}>
                  <td>
                    <button className="ws-person-button" onClick={() => setSelectedMember(m)}>
                      <Avatar name={m.displayName} index={i} />
                      <span>
                        <strong>{m.displayName}</strong>
                        <small>{m.email || 'E-mail non renseigné'}</small>
                      </span>
                    </button>
                  </td>
                  <td>
                    <span>{m.country || '—'}</span>
                    <small>{[m.city, m.noChurch ? 'Sans église' : m.church].filter(Boolean).join(' · ')}</small>
                  </td>
                  <td>{activeCount} active(s)</td>
                  <td>{formatDate(m.joinedAt)}</td>
                  <td>
                    <Badge status={m.status === 'active' ? 'Actif' : 'Suspendu'} />
                  </td>
                  <td>
                    <Button variant="secondary" onClick={() => setSelectedMember(m)}>
                      Gérer
                    </Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!members.length && (
          <EmptyState
            title={communitiesLoading ? 'Chargement des membres…' : 'Aucun membre à afficher'}
            description="Les membres qui créent leur compte sur l’application apparaîtront ici."
          />
        )}
      </div>

      <Modal
        open={!!selectedMember}
        onClose={() => !busy && setSelectedMember(null)}
        title={selectedMember?.displayName || 'Fiche membre'}
        description={selectedMember?.email || 'Détails du profil membre'}
      >
        {selectedMember && (
          <div className="ws-form">
            <div>
              <Badge status={selectedMember.status === 'active' ? 'Actif' : 'Suspendu'} />
            </div>
            <p className="ws-field-hint">
              Téléphone : {selectedMember.phone || '—'} · Pays : {selectedMember.country || '—'} · Ville : {selectedMember.city || '—'}
            </p>
            <p className="ws-field-hint">
              Assemblée : {selectedMember.noChurch ? 'Aucune' : selectedMember.church || '—'}
            </p>
            <div>
              <strong>Appartenances aux communautés ({selectedMember.communities.length})</strong>
              {selectedMember.communities.length ? (
                <ul style={{ marginTop: 8, paddingLeft: 18, display: 'grid', gap: 6 }}>
                  {selectedMember.communities.map((c) => (
                    <li key={c.communityId}>
                      <b>{c.communityName}</b> · {membershipStatusLabel[c.status]}
                      {c.role === 'moderator' ? ' (Animateur)' : ''}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="ws-field-hint">Aucune communauté rejointe ou demandée.</p>
              )}
            </div>
            <div className="ws-modal-actions">
              <Button variant="secondary" disabled={busy} onClick={() => setSelectedMember(null)}>
                Fermer
              </Button>
              <Button
                variant={selectedMember.status === 'active' ? 'danger' : 'primary'}
                icon={selectedMember.status === 'active' ? Ban : UserCheck}
                disabled={busy}
                onClick={() => togglePlatformSuspension(selectedMember)}
              >
                {selectedMember.status === 'active'
                  ? 'Suspendre le membre'
                  : 'Réactiver le membre'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}

function CommunityFormModal({
  open,
  editing,
  assignableAdmins,
  canManageAll,
  onClose,
  onSaved,
}: {
  open: boolean
  editing: AdminCommunity | null
  assignableAdmins: AssignableAdmin[]
  canManageAll: boolean
  onClose: () => void
  onSaved: (item: AdminCommunity, isNew: boolean) => void
}) {
  const [name, setName] = useState(editing?.name ?? '')
  const [description, setDescription] = useState(editing?.description ?? '')
  const [category, setCategory] = useState<string>(editing?.category ?? COMMUNITY_CATEGORIES[0])
  const [color, setColor] = useState<string>(editing?.color ?? 'mint')
  const [photoKey, setPhotoKey] = useState<string | null | undefined>(undefined)
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState(editing?.photoUrl ?? '')
  const [photoUploading, setPhotoUploading] = useState(false)
  const [libraryOpen, setLibraryOpen] = useState(false)
  const photoInputRef = useRef<HTMLInputElement>(null)
  const [readOnly, setReadOnly] = useState(editing?.readOnly ?? false)
  const [assignedIds, setAssignedIds] = useState<string[]>(
    editing?.assignedAdmins.map((a) => a.id) ?? [],
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const colorTokens = communityColorTokens(color)
  const isCustomHex = /^#[0-9a-fA-F]{6}$/.test(color)

  function toggleAdmin(id: string) {
    setAssignedIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  }

  async function handlePhotoUpload(file: File | undefined) {
    if (!file || photoUploading) return
    setError('')
    setPhotoUploading(true)
    try {
      const { item } = await importLibraryMedia(file, 'image')
      setPhotoKey(item.key)
      setPhotoPreviewUrl(item.url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’importer la photo de profil.')
    } finally {
      setPhotoUploading(false)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (saving || photoUploading) return
    setError('')
    setSaving(true)
    try {
      const payload = {
        name,
        description,
        category,
        color,
        ...(photoKey !== undefined ? { photo: photoKey } : {}),
        readOnly,
        ...(canManageAll ? { assignedAdminIds: assignedIds } : {}),
      }
      const saved = editing
        ? await updateAdminCommunity(editing.id, payload)
        : await createAdminCommunity(payload)
      onSaved(saved, !editing)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enregistrement impossible.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !saving && !photoUploading && onClose()}
      title={editing ? 'Modifier la communauté' : 'Nouvelle communauté'}
      description="Définissez l’identité visuelle (photo facultative, couleur), le thème et les règles de la communauté."
    >
      <form className="ws-form" onSubmit={submit}>
        {error && (
          <p className="ws-inline-alert" role="alert">
            {error}
          </p>
        )}

        <div>
          <strong style={{ display: 'block', marginBottom: 8 }}>
            Photo de profil (facultative)
          </strong>
          <div className="ws-community-photo-row">
            <div
              className="ws-community-avatar-preview"
              style={{ background: colorTokens.bg, color: colorTokens.accent }}
            >
              {photoPreviewUrl ? (
                <img src={photoPreviewUrl} alt="Aperçu photo de la communauté" />
              ) : (
                <HeartHandshake size={26} strokeWidth={1.6} />
              )}
            </div>
            <div className="ws-community-photo-actions">
              <input
                ref={photoInputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp"
                hidden
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0]
                  e.currentTarget.value = ''
                  void handlePhotoUpload(file)
                }}
              />
              <Button
                variant="secondary"
                icon={Upload}
                disabled={saving || photoUploading}
                onClick={() => photoInputRef.current?.click()}
              >
                {photoUploading
                  ? 'Envoi…'
                  : photoPreviewUrl
                    ? 'Remplacer'
                    : 'Importer une photo'}
              </Button>
              <Button
                variant="secondary"
                icon={ImagePlus}
                disabled={saving || photoUploading}
                onClick={() => setLibraryOpen(true)}
              >
                Médiathèque
              </Button>
              {photoPreviewUrl && (
                <Button
                  variant="ghost"
                  disabled={saving || photoUploading}
                  onClick={() => {
                    setPhotoKey(null)
                    setPhotoPreviewUrl('')
                  }}
                >
                  Retirer
                </Button>
              )}
            </div>
          </div>
        </div>

        <label>
          Nom de la communauté
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={3}
            maxLength={120}
            placeholder="Ex. Veilleurs du matin…"
          />
        </label>
        <label>
          Description
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={1000}
            placeholder="Présentez l’objectif spirituel et les horaires de cette communauté."
            required
          />
        </label>
        <label>
          Thématique
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {COMMUNITY_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>

        <div>
          <strong style={{ display: 'block', marginBottom: 6 }}>
            Couleur visuelle · <span style={{ fontWeight: 400 }}>{colorTokens.label}</span>
          </strong>
          <div
            className="ws-color-circles"
            role="radiogroup"
            aria-label="Couleur de la communauté"
          >
            {COMMUNITY_COLORS.map((preset) => {
              const tokens = COMMUNITY_COLOR_TOKENS[preset]
              const selected = color === preset
              return (
                <button
                  key={preset}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={tokens.label}
                  title={tokens.label}
                  className={`ws-color-circle ${selected ? 'is-selected' : ''}`}
                  style={{ backgroundColor: tokens.swatch }}
                  onClick={() => setColor(preset)}
                >
                  {selected && <Check size={16} strokeWidth={2.5} aria-hidden="true" />}
                </button>
              )
            })}
            <label
              className={`ws-color-circle ws-color-custom-wrap ${isCustomHex ? 'is-selected' : ''}`}
              title="Choisir une couleur personnalisée"
              aria-label="Choisir une couleur personnalisée"
              style={isCustomHex ? { background: color } : undefined}
            >
              {isCustomHex ? (
                <Check size={16} strokeWidth={2.5} aria-hidden="true" />
              ) : (
                <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
              )}
              <input
                type="color"
                aria-label="Couleur hexadécimale personnalisée"
                value={isCustomHex ? color : '#3B6BA5'}
                onChange={(e) => setColor(e.target.value.toUpperCase())}
              />
            </label>
          </div>
        </div>
        <label style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <input
            type="checkbox"
            checked={readOnly}
            onChange={(e) => setReadOnly(e.target.checked)}
            style={{ width: 18, height: 18 }}
          />
          <span>Mode lecture seule (seuls les responsables et animateurs peuvent écrire)</span>
        </label>
        {canManageAll && (
          <div>
            <strong style={{ display: 'block', marginBottom: 6 }}>Responsables affectés</strong>
            {assignableAdmins.length ? (
              <div style={{ display: 'grid', gap: 6, maxHeight: 160, overflowY: 'auto' }}>
                {assignableAdmins.map((admin) => (
                  <label
                    key={admin.id}
                    style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 8, fontWeight: 400 }}
                  >
                    <input
                      type="checkbox"
                      checked={assignedIds.includes(admin.id)}
                      onChange={() => toggleAdmin(admin.id)}
                      style={{ width: 16, height: 16 }}
                    />
                    <span>
                      {admin.name} <small>({admin.email})</small>
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <p className="ws-field-hint">
                Aucun compte administratif disponible. Créez un administrateur ou un animateur dans Équipe & accès.
              </p>
            )}
          </div>
        )}
        <div className="ws-modal-actions">
          <Button variant="secondary" type="button" disabled={saving || photoUploading} onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" disabled={saving || photoUploading}>
            {saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Créer la communauté'}
          </Button>
        </div>
      </form>
      <Modal
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        title="Choisir une photo de communauté"
        description="Sélectionnez une image dans la médiathèque ou importez-en une nouvelle."
        wide
      >
        <MediaLibraryBrowser
          kind="image"
          onSelect={(item) => {
            setPhotoKey(item.key)
            setPhotoPreviewUrl(item.url)
            setLibraryOpen(false)
          }}
        />
      </Modal>
    </Modal>
  )
}

function CommunityMembersModal({
  community,
  onClose,
}: {
  community: AdminCommunity
  onClose: () => void
}) {
  const {
    user,
    adminMemberships,
    platformMembers,
    upsertAdminMembership,
    reloadCommunities,
    toast,
    log,
  } = useWorkspace()
  const canSetModerator = user.permissions.includes('communities:edit')
  const [filter, setFilter] = useState<'all' | MembershipStatus>('all')
  const [addUserId, setAddUserId] = useState('')
  const [rejectTarget, setRejectTarget] = useState<CommunityMember | null>(null)
  const [reason, setReason] = useState('')
  const [busyKey, setBusyKey] = useState('')

  const members = adminMemberships.filter(
    (m) => m.communityId === community.id && (filter === 'all' || m.status === filter),
  )
  const activeUserIds = new Set(
    adminMemberships.filter((m) => m.communityId === community.id && m.status === 'member').map((m) => m.userId),
  )
  const addableProfiles = platformMembers.filter(
    (p) => p.status === 'active' && !activeUserIds.has(p.userId),
  )

  async function handleStatusChange(
    member: CommunityMember,
    status: MembershipStatus,
    decisionReason = '',
  ) {
    setBusyKey(member.userId)
    try {
      const updated = await updateCommunityMember(community.id, member.userId, {
        status,
        reason: decisionReason,
      })
      upsertAdminMembership(updated)
      log(`Membre ${membershipStatusLabel[status].toLowerCase()}`, `${member.displayName} · ${community.name}`)
      toast(
        status === 'suspended'
          ? `${member.displayName} est suspendu de « ${community.name} » (groupe masqué pour ce membre).`
          : `Statut de ${member.displayName} mis à jour.`,
      )
      setRejectTarget(null)
      setReason('')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action impossible.')
    } finally {
      setBusyKey('')
    }
  }

  async function handleRoleToggle(member: CommunityMember) {
    const nextRole = member.role === 'moderator' ? 'member' : 'moderator'
    setBusyKey(member.userId)
    try {
      const updated = await updateCommunityMember(community.id, member.userId, { role: nextRole })
      upsertAdminMembership(updated)
      toast(nextRole === 'moderator' ? `${member.displayName} nommé modérateur.` : `${member.displayName} repassé Membre.`)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action impossible.')
    } finally {
      setBusyKey('')
    }
  }

  async function handleRemove(member: CommunityMember) {
    setBusyKey(member.userId)
    try {
      await removeMemberFromCommunity(community.id, member.userId)
      reloadCommunities()
      log('Membre retiré', `${member.displayName} · ${community.name}`)
      toast(`${member.displayName} a été retiré de la communauté.`)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Retrait impossible.')
    } finally {
      setBusyKey('')
    }
  }

  async function handleAddMember(e: FormEvent) {
    e.preventDefault()
    if (!addUserId || busyKey) return
    setBusyKey('add')
    try {
      const added = await addMemberToCommunity(community.id, addUserId)
      upsertAdminMembership(added)
      setAddUserId('')
      log('Membre ajouté', `${added.displayName} · ${community.name}`)
      toast(`${added.displayName} ajouté à « ${community.name} ».`)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Ajout impossible.')
    } finally {
      setBusyKey('')
    }
  }

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={`Membres · ${community.name}`}
      description="Traitez les adhésions et gérez les membres de cette communauté."
    >
      <div className="ws-form">
        {addableProfiles.length > 0 && (
          <form onSubmit={handleAddMember} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <select
              className="ws-select"
              style={{ flex: 1, minWidth: 220 }}
              aria-label="Sélectionner un membre inscrit à ajouter"
              value={addUserId}
              onChange={(e) => setAddUserId(e.target.value)}
            >
              <option value="">Ajouter un membre inscrit directement…</option>
              {addableProfiles.map((p) => (
                <option key={p.userId} value={p.userId}>
                  {p.displayName} {p.email ? `(${p.email})` : ''}
                </option>
              ))}
            </select>
            <Button type="submit" icon={UserPlus} disabled={!addUserId || busyKey === 'add'}>
              Ajouter au groupe
            </Button>
          </form>
        )}

        <div className="ws-tabs" role="tablist">
          {(
            [
              ['all', 'Tous'],
              ['pending', 'En attente'],
              ['member', 'Actifs'],
              ['suspended', 'Suspendus'],
              ['rejected', 'Refusés'],
            ] as const
          ).map(([val, label]) => (
            <button key={val} type="button" role="tab" aria-selected={filter === val} onClick={() => setFilter(val)}>
              {label}
            </button>
          ))}
        </div>

        {rejectTarget && (
          <div className="ws-panel" style={{ padding: 14 }}>
            <strong>Motif pour {rejectTarget.displayName} (facultatif)</strong>
            <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex. Groupe réservé aux membres d’une assemblée locale…"
                style={{ flex: 1, minWidth: 220 }}
              />
              <Button variant="secondary" onClick={() => { setRejectTarget(null); setReason('') }}>
                Annuler
              </Button>
              <Button
                variant="danger"
                disabled={busyKey === rejectTarget.userId}
                onClick={() => handleStatusChange(rejectTarget, 'rejected', reason)}
              >
                Confirmer le refus
              </Button>
            </div>
          </div>
        )}

        {members.length ? (
          <div style={{ display: 'grid', gap: 10, maxHeight: 360, overflowY: 'auto' }}>
            {members.map((m, idx) => (
              <div className="ws-request-row" key={m.userId} style={{ padding: '10px 0' }}>
                <Avatar name={m.displayName} index={idx} />
                <div style={{ flex: 1 }}>
                  <strong>{m.displayName}</strong>
                  <p>{[m.email, m.country, m.city].filter(Boolean).join(' · ') || 'Profil mobile'}</p>
                  <small>
                    <Badge status={membershipStatusLabel[m.status]} />{' '}
                    {m.role === 'moderator' && <Badge status="Animateur" />}{' '}
                    {m.decisionReason && `· Motif : ${m.decisionReason}`}
                  </small>
                </div>
                <div className="ws-row-actions">
                  {m.status === 'pending' && (
                    <>
                      <Button variant="secondary" icon={X} disabled={busyKey === m.userId} onClick={() => setRejectTarget(m)}>
                        Refuser
                      </Button>
                      <Button icon={Check} disabled={busyKey === m.userId} onClick={() => handleStatusChange(m, 'member')}>
                        Accepter
                      </Button>
                    </>
                  )}
                  {m.status === 'member' && (
                    <>
                      {canSetModerator && <Button
                        variant="secondary"
                        disabled={busyKey === m.userId}
                        onClick={() => handleRoleToggle(m)}
                      >
                        {m.role === 'moderator' ? 'Retirer le rôle de modérateur' : 'Nommer modérateur'}
                      </Button>}
                      <Button
                        variant="secondary"
                        icon={Ban}
                        disabled={busyKey === m.userId}
                        onClick={() => handleStatusChange(m, 'suspended', 'Accès suspendu par un responsable')}
                      >
                        Suspendre
                      </Button>
                    </>
                  )}
                  {(m.status === 'suspended' || m.status === 'rejected') && (
                    <Button
                      variant="secondary"
                      icon={CheckCircle2}
                      disabled={busyKey === m.userId}
                      onClick={() => handleStatusChange(m, 'member')}
                    >
                      Réactiver / Accepter
                    </Button>
                  )}
                  <button
                    className="ws-icon"
                    type="button"
                    aria-label={`Retirer ${m.displayName}`}
                    disabled={busyKey === m.userId}
                    onClick={() => handleRemove(m)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Aucun membre dans cette catégorie"
            description="Les membres acceptés et les nouvelles demandes s’afficheront ici."
          />
        )}
      </div>
    </Modal>
  )
}

export function Communities() {
  const {
    user,
    preview,
    data,
    setData,
    adminCommunities,
    communitiesLoading,
    communitiesError,
    reloadCommunities,
    upsertAdminCommunity,
    removeAdminCommunity,
    toast,
    log,
  } = useWorkspace()

  const canManageAll = user.permissions.includes('communities:manage')
  const canEditCommunity = user.permissions.includes('communities:edit')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('active')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<AdminCommunity | null>(null)
  const [membersModalCommunity, setMembersModalCommunity] = useState<AdminCommunity | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AdminCommunity | null>(null)
  const [assignableAdmins, setAssignableAdmins] = useState<AssignableAdmin[]>([])
  const [busyId, setBusyId] = useState('')

  // Aperçu local (mode ?apercu=1)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewSelected, setPreviewSelected] = useState<Community | null>(null)

  useEffect(() => {
    if (preview || !canManageAll) return
    const controller = new AbortController()
    void fetchAssignableCommunityAdmins(controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setAssignableAdmins(rows)
      })
      .catch(() => { /* Optionnel si l'utilisateur ne crée pas de communauté. */ })
    return () => controller.abort()
  }, [preview, canManageAll])

  if (preview) {
    const groups = data.communities.filter((g) =>
      `${g.name} ${g.category}`.toLowerCase().includes(search.toLowerCase()),
    )
    function savePreview(e: FormEvent<HTMLFormElement>) {
      e.preventDefault()
      const f = new FormData(e.currentTarget)
      const item: Community = {
        id: previewSelected?.id ?? crypto.randomUUID(),
        name: String(f.get('name')),
        description: String(f.get('description')),
        category: String(f.get('category')),
        access: String(f.get('access')) as Community['access'],
        members: previewSelected?.members ?? 0,
        color: previewSelected?.color ?? 'mint',
      }
      setData((d) => ({ ...d, communities: [item, ...d.communities.filter((g) => g.id !== item.id)] }))
      setPreviewOpen(false)
      toast('La communauté est enregistrée en mode aperçu.')
    }
    return (
      <>
        <PageHeading title="Communautés (aperçu)" description="Mode aperçu hors base de données.">
          <Button icon={Plus} onClick={() => { setPreviewSelected(null); setPreviewOpen(true) }}>
            Préparer une communauté
          </Button>
        </PageHeading>
        <div className="ws-community-grid">
          {groups.map((g) => (
            <article className="ws-community-card" key={g.id}>
              <div className={'ws-community-art ' + g.color}><HeartHandshake size={50} /><span>{g.category}</span></div>
              <div className="ws-community-body">
                <h2>{g.name}</h2>
                <p>{g.description}</p>
              </div>
            </article>
          ))}
        </div>
        <Modal open={previewOpen} onClose={() => setPreviewOpen(false)} title="Nouvelle communauté">
          <form className="ws-form" onSubmit={savePreview}>
            <label>Nom<input name="name" required minLength={3} /></label>
            <label>Description<textarea name="description" required /></label>
            <label>Catégorie<input name="category" defaultValue="Prière" /></label>
            <input type="hidden" name="access" value="Sur demande" />
            <Button type="submit">Enregistrer</Button>
          </form>
        </Modal>
      </>
    )
  }

  const groups = adminCommunities.filter((g) => {
    const q = search.trim().toLowerCase()
    const matchText = !q || `${g.name} ${g.category} ${g.description}`.toLowerCase().includes(q)
    return matchText && (statusFilter === 'all' || g.status === statusFilter)
  })

  async function toggleCommunitySuspension(group: AdminCommunity) {
    if (busyId) return
    const nextStatus = group.status === 'active' ? 'suspended' : 'active'
    setBusyId(group.id)
    try {
      const updated = await updateAdminCommunity(group.id, { status: nextStatus })
      upsertAdminCommunity(updated)
      log(nextStatus === 'suspended' ? 'Communauté suspendue' : 'Communauté réactivée', group.name)
      toast(
        nextStatus === 'suspended'
          ? `« ${group.name} » est suspendue et masquée dans l’application mobile.`
          : `« ${group.name} » est de nouveau active dans l’application.`,
      )
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Action impossible.')
    } finally {
      setBusyId('')
    }
  }

  async function confirmDeleteCommunity() {
    if (!deleteTarget || busyId) return
    setBusyId(deleteTarget.id)
    try {
      await deleteAdminCommunity(deleteTarget.id)
      removeAdminCommunity(deleteTarget.id)
      log('Communauté supprimée', deleteTarget.name)
      toast(`« ${deleteTarget.name} » a été définitivement supprimée.`)
      setDeleteTarget(null)
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Suppression impossible.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <>
      <PageHeading
        title="Communautés"
        description={
          canManageAll
            ? 'Créez, organisez et modérez les espaces communautaires synchronisés avec la base.'
            : 'Gérez les membres, les adhésions et les paramètres des communautés qui vous sont confiées.'
        }
      >
        {canManageAll && (
          <Button
            icon={Plus}
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            Créer une communauté
          </Button>
        )}
      </PageHeading>

      {communitiesError && (
        <div className="ws-inline-alert" role="alert">
          {communitiesError}
          <Button variant="secondary" onClick={reloadCommunities}>
            Réessayer
          </Button>
        </div>
      )}

      <div className="ws-tabs" role="tablist" aria-label="Statut des communautés">
        {(
          [
            ['active', 'Actives', adminCommunities.filter((c) => c.status === 'active').length],
            ['suspended', 'Suspendues', adminCommunities.filter((c) => c.status === 'suspended').length],
            ['all', 'Toutes', adminCommunities.length],
          ] as const
        ).map(([val, label, count]) => (
          <button
            key={val}
            role="tab"
            aria-selected={statusFilter === val}
            onClick={() => setStatusFilter(val)}
          >
            {label} <span>{count}</span>
          </button>
        ))}
      </div>

      <div className="ws-list-toolbar">
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Rechercher une communauté, une thématique…"
        />
        <span className="ws-muted">{groups.length} communauté(s)</span>
      </div>

      <div className="ws-community-grid">
        {groups.map((g) => {
          const tokens = communityColorTokens(g.color)
          return (
          <article className="ws-community-card" key={g.id}>
            <div
              className="ws-community-art"
              style={{ background: tokens.bg, color: tokens.accent }}
            >
              {g.photoUrl ? (
                <img src={g.photoUrl} alt={g.name} loading="lazy" />
              ) : (
                <HeartHandshake size={50} strokeWidth={1.2} />
              )}
              <span>{g.category}</span>
            </div>
            <div className="ws-community-body">
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <Badge status={g.status === 'active' ? 'Active' : 'Suspendue'} />
                {g.readOnly && (
                  <Badge status="Lecture seule">
                    <Lock size={11} /> Lecture seule
                  </Badge>
                )}
              </div>
              <h2>{g.name}</h2>
              <p>{g.description || 'Aucune description renseignée.'}</p>
              <p className="ws-field-hint" style={{ minHeight: 'auto', marginBottom: 12 }}>
                Responsables :{' '}
                {g.assignedAdmins.length
                  ? g.assignedAdmins.map((a) => a.name).join(', ')
                  : 'Administration générale'}
              </p>
              <div className="ws-community-bottom" style={{ flexWrap: 'wrap', gap: 8 }}>
                <Button
                  variant="secondary"
                  icon={Users}
                  onClick={() => setMembersModalCommunity(g)}
                >
                  Membres ({g.membersCount}
                  {g.pendingCount ? ` · +${g.pendingCount} attente` : ''})
                </Button>
                <div className="ws-row-actions">
                  {canEditCommunity && <button
                    className="ws-icon"
                    title="Modifier"
                    aria-label={'Modifier ' + g.name}
                    onClick={() => {
                      setEditing(g)
                      setFormOpen(true)
                    }}
                  >
                    <Pencil size={16} />
                  </button>}
                  {canManageAll && (
                    <>
                      <button
                        className="ws-icon"
                        disabled={busyId === g.id}
                        title={g.status === 'active' ? 'Suspendre' : 'Réactiver'}
                        aria-label={(g.status === 'active' ? 'Suspendre ' : 'Réactiver ') + g.name}
                        onClick={() => toggleCommunitySuspension(g)}
                      >
                        {g.status === 'active' ? <Ban size={16} /> : <CheckCircle2 size={16} />}
                      </button>
                      <button
                        className="ws-icon"
                        disabled={busyId === g.id}
                        title="Supprimer"
                        aria-label={'Supprimer ' + g.name}
                        onClick={() => setDeleteTarget(g)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </article>
          )
        })}
      </div>

      {!groups.length && (
        <Panel>
          <EmptyState
            title={
              communitiesLoading
                ? 'Chargement des communautés…'
                : 'Aucune communauté trouvée'
            }
            description={
              canManageAll
                ? 'Créez votre première communauté : elle sera immédiatement disponible sur l’application.'
                : 'Aucune communauté affectée ou correspondant à ce filtre.'
            }
          >
            {canManageAll && (
              <Button icon={Plus} onClick={() => { setEditing(null); setFormOpen(true) }}>
                Créer une communauté
              </Button>
            )}
          </EmptyState>
        </Panel>
      )}

      {formOpen && (
        <CommunityFormModal
          key={editing?.id ?? 'new'}
          open
          editing={editing}
          assignableAdmins={assignableAdmins}
          canManageAll={canManageAll}
          onClose={() => setFormOpen(false)}
          onSaved={(saved, isNew) => {
            upsertAdminCommunity(saved)
            log(isNew ? 'Communauté créée' : 'Communauté modifiée', saved.name)
            toast(isNew ? `« ${saved.name} » créée.` : `« ${saved.name} » mise à jour.`)
            setFormOpen(false)
          }}
        />
      )}

      {membersModalCommunity && (
        <CommunityMembersModal
          key={membersModalCommunity.id}
          community={membersModalCommunity}
          onClose={() => setMembersModalCommunity(null)}
        />
      )}

      <Modal
        open={!!deleteTarget}
        onClose={() => !busyId && setDeleteTarget(null)}
        title="Supprimer définitivement cette communauté ?"
        description={
          deleteTarget
            ? `« ${deleteTarget.name} », ses adhésions et tout l’historique de conversation seront supprimés définitivement.`
            : ''
        }
      >
        <div className="ws-modal-actions">
          <Button variant="secondary" disabled={!!busyId} onClick={() => setDeleteTarget(null)}>
            Annuler
          </Button>
          <Button variant="danger" icon={Trash2} disabled={!!busyId} onClick={confirmDeleteCommunity}>
            {busyId ? 'Suppression…' : 'Confirmer la suppression'}
          </Button>
        </div>
      </Modal>
    </>
  )
}

export function Memberships() {
  const {
    preview,
    data,
    setData,
    adminMemberships,
    communitiesLoading,
    upsertAdminMembership,
    log,
    toast,
  } = useWorkspace()
  const [filter, setFilter] = useState<'pending' | 'member' | 'rejected' | 'suspended' | 'all'>('pending')
  const [rejectTarget, setRejectTarget] = useState<CommunityMember | null>(null)
  const [reason, setReason] = useState('')
  const [busyKey, setBusyKey] = useState('')

  if (preview) {
    const localRows = data.memberships
    function decideLocal(id: string, status: 'Acceptée' | 'Refusée') {
      setData((d) => ({ ...d, memberships: d.memberships.map((r) => (r.id === id ? { ...r, status } : r)) }))
      toast('Décision enregistrée en mode aperçu.')
    }
    return (
      <>
        <PageHeading title="Demandes d’adhésion (aperçu)" description="Mode aperçu local." />
        <Panel>
          {localRows.map((r, i) => (
            <div className="ws-request-row" key={r.id}>
              <Avatar name={r.member} index={i} />
              <div><strong>{r.member}</strong><p>Souhaite rejoindre <b>{r.group}</b></p></div>
              <Badge status={r.status} />
              {r.status === 'En attente' && (
                <div className="ws-row-actions">
                  <Button variant="secondary" icon={X} onClick={() => decideLocal(r.id, 'Refusée')}>Refuser</Button>
                  <Button icon={Check} onClick={() => decideLocal(r.id, 'Acceptée')}>Accepter</Button>
                </div>
              )}
            </div>
          ))}
        </Panel>
      </>
    )
  }

  const rows = adminMemberships.filter((r) => filter === 'all' || r.status === filter)

  async function decide(row: CommunityMember, status: MembershipStatus, decisionReason = '') {
    const key = `${row.communityId}:${row.userId}`
    setBusyKey(key)
    try {
      const updated = await decideMembership(row.communityId, row.userId, status, decisionReason)
      upsertAdminMembership(updated)
      log('Décision adhésion', `${row.displayName} → ${row.communityName} (${membershipStatusLabel[status]})`)
      toast(
        status === 'member'
          ? `${row.displayName} a rejoint « ${row.communityName} ».`
          : status === 'rejected'
            ? `Demande de ${row.displayName} refusée.`
            : `Statut mis à jour.`,
      )
      setRejectTarget(null)
      setReason('')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Décision impossible.')
    } finally {
      setBusyKey('')
    }
  }

  return (
    <>
      <PageHeading
        title="Demandes d’adhésion"
        description="Validez obligatoirement l’entrée de chaque nouveau membre dans les communautés."
      />
      <div className="ws-tabs" role="tablist">
        {(
          [
            ['pending', 'En attente'],
            ['member', 'Acceptée'],
            ['rejected', 'Refusée'],
            ['suspended', 'Suspendu'],
            ['all', 'Toutes'],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val}
            role="tab"
            aria-selected={filter === val}
            onClick={() => setFilter(val)}
          >
            {label}{' '}
            <span>
              {val === 'all'
                ? adminMemberships.length
                : adminMemberships.filter((r) => r.status === val).length}
            </span>
          </button>
        ))}
      </div>

      <Panel>
        {rows.length ? (
          rows.map((r, i) => {
            const key = `${r.communityId}:${r.userId}`
            return (
              <div className="ws-request-row" key={key}>
                <Avatar name={r.displayName} index={i} />
                <div>
                  <strong>{r.displayName}</strong>
                  <p>
                    Souhaite rejoindre <b>{r.communityName}</b>
                    {r.email ? ` · ${r.email}` : ''}
                  </p>
                  <small>
                    {formatDate(r.joinedAt)}
                    {r.decisionReason ? ` · Motif : ${r.decisionReason}` : ''}
                  </small>
                </div>
                <Badge status={membershipStatusLabel[r.status]} />
                <div className="ws-row-actions">
                  {r.status === 'pending' && (
                    <>
                      <Button
                        variant="secondary"
                        icon={X}
                        disabled={busyKey === key}
                        onClick={() => {
                          setRejectTarget(r)
                          setReason('')
                        }}
                      >
                        Refuser
                      </Button>
                      <Button
                        icon={Check}
                        disabled={busyKey === key}
                        onClick={() => decide(r, 'member')}
                      >
                        Accepter
                      </Button>
                    </>
                  )}
                  {(r.status === 'rejected' || r.status === 'suspended') && (
                    <Button
                      variant="secondary"
                      icon={CheckCircle2}
                      disabled={busyKey === key}
                      onClick={() => decide(r, 'member')}
                    >
                      Accepter
                    </Button>
                  )}
                </div>
              </div>
            )
          })
        ) : (
          <EmptyState
            title={
              communitiesLoading
                ? 'Chargement des demandes…'
                : 'Aucune demande dans cette catégorie'
            }
            description="Les nouvelles demandes envoyées depuis l’application mobile apparaîtront ici."
          />
        )}
      </Panel>

      <Modal
        open={!!rejectTarget}
        onClose={() => !busyKey && setRejectTarget(null)}
        title="Refuser la demande d’adhésion"
        description={
          rejectTarget
            ? `Vous pouvez indiquer un motif facultatif visible par ${rejectTarget.displayName}.`
            : ''
        }
      >
        {rejectTarget && (
          <form
            className="ws-form"
            onSubmit={(e) => {
              e.preventDefault()
              void decide(rejectTarget, 'rejected', reason)
            }}
          >
            <label>
              Motif (facultatif)
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex. Ce groupe est réservé aux membres d’une autre ville."
                maxLength={400}
              />
            </label>
            <div className="ws-modal-actions">
              <Button variant="secondary" type="button" disabled={!!busyKey} onClick={() => setRejectTarget(null)}>
                Annuler
              </Button>
              <Button variant="danger" type="submit" disabled={!!busyKey}>
                {busyKey ? 'Envoi…' : 'Confirmer le refus'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  )
}

export function Moderation() {
  const { data, setData, toast, log } = useWorkspace()
  const [selected, setSelected] = useState<string | null>(null)
  const report = data.reports.find((r) => r.id === selected)
  function resolve(status: 'Résolu' | 'Ignoré') {
    setData((d) => ({
      ...d,
      reports: d.reports.map((r) => (r.id === selected ? { ...r, status } : r)),
    }))
    log('Signalement examiné localement', report?.subject ?? 'Signalement')
    setSelected(null)
    toast('Le suivi local du signalement a été mis à jour.')
  }
  return (
    <>
      <PageHeading title="Modération" description="Préserver un espace de partage bienveillant." />
      <div className="ws-summary-strip">
        <ShieldCheck size={22} />
        <div>
          <strong>
            {data.reports.filter((r) => r.status === 'À examiner').length} signalement(s) à examiner
          </strong>
          <p>Chaque situation mérite une attention personnelle.</p>
        </div>
      </div>
      <Panel>
        {data.reports.length ? (
          data.reports.map((r) => (
            <button className="ws-report-row" key={r.id} onClick={() => setSelected(r.id)}>
              <span className="ws-task-icon sand">
                <ShieldCheck size={20} />
              </span>
              <div>
                <strong>{r.subject}</strong>
                <p>{r.reason} · {formatDate(r.date)}</p>
              </div>
              <Badge status={r.status} />
            </button>
          ))
        ) : (
          <EmptyState
            title="Aucun signalement à examiner"
            description="La modération des messages s’effectue directement dans Conversations."
          />
        )}
      </Panel>
      <Modal open={!!report} onClose={() => setSelected(null)} title="Examiner le signalement">
        <div className="ws-form">
          <Badge status={report?.status} />
          <h3>{report?.subject}</h3>
          <p>Motif : {report?.reason}</p>
          <LocalNote />
          <div className="ws-modal-actions">
            <Button variant="secondary" onClick={() => resolve('Ignoré')}>Classer sans suite</Button>
            <Button onClick={() => resolve('Résolu')}>Marquer comme examiné</Button>
          </div>
        </div>
      </Modal>
    </>
  )
}

const CONVERSATION_EMOJIS = [
  '🙏', '🙌', '🔥', '❤️', '✨', '📖', '🕊️', '⛪',
  '😊', '😂', '😍', '🥳', '👏', '💪', '🤝', '🌟',
  '💯', '👍', '🥹', '🤍', '🎶', '🌅', '☀️', '💬',
  '📣', '✅', '🎉', '👑', '🌿', '🌸', '✝️', '🍞',
]

export function Conversations() {
  const { preview, data, setData, user, adminCommunities, toast } = useWorkspace()
  const [selectedId, setSelectedId] = useState('')
  const [text, setText] = useState('')
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [messages, setMessages] = useState<CommunityMessage[]>([])
  const [sending, setSending] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const insertEmoji = (emoji: string) => {
    const el = textareaRef.current
    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart
      const end = el.selectionEnd ?? start
      const next = `${text.slice(0, start)}${emoji}${text.slice(end)}`
      setText(next)
      requestAnimationFrame(() => {
        el.focus()
        const pos = start + emoji.length
        el.setSelectionRange(pos, pos)
      })
    } else {
      setText((cur) => `${cur}${emoji}`)
    }
    setEmojiOpen(false)
  }

  const activeCommunityId =
    selectedId && adminCommunities.some((g) => g.id === selectedId)
      ? selectedId
      : (adminCommunities[0]?.id ?? '')
  const group = adminCommunities.find((g) => g.id === activeCommunityId)

  useEffect(() => {
    if (preview || !activeCommunityId) return
    let active = true
    const load = () => {
      void fetchCommunityMessages(activeCommunityId)
        .then((rows) => {
          if (active) setMessages(rows)
        })
        .catch(() => { /* Le polling réessaiera automatiquement. */ })
    }
    load()
    const timer = setInterval(load, 5000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [preview, activeCommunityId])

  if (preview) {
    const previewGroup = data.communities[0]
    const previewMessages = data.messages.filter((m) => m.group === previewGroup?.id)
    return (
      <>
        <PageHeading title="Conversations (aperçu)" description="Mode aperçu local." />
        <Panel className="ws-chat-main">
          {previewGroup ? (
            <div className="ws-chat-messages">
              {previewMessages.map((m, i) => (
                <div className="ws-chat-message" key={m.id}>
                  <Avatar name={m.author} index={i} />
                  <div><small>{m.author}</small><p>{m.body}</p></div>
                </div>
              ))}
              <form className="ws-chat-composer" onSubmit={(e) => {
                e.preventDefault()
                if (!text.trim()) return
                setData((d) => ({ ...d, messages: [...d.messages, { id: crypto.randomUUID(), group: previewGroup.id, author: user.name, body: text.trim(), time: 'Maintenant' }] }))
                setText('')
                setEmojiOpen(false)
              }}>
                <div className="ws-emoji-wrap">
                  <button
                    type="button"
                    className="ws-icon"
                    title="Insérer un emoji"
                    aria-label="Insérer un emoji"
                    aria-expanded={emojiOpen}
                    onClick={() => setEmojiOpen((o) => !o)}
                  >
                    <Smile size={18} />
                  </button>
                  {emojiOpen && (
                    <div className="ws-emoji-popover" role="dialog" aria-label="Sélecteur d’emojis">
                      <div className="ws-emoji-grid">
                        {CONVERSATION_EMOJIS.map((em) => (
                          <button key={em} type="button" className="ws-emoji-btn" onClick={() => insertEmoji(em)}>
                            {em}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <textarea ref={textareaRef} value={text} onChange={(e) => setText(e.target.value)} rows={2} />
                <Button type="submit">Envoyer</Button>
              </form>
            </div>
          ) : <EmptyState title="Aperçu vide" description="Ajoutez une communauté en aperçu." />}
        </Panel>
      </>
    )
  }

  async function send(e: FormEvent) {
    e.preventDefault()
    if (!group || !text.trim() || sending) return
    setSending(true)
    try {
      const created = await postCommunityMessage(group.id, text.trim())
      setMessages((cur) => [...cur, created])
      setText('')
      requestAnimationFrame(() => {
        if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
      })
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Envoi impossible.')
    } finally {
      setSending(false)
    }
  }

  async function removeMessage(messageId: string) {
    if (!group) return
    try {
      await deleteCommunityMessage(group.id, messageId)
      setMessages((cur) => cur.filter((m) => m.id !== messageId))
      toast('Message supprimé de la conversation.')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Suppression impossible.')
    }
  }

  return (
    <>
      <PageHeading
        title="Conversations"
        description="Animez et modérez en direct les discussions des communautés."
      />
      <div className="ws-chat-layout">
        <aside className="ws-chat-groups">
          <h2>Communautés ({adminCommunities.length})</h2>
          {adminCommunities.map((g, i) => (
            <button
              key={g.id}
              className={activeCommunityId === g.id ? 'active' : ''}
              onClick={() => setSelectedId(g.id)}
            >
              <Avatar name={g.name} index={i} />
              <span>
                <strong>{g.name}</strong>
                <small>
                  {g.category}
                  {g.status === 'suspended' ? ' · Suspendue' : ''}
                  {g.readOnly ? ' · Lecture seule' : ''}
                </small>
              </span>
            </button>
          ))}
        </aside>
        <Panel className="ws-chat-main">
          {group ? (
            <>
              <div className="ws-chat-heading">
                <MessageSquare size={22} />
                <div>
                  <h2>{group.name}</h2>
                  <p>
                    {group.membersCount} membre(s) ·{' '}
                    {group.readOnly
                      ? 'Mode lecture seule (annonces administratives)'
                      : 'Échanges ouverts aux membres acceptés'}
                  </p>
                </div>
              </div>
              <div className="ws-chat-messages" ref={listRef}>
                {messages.length ? (
                  messages.map((m, i) => (
                    <div
                      className={'ws-chat-message ' + (m.senderRole === 'admin' ? 'own' : '')}
                      key={m.id}
                    >
                      <Avatar name={m.senderName} index={i} />
                      <div>
                        <small>
                          {m.senderName} ·{' '}
                          {m.senderRole === 'admin'
                            ? 'Admin'
                            : m.senderRole === 'moderator'
                              ? 'Animateur'
                              : 'Membre'}{' '}
                          · {m.timeLabel}
                          {m.pinnedAt ? ' · 📌 Épinglé' : ''}
                        </small>
                        {m.audioUrl ? (
                          <div className="ws-chat-audio-box">
                            <audio className="ws-chat-audio" controls preload="metadata" src={m.audioUrl} />
                            {m.body && m.body !== 'Message vocal' && <p>{m.body}</p>}
                          </div>
                        ) : (
                          <p>{m.body}</p>
                        )}
                      </div>
                      <button
                        className="ws-icon"
                        type="button"
                        title="Supprimer ce message"
                        aria-label="Supprimer ce message"
                        onClick={() => removeMessage(m.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))
                ) : (
                  <EmptyState
                    title="Aucun message pour l’instant"
                    description="Lancez la discussion ou publiez une première annonce pour les membres."
                  />
                )}
              </div>
              <form className="ws-chat-composer" onSubmit={send}>
                <div className="ws-emoji-wrap">
                  <button
                    type="button"
                    className="ws-icon"
                    title="Insérer un emoji"
                    aria-label="Insérer un emoji"
                    aria-expanded={emojiOpen}
                    onClick={() => setEmojiOpen((o) => !o)}
                  >
                    <Smile size={18} />
                  </button>
                  {emojiOpen && (
                    <div className="ws-emoji-popover" role="dialog" aria-label="Sélecteur d’emojis">
                      <div className="ws-emoji-grid">
                        {CONVERSATION_EMOJIS.map((em) => (
                          <button key={em} type="button" className="ws-emoji-btn" onClick={() => insertEmoji(em)}>
                            {em}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <label className="sr-only" htmlFor="chat-message">
                  Message pour {group.name}
                </label>
                <textarea
                  ref={textareaRef}
                  id="chat-message"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={`Écrire dans « ${group.name} » en tant que responsable…`}
                  rows={2}
                  maxLength={2000}
                  required
                />
                <Button type="submit" icon={Send} disabled={!text.trim() || sending}>
                  {sending ? 'Envoi…' : 'Envoyer'}
                </Button>
              </form>
            </>
          ) : (
            <EmptyState
              title="Aucune communauté disponible"
              description="Créez d’abord une communauté ou demandez à y être affecté pour animer ses échanges."
            />
          )}
        </Panel>
      </div>
    </>
  )
}
