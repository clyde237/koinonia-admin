import { useState, type FormEvent } from 'react'
import {
  Bell,
  Send,
  Smartphone,
} from 'lucide-react'
import { useWorkspace } from '../context'
import { dayISO, formatDate } from '../model'
import {
  Badge,
  Button,
  EmptyState,
  LocalNote,
  PageHeading,
  Panel,
} from '../ui'

export function Notifications() {
  const { data, setData, toast, log } = useWorkspace()
  const [title, setTitle] = useState(''),
    [body, setBody] = useState(''),
    [target, setTarget] = useState('Tous les membres')
  function save(e: FormEvent) {
    e.preventDefault()
    if (!title.trim() || !body.trim()) return
    setData((d) => ({
      ...d,
      notifications: [
        {
          id: crypto.randomUUID(),
          title: title.trim(),
          body: body.trim(),
          target,
          date: dayISO(),
          status: 'Brouillon',
        },
        ...d.notifications,
      ],
    }))
    log('Notification préparée', title)
    setTitle('')
    setBody('')
    toast(
      'Le message est enregistré en brouillon. Aucune notification envoyée.',
    )
  }
  return (
    <>
      <PageHeading
        title="Notifications"
        description="Une attention juste, au bon moment."
      />
      <div className="ws-notification-grid">
        <Panel
          title="Préparer un message"
          description="Un titre clair, quelques mots essentiels."
        >
          <form className="ws-form" onSubmit={save}>
            <label>
              Destinataires
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option>Tous les membres</option>
                {data.communities.map((g) => (
                  <option key={g.id}>{g.name}</option>
                ))}
              </select>
            </label>
            <label>
              Titre de la notification
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={80}
                placeholder="Votre Breakfast vous attend"
                required
              />
            </label>
            <label>
              Message
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={5}
                maxLength={240}
                placeholder="Prenez un moment pour nourrir votre foi aujourd’hui."
                required
              />
            </label>
            <small className="ws-field-hint">
              {body.length}/240 caractères
            </small>
            <LocalNote>
              Ce message sera conservé en brouillon sur cet appareil. Aucun
              envoi n’est déclenché.
            </LocalNote>
            <Button icon={Send} type="submit">
              Enregistrer le message
            </Button>
          </form>
        </Panel>
        <section className="ws-phone-preview">
          <div className="ws-phone-time">
            09:41
            <Smartphone size={16} />
          </div>
          <div className="ws-push">
            <div>
              <span className="ws-push-logo">K</span>
              <strong>KOINONIA</strong>
              <small>maintenant</small>
            </div>
            <h3>{title || 'Votre Breakfast vous attend'}</h3>
            <p>
              {body || 'Prenez un moment pour nourrir votre foi aujourd’hui.'}
            </p>
          </div>
          <span className="ws-preview-caption">Aperçu de la notification</span>
        </section>
      </div>
      <Panel
        title="Messages préparés"
        description="Vos brouillons de communication."
      >
        {data.notifications.length ? (
          data.notifications.map((n) => (
            <div className="ws-request-row" key={n.id}>
              <span className="ws-task-icon mint">
                <Bell size={20} />
              </span>
              <div>
                <strong>{n.title}</strong>
                <p>{n.body}</p>
                <small>
                  {n.target} · {formatDate(n.date)}
                </small>
              </div>
              <Badge status={n.status} />
            </div>
          ))
        ) : (
          <EmptyState
            title="Aucun message préparé"
            description="Votre premier brouillon apparaîtra ici."
          />
        )}
      </Panel>
    </>
  )
}
export function Facebook() {
  const { breakfasts, toast } = useWorkspace()
  const [selected, setSelected] = useState(''),
    [message, setMessage] = useState('')
  const b = breakfasts.find((item) => item.id === selected)
  return (
    <>
      <PageHeading
        title="Diffusion Facebook"
        description="Préparez et partagez les Breakfasts sur votre page."
      />
      <div className="ws-summary-strip">
        <span className="ws-facebook-mark">f</span>
        <div>
          <strong>Préparation des publications</strong>
          <p>Aucune page Facebook n’est connectée à cet espace.</p>
        </div>
        <Badge status="Non connecté" />
      </div>
      <div className="ws-editor-grid">
        <Panel title="Préparer une publication">
          <form
            className="ws-form"
            onSubmit={(e) => {
              e.preventDefault()
              navigator.clipboard
                .writeText(message)
                .then(() => toast('Le texte de la publication a été copié.'))
                .catch(() =>
                  toast(
                    'La copie est indisponible. Sélectionnez votre texte pour le copier.',
                  ),
                )
            }}
          >
            <label>
              Breakfast à partager
              <select
                value={selected}
                onChange={(e) => {
                  const item = breakfasts.find((b) => b.id === e.target.value)
                  setSelected(e.target.value)
                  setMessage(
                    item
                      ? `${item.title}\n\n${item.summary}\n\nRetrouvez votre Breakfast dans Koinonia.`
                      : '',
                  )
                }}
                required
              >
                <option value="">Choisir un Breakfast</option>
                {breakfasts.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Texte de la publication
              <textarea
                rows={7}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
              />
            </label>
            <LocalNote>
              Copiez le texte, puis ouvrez Facebook et collez-le dans la publication de votre page.
            </LocalNote>
            <div className="ws-toolbar">
              <Button type="submit">Copier le texte préparé</Button>
              <a className="ws-button secondary" href="https://www.facebook.com/" target="_blank" rel="noreferrer">
                Ouvrir Facebook
              </a>
            </div>
          </form>
        </Panel>
        <Panel title="Aperçu du contenu">
          {b ? (
            <div className="ws-social-preview">
              <div>
                <span className="ws-push-logo">K</span>
                <strong>Koinonia</strong>
              </div>
              <p>{message}</p>
              <img src={b.image} alt={b.title} />
            </div>
          ) : (
            <EmptyState
              title="Choisissez une méditation"
              description="Son aperçu apparaîtra ici."
            />
          )}
        </Panel>
      </div>
    </>
  )
}
