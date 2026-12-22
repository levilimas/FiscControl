import { useState, type FormEvent } from 'react'
import { changePassword, errorMessage } from '../lib/api'
import { useSession } from '../lib/session'
import { Dialog, ErrorText, ShowPassword } from './ui'

export function PasswordDialog({ onClose }: { onClose: () => void }) {
  const { user } = useSession()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [status, setStatus] = useState<{ busy?: boolean; done?: boolean; error?: string }>({})

  async function save(e: FormEvent) {
    e.preventDefault()
    setStatus({ busy: true })
    try {
      await changePassword({ currentPassword, newPassword })
      setStatus({ done: true })
    } catch (error) {
      setStatus({ error: errorMessage(error) })
    }
  }

  if (status.done) {
    return (
      <Dialog title="Senha trocada" onClose={onClose}>
        <p role="status">
          Os outros aparelhos foram desconectados. Em até 15 minutos, todos vão pedir a senha nova.
        </p>
        <button className="btn mt-4 w-full" onClick={onClose}>
          Entendi
        </button>
      </Dialog>
    )
  }

  return (
    <Dialog title="Trocar senha" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        {/* Diz ao gerenciador de senhas qual conta atualizar. */}
        <input hidden readOnly autoComplete="username" value={user.email} />
        <label className="label">
          Senha atual
          <input
            className="field"
            type={shown ? 'text' : 'password'}
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        </label>
        <label className="label">
          Nova senha
          <input
            className="field"
            type={shown ? 'text' : 'password'}
            autoComplete="new-password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <span className="mt-1 block font-normal">Pelo menos 8 caracteres.</span>
        </label>
        <ShowPassword shown={shown} onChange={setShown} />
        <ErrorText>{status.error}</ErrorText>
        <div className="flex gap-2">
          <button className="btn flex-1" disabled={status.busy}>
            {status.busy ? 'Salvando…' : 'Trocar senha'}
          </button>
          <button type="button" className="btn-quiet" onClick={onClose}>
            Cancelar
          </button>
        </div>
      </form>
    </Dialog>
  )
}
