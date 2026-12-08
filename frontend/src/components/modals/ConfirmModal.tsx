import { useEffect } from 'react'
import { AlertTriangle, X } from 'lucide-react'

type ConfirmModalProps = {
  title: string
  message: string
  confirmLabel?: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmModal({
  title,
  message,
  confirmLabel = 'Confirmar',
  danger = true,
  busy = false,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  return (
    <div
      className="backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      onMouseDown={e => e.target === e.currentTarget && !busy && onClose()}
    >
      <section className="modal modal-compact">
        <div className="modal-top">
          <div className="confirm-head">
            <span className={danger ? 'confirm-icon danger' : 'confirm-icon'}>
              <AlertTriangle size={18} />
            </span>
            <div>
              <p className="login-overline">CONFIRMAÇÃO</p>
              <h2 id="confirm-title">{title}</h2>
            </div>
          </div>
          <button
            type="button"
            className="icon"
            onClick={onClose}
            disabled={busy}
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <p className="confirm-message">{message}</p>

        <div className="modal-actions">
          <button
            type="button"
            className="btn secondary"
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={danger ? 'btn danger-solid' : 'btn primary'}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Processando...' : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}
