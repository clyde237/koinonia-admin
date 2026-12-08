import { useEffect, useId, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  ArrowLeft,
  Bug,
  CheckCircle2,
  ImagePlus,
  Lightbulb,
  LoaderCircle,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react'
import logo from '../assets/logo-koinonia.png'
import {
  SUGGESTION_IMAGE_MAX_BYTES,
  submitPublicSuggestion,
  suggestionKindLabel,
  suggestionTargetLabel,
  type PublicSuggestionReceipt,
  type SuggestionKind,
  type SuggestionTarget,
} from '../lib/suggestions-client'

const TARGET_OPTIONS: { value: SuggestionTarget; label: string }[] = [
  { value: 'app', label: 'App mobile' },
  { value: 'admin', label: 'Admin' },
  { value: 'other', label: 'Autre' },
]

const KIND_OPTIONS: { value: SuggestionKind; label: string }[] = [
  { value: 'bug', label: 'Bug / Problème' },
  { value: 'improvement', label: 'Amélioration / Idée' },
]

export function FeedbackPortal() {
  const descriptionId = useId()
  const solutionId = useId()
  const fileId = useId()
  const [target, setTarget] = useState<SuggestionTarget>('app')
  const [kind, setKind] = useState<SuggestionKind>('bug')
  const [description, setDescription] = useState('')
  const [proposedSolution, setProposedSolution] = useState('')
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState<PublicSuggestionReceipt | null>(null)

  useEffect(() => {
    document.title = 'Retours & Suggestions Bêta · Koinonia'
  }, [])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  function clearImage() {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl('')
    setImageFile(null)
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Utilisez une capture d’écran au format JPEG, PNG ou WebP.')
      return
    }
    if (file.size > SUGGESTION_IMAGE_MAX_BYTES) {
      setError('La capture d’écran ne doit pas dépasser 5 Mo.')
      return
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setImageFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    if (description.trim().length < 5) {
      setError('Décrivez le problème ou votre suggestion (au moins 5 caractères).')
      return
    }
    setBusy(true)
    try {
      const created = await submitPublicSuggestion({
        target,
        kind,
        description,
        proposedSolution,
        imageFile,
      })
      setReceipt(created)
      setDescription('')
      setProposedSolution('')
      clearImage()
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Impossible d’envoyer votre suggestion. Réessayez.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="portal-shell">
      <div className="portal-card">
        <header className="portal-header">
          <div className="auth-brand portal-brand">
            <img className="brand" src={logo} alt="Koinonia" width="180" height="30" />
            <span className="beta-badge">BÊTA</span>
          </div>
          <a className="portal-admin-link" href="/">
            <ArrowLeft size={15} />
            Espace admin
          </a>
        </header>

        <div className="portal-heading">
          <span className="heading-icon">
            <Sparkles size={22} />
          </span>
          <h1>Partager un retour ou une suggestion</h1>
          <p>
            Aidez-nous à améliorer Koinonia avant la sortie officielle. Signalez un bug ou proposez une idée en quelques secondes.
          </p>
        </div>

        {receipt ? (
          <section className="portal-receipt" aria-live="polite">
            <CheckCircle2 size={32} />
            <h2>Merci pour votre retour !</h2>
            <p>
              Votre suggestion <strong>#{receipt.referenceCode}</strong> ({suggestionTargetLabel(receipt.target)} · {suggestionKindLabel(receipt.kind)}) a bien été transmise à l’équipe.
            </p>
            <button
              type="button"
              className="primary-button"
              onClick={() => {
                setReceipt(null)
                setError('')
              }}
            >
              Envoyer une autre suggestion
            </button>
          </section>
        ) : (
          <form className="auth-form" onSubmit={onSubmit} aria-busy={busy}>
            {!!error && (
              <p className="feedback error" role="alert">
                {error}
              </p>
            )}

            <div className="portal-choice-block">
              <span className="portal-label">Élément concerné</span>
              <div className="portal-pills" role="group" aria-label="Élément concerné">
                {TARGET_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={target === opt.value}
                    className={`portal-pill ${target === opt.value ? 'active' : ''}`}
                    onClick={() => setTarget(opt.value)}
                    disabled={busy}
                  >
                    <Smartphone size={15} />
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="portal-choice-block">
              <span className="portal-label">Type de retour</span>
              <div className="portal-pills" role="group" aria-label="Type de retour">
                {KIND_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={kind === opt.value}
                    className={`portal-pill ${kind === opt.value ? 'active' : ''}`}
                    onClick={() => setKind(opt.value)}
                    disabled={busy}
                  >
                    {opt.value === 'bug' ? <Bug size={15} /> : <Lightbulb size={15} />}
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor={descriptionId}>Décrire le problème ou la suggestion</label>
              <textarea
                id={descriptionId}
                rows={4}
                required
                minLength={5}
                maxLength={4000}
                placeholder="Expliquez ce que vous avez constaté ou ce qui pourrait être amélioré…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={busy}
              />
            </div>

            <div className="field">
              <label htmlFor={solutionId}>Solution proposée (facultatif)</label>
              <textarea
                id={solutionId}
                rows={3}
                maxLength={4000}
                placeholder="Si vous avez une piste ou une proposition d’amélioration, notez-la ici…"
                value={proposedSolution}
                onChange={(e) => setProposedSolution(e.target.value)}
                disabled={busy}
              />
            </div>

            <div className="field">
              <label htmlFor={fileId}>Capture d’écran / Image (facultatif)</label>
              <input
                id={fileId}
                className="portal-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={onFileChange}
                disabled={busy}
              />
              <div className="portal-upload-box">
                {previewUrl ? (
                  <div className="portal-image-preview">
                    <img src={previewUrl} alt="Aperçu de la capture sélectionnée" />
                    <div>
                      <strong>{imageFile?.name}</strong>
                      <small>{imageFile ? `${Math.max(1, Math.round(imageFile.size / 1024))} Ko` : ''}</small>
                      <button type="button" className="text-button" onClick={clearImage} disabled={busy}>
                        <Trash2 size={15} />
                        Retirer l’image
                      </button>
                    </div>
                  </div>
                ) : (
                  <label htmlFor={fileId} className="portal-upload-trigger">
                    <ImagePlus size={20} />
                    <span>Ajouter une capture d’écran (PNG, JPEG ou WebP · max 5 Mo)</span>
                  </label>
                )}
              </div>
            </div>

            <button className="primary-button" disabled={busy}>
              {busy ? <LoaderCircle className="spinner" size={19} /> : <Send size={18} />}
              {busy ? 'Envoi en cours…' : 'Envoyer le retour'}
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
