import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import type { ToastState } from '../shared/types'

type ToastProps = {
  toast: ToastState
  onDismiss?: () => void
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast?.message) return null

  const Icon =
    toast.type === 'error'
      ? AlertCircle
      : toast.type === 'info'
        ? Info
        : CheckCircle2

  return (
    <div
      className={`toast toast-${toast.type}`}
      role={toast.type === 'error' ? 'alert' : 'status'}
      aria-live="polite"
    >
      <Icon size={16} />
      <span>{toast.message}</span>
      {onDismiss && (
        <button
          type="button"
          className="toast-close"
          onClick={onDismiss}
          aria-label="Fechar aviso"
        >
          <X size={14} />
        </button>
      )}
    </div>
  )
}
