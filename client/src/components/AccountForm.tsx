import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../lib/api'
import { shortDate } from '../lib/format'
import type { Account } from '../lib/types'
import { ErrorText, MoneyInput } from './ui'

export function AccountForm({ account, onSaved }: { account?: Account; onSaved: () => void }) {
  const [name, setName] = useState(account?.name ?? '')
  const [cents, setCents] = useState(Math.abs(account?.initialBalanceCents ?? 0))
  const [negative, setNegative] = useState((account?.initialBalanceCents ?? 0) < 0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const body = { name: name.trim(), initialBalanceCents: negative ? -cents : cents }
    try {
      await (account ? api.patch(`/accounts/${account.id}`, body) : api.post('/accounts', body))
      onSaved()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <label className="label">
        Nome da conta
        <input
          className="field"
          required
          maxLength={60}
          placeholder="Conta corrente"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <MoneyInput
        label={account ? `Saldo em ${shortDate(account.balanceDate)}` : 'Saldo de hoje'}
        cents={cents}
        onChange={setCents}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-5 accent-leaf"
          checked={negative}
          onChange={(e) => setNegative(e.target.checked)}
        />
        Esse saldo está no negativo
      </label>
      <ErrorText>{error}</ErrorText>
      <button className="btn w-full" disabled={busy}>
        {busy ? 'Salvando…' : 'Salvar conta'}
      </button>
    </form>
  )
}
