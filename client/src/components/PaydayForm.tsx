import { useState, type FormEvent } from 'react'
import { api, errorMessage } from '../lib/api'
import { ErrorText } from './ui'

export function PaydayForm({ payday, onSaved }: { payday: number | null; onSaved: () => void }) {
  const [value, setValue] = useState(String(payday ?? ''))
  const [status, setStatus] = useState<{ busy?: boolean; error?: string }>({})

  async function save(e: FormEvent) {
    e.preventDefault()
    setStatus({ busy: true })
    try {
      await api.patch('/me/settings', { payday: Number(value) })
      setStatus({})
      onSaved()
    } catch (error) {
      setStatus({ error: errorMessage(error) })
    }
  }

  return (
    <form onSubmit={save}>
      <div className="flex items-end gap-2">
        <label className="label flex-1">
          Dia do salário
          <input
            className="field"
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            required
            placeholder="5"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
        <button className="btn" disabled={status.busy}>
          Salvar
        </button>
      </div>
      <ErrorText>{status.error}</ErrorText>
    </form>
  )
}
