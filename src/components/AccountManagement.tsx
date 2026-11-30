import { useEffect, useState, type FormEvent } from 'react'
import { Copy, LoaderCircle, ShieldCheck, Users } from 'lucide-react'
import { adminRequest, type AdminUser } from '../lib/auth'
import { assignableRoles, isCommunityRole, roleDescriptions, roleLabels, type AssignableRole } from '../lib/admin-roles'

type Account = AdminUser & { active: boolean }
type Community = { id: string; name: string }
type NewAccount = { email: string; temporaryPassword: string; communityAssignmentPending?: boolean }

export function AccountManagement({ preview = false }: { preview?: boolean }) {
  const [accounts, setAccounts] = useState<Account[]>(() =>
    preview
      ? [
          {
            id: 'demo-owner',
            name: 'Responsable Koinonia',
            email: 'responsable@example.com',
            role: 'owner',
            active: true,
            mustChangePassword: false,
            permissions: [],
          },
          {
            id: 'demo-editor',
            name: 'Équipe éditoriale',
            email: 'edition@example.com',
            role: 'breakfast_editor',
            active: true,
            mustChangePassword: true,
            permissions: [],
          },
        ]
      : [],
  )
  const [loading, setLoading] = useState(!preview)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<AssignableRole>('breakfast_editor')
  const [communities, setCommunities] = useState<Community[]>([])
  const [communityIds, setCommunityIds] = useState<string[]>([])
  const [communityError, setCommunityError] = useState(false)
  const [communityLoading, setCommunityLoading] = useState(!preview)
  const scoped = isCommunityRole(role)
  const [created, setCreated] = useState<NewAccount>()
  const [copied, setCopied] = useState(false)

  async function refresh() {
    setAccounts(await adminRequest<Account[]>('/users'))
  }
  useEffect(() => {
    if (preview) return
    let active = true
    adminRequest<Community[]>('/communities')
      .then(items => { if (active) setCommunities(items) })
      .catch(() => { if (active) setCommunityError(true) })
      .finally(() => { if (active) setCommunityLoading(false) })
    adminRequest<Account[]>('/users')
      .then((data) => {
        if (active) setAccounts(data)
      })
      .catch((failure) => {
        if (active) setError(failure.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [preview])

  async function create(event: FormEvent) {
    event.preventDefault()
    if (preview) {
      setError(
        'Connectez-vous avec un compte administrateur pour créer un accès réel.',
      )
      return
    }
    if (busy) return
    setBusy(true)
    setError('')
    setCreated(undefined)
    setCopied(false)
    try {
      const result = await adminRequest<NewAccount>('/users', {
        name,
        email,
        role,
        ...(scoped && communityIds.length > 0 ? { communityIds } : {}),
      })
      setCreated(result)
      setName('')
      setEmail('')
      setCommunityIds([])
      await refresh()
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'Création impossible.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="account-grid">
      <section className="accounts-panel">
        <h2>
          <Users size={22} />
          Comptes de gestion
        </h2>
        <p className="muted">
          Les personnes autorisées à administrer le mouvement.
        </p>
        {!!error && (
          <p className="feedback error" role="alert">
            {error}
          </p>
        )}
        {loading ? (
          <p role="status">Chargement des comptes…</p>
        ) : (
          <ul className="account-list">
            {accounts.map((account) => (
              <li key={account.id}>
                <span className="avatar" aria-hidden="true">
                  {account.name.slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <strong>{account.name}</strong>
                  <span>{account.email}</span>
                  <small>
                    {roleLabels[account.role]}
                    {!account.active && ' · Accès suspendu'}
                    {account.mustChangePassword
                      ? ' · Première connexion à effectuer'
                      : ''}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="create-panel">
        <h2>Créer un accès</h2>
        <p className="muted">
          Un mot de passe temporaire sera généré pour ce compte.
        </p>
        <form onSubmit={create} className="auth-form" aria-busy={busy}>
          <label className="field">
            <span>Nom</span>
            <input
              name="name"
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              minLength={2}
              maxLength={100}
              required
              disabled={busy}
            />
          </label>
          <label className="field">
            <span>Adresse e-mail</span>
            <input
              name="newEmail"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              disabled={busy}
            />
          </label>
          <label className="field">
            <span>Rôle</span>
            <select
              value={role}
              onChange={(event) => {
                setRole(event.target.value as AssignableRole)
                setCommunityIds([])
              }}
              disabled={busy}
            >
              {assignableRoles.map(value => <option key={value} value={value}>{roleLabels[value]}</option>)}
            </select>
          </label>
          <p className="field-help">{roleDescriptions[role]}</p>
          {scoped && (
            <fieldset className="ws-access-communities" disabled={busy || preview}>
              <legend>Communautés affectées</legend>
              {communityLoading ? <p role="status">Chargement des communautés…</p>
                : communityError ? <p>Les communautés sont indisponibles. L’affectation pourra se faire depuis leur fiche.</p>
                : communities.length ? <div className="ws-access-community-options">
                    {communities.map(community => (
                      <label key={community.id}>
                        <input
                          type="checkbox"
                          checked={communityIds.includes(community.id)}
                          disabled={!communityIds.includes(community.id) && communityIds.length >= 20}
                          onChange={event => setCommunityIds(current => event.target.checked
                            ? [...current, community.id] : current.filter(id => id !== community.id))}
                        />
                        {community.name}
                      </label>
                    ))}
                  </div>
                  : <p>Créez une communauté pour y affecter ce compte.</p>}
              <p className="field-help">Vous pouvez aussi choisir ses communautés plus tard depuis leur fiche.</p>
            </fieldset>
          )}
          <button className="primary-button" disabled={busy}>
            {busy ? (
              <LoaderCircle className="spinner" size={18} />
            ) : (
              <ShieldCheck size={18} />
            )}
            Créer le compte
          </button>
        </form>
        {created && (
          <div className="credentials" role="status">
            <h3>Accès créé</h3>
            <p>{created.email}</p>
            {created.communityAssignmentPending && <p role="alert">Le compte existe. Terminez l’affectation depuis la fiche de la communauté.</p>}
            <label className="field">
              <span>Mot de passe temporaire</span>
              <input readOnly value={created.temporaryPassword} />
            </label>
            <p className="field-help">
              Transmettez cet accès à la personne concernée. Le changement du
              mot de passe sera demandé à sa première connexion.
            </p>
            <button
              className="text-button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(created.temporaryPassword)
                  setCopied(true)
                } catch {
                  setError(
                    'Copie indisponible. Sélectionnez le mot de passe pour le copier.',
                  )
                }
              }}
            >
              <Copy size={17} />
              {copied ? 'Copié' : 'Copier le mot de passe'}
            </button>
            <button
              className="text-button"
              onClick={() => setCreated(undefined)}
            >
              Masquer les identifiants
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
