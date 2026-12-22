import { useEffect, useRef, type ReactNode } from 'react'
import { money } from '../lib/format'

export function ErrorText({ children }: { children?: string | null }) {
  return children ? (
    <p role="alert" className="text-sm font-medium text-alert">
      {children}
    </p>
  ) : null
}

export function LoadState({ error, onRetry }: { error?: string; onRetry: () => void }) {
  if (!error) return <p className="py-16 text-center text-muted">Carregando…</p>
  return (
    <div className="py-16 text-center">
      <ErrorText>{error}</ErrorText>
      <button className="btn mt-4" onClick={onRetry}>
        Tentar de novo
      </button>
    </div>
  )
}

/** Os dígitos entram pela direita, como em maquininha de cartão. */
export function MoneyInput({
  label,
  cents,
  onChange,
  autoFocus,
}: {
  label: string
  cents: number
  onChange: (cents: number) => void
  autoFocus?: boolean
}) {
  return (
    <label className="label">
      {label}
      <input
        className="field text-lg font-semibold tabular-nums"
        inputMode="numeric"
        autoFocus={autoFocus}
        value={money(cents)}
        onSelect={(e) => {
          // Cursor sempre no fim; senão o dígito entra no meio do valor.
          const input = e.currentTarget
          const end = input.value.length
          if (input.selectionStart === input.selectionEnd && input.selectionEnd !== end) {
            input.setSelectionRange(end, end)
          }
        }}
        onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '').slice(0, 11)))}
      />
    </label>
  )
}

export function Dialog({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClose={() => {
        // O segundo Esc seguido fecha sem passar pelo onCancel. Reabre, e quem
        // decide se fecha continua sendo o onClose de quem usa.
        const dialog = ref.current
        if (!dialog || dialog.open) return
        dialog.showModal()
        onClose()
      }}
      className="m-auto mb-0 max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 text-ink backdrop:bg-pine/50 sm:mb-auto sm:rounded-3xl"
    >
      <h2 className="mb-4 text-xl font-bold">{title}</h2>
      {children}
    </dialog>
  )
}

/** Sem recuperação de senha, um erro de digitação trancaria a pessoa fora. */
export function ShowPassword({ shown, onChange }: { shown: boolean; onChange: (shown: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        className="size-5 accent-leaf"
        checked={shown}
        onChange={(e) => onChange(e.target.checked)}
      />
      Mostrar senha
    </label>
  )
}
