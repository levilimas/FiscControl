import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../lib/api'
import { shortDate } from '../lib/format'
import { CATEGORY_LABELS, type Account, type Draft, type Nature, type Transaction } from '../lib/types'
import { Dialog, ErrorText, MoneyInput } from './ui'

const NATURES: [Nature, string][] = [
  ['gasto', 'Gasto'],
  ['renda', 'Renda'],
]

export function TransactionDialog({
  initial,
  original,
  accounts,
  onClose,
  onSaved,
}: {
  initial: Draft | Transaction
  /** Frase digitada, para conferir com o valor interpretado. */
  original?: string
  accounts: Account[]
  onClose: () => void
  onSaved: () => void
}) {
  const id = 'id' in initial ? initial.id : null
  const [form, setForm] = useState({
    accountId: 'accountId' in initial ? initial.accountId : accounts[0].id,
    nature: initial.nature,
    amountCents: initial.amountCents,
    description: initial.description,
    category: initial.category,
    date: initial.date,
  })
  // A mesma chave em toda tentativa: tocar duas vezes não lança em dobro. Se os
  // dados mudaram e a primeira tentativa tinha gravado, o servidor avisa.
  const [idempotencyKey] = useState(() => crypto.randomUUID())
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (changes: Partial<typeof form>) => setForm((f) => ({ ...f, ...changes }))

  const account = accounts.find((a) => a.id === form.accountId)

  function close() {
    // Fechar no meio do envio esconderia um lançamento que ainda pode ser gravado.
    if (busy) return
    // Depois de um erro, o servidor pode ter gravado: recarrega a lista.
    if (error) onSaved()
    else onClose()
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      onSaved()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  function save(e: FormEvent) {
    e.preventDefault()
    if (!form.amountCents) return setError('Informe o valor.')
    void run(() =>
      id
        ? api.patch(`/transactions/${id}`, form)
        : api.post('/transactions', form, { headers: { 'Idempotency-Key': idempotencyKey } }),
    )
  }

  return (
    <Dialog title={id ? 'Editar lançamento' : 'Confirmar lançamento'} onClose={close}>
      {original && <p className="-mt-2 mb-4 text-muted">Você escreveu: “{original}”</p>}
      <form onSubmit={save} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-paper p-1">
          {NATURES.map(([nature, label]) => (
            <button
              key={nature}
              type="button"
              aria-pressed={form.nature === nature}
              className="h-10 cursor-pointer rounded-lg font-medium text-muted aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-sm"
              onClick={() =>
                set({
                  nature,
                  category:
                    nature === 'renda'
                      ? 'renda'
                      : form.category === 'renda'
                        ? 'sem-categoria'
                        : form.category,
                })
              }
            >
              {label}
            </button>
          ))}
        </div>
        <MoneyInput label="Valor" cents={form.amountCents} onChange={(amountCents) => set({ amountCents })} />
        <label className="label">
          Descrição
          <input
            className="field"
            required
            maxLength={120}
            value={form.description}
            onChange={(e) => set({ description: e.target.value })}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          {form.nature === 'gasto' && (
            <label className="label">
              Categoria
              <select className="field" value={form.category} onChange={(e) => set({ category: e.target.value })}>
                {Object.entries(CATEGORY_LABELS)
                  .filter(([key]) => key !== 'renda')
                  .map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label className="label">
            Data
            <input
              className="field"
              type="date"
              required
              min="2000-01-01"
              max="2099-12-31"
              value={form.date}
              onChange={(e) => set({ date: e.target.value })}
            />
          </label>
        </div>
        {accounts.length > 1 && (
          <label className="label">
            Conta
            <select className="field" value={form.accountId} onChange={(e) => set({ accountId: e.target.value })}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {account && form.date < account.balanceDate && (
          <p className="text-sm text-muted">
            Não muda o saldo da conta: é anterior ao saldo que você informou em {shortDate(account.balanceDate)}.
          </p>
        )}
        <ErrorText>{error}</ErrorText>
        <div className="flex gap-2">
          <button className="btn flex-1" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar'}
          </button>
          <button type="button" className="btn-quiet" disabled={busy} onClick={close}>
            Cancelar
          </button>
        </div>
        {id && (
          <button
            type="button"
            className="btn-quiet w-full text-alert"
            disabled={busy}
            onClick={() =>
              confirmingDelete ? void run(() => api.delete(`/transactions/${id}`)) : setConfirmingDelete(true)
            }
          >
            {confirmingDelete ? 'Toque de novo para excluir' : 'Excluir lançamento'}
          </button>
        )}
      </form>
    </Dialog>
  )
}
