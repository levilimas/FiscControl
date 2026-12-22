import { useState } from 'react'
import { AccountForm } from '../components/AccountForm'
import { PasswordDialog } from '../components/PasswordDialog'
import { PaydayForm } from '../components/PaydayForm'
import { Dialog, ErrorText, LoadState } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { money } from '../lib/format'
import { useSession } from '../lib/session'
import type { Account, Available } from '../lib/types'
import { useLoad } from '../lib/useLoad'

export function AccountsPage() {
  const { user, logout } = useSession()
  const { data, error, reload } = useLoad<[Account[], Available]>('/accounts', '/summary/available')
  const [open, setOpen] = useState<Account | 'new' | null>(null)
  const [changingPassword, setChangingPassword] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  if (!data) return <LoadState error={error} onRetry={reload} />
  const [accounts, available] = data
  const close = () => {
    setOpen(null)
    setActionError(null)
  }

  async function attempt(action: () => Promise<unknown>) {
    setActionError(null)
    try {
      await action()
      return true
    } catch (e) {
      setActionError(errorMessage(e))
      return false
    }
  }

  return (
    <div className="space-y-5">
      <section className="card">
        <h1 className="text-xl font-bold">Contas</h1>
        <ul className="mt-2 divide-y divide-line">
          {accounts.map((account) => (
            <li key={account.id}>
              <button
                className="flex w-full cursor-pointer justify-between gap-4 py-4 text-left"
                onClick={() => setOpen(account)}
              >
                <span className="truncate font-medium">{account.name}</span>
                <span className="shrink-0 font-semibold tabular-nums">{money(account.balanceCents)}</span>
              </button>
            </li>
          ))}
        </ul>
        <button className="btn mt-2 w-full" onClick={() => setOpen('new')}>
          Adicionar conta
        </button>
      </section>
      <section className="card">
        <PaydayForm key={available.payday} payday={available.payday} onSaved={reload} />
      </section>
      <section className="card">
        <p className="font-medium">{user.name}</p>
        <p className="truncate text-muted">{user.email}</p>
        {!open && <ErrorText>{actionError}</ErrorText>}
        <div className="-mx-4 mt-2 flex justify-between">
          <button className="btn-quiet" onClick={() => setChangingPassword(true)}>
            Trocar senha
          </button>
          <button className="btn-quiet" onClick={() => void attempt(logout)}>
            Sair
          </button>
        </div>
      </section>
      {changingPassword && <PasswordDialog onClose={() => setChangingPassword(false)} />}
      {open && (
        <Dialog title={open === 'new' ? 'Nova conta' : 'Editar conta'} onClose={close}>
          <AccountForm
            account={open === 'new' ? undefined : open}
            onSaved={() => {
              close()
              reload()
            }}
          />
          <ErrorText>{actionError}</ErrorText>
          <div className="mt-2 flex justify-between">
            <button className="btn-quiet" onClick={close}>
              Cancelar
            </button>
            {open !== 'new' && (
              <button
                className="btn-quiet text-alert"
                onClick={async () => {
                  if (await attempt(() => api.delete(`/accounts/${open.id}`))) {
                    close()
                    reload()
                  }
                }}
              >
                Excluir conta
              </button>
            )}
          </div>
        </Dialog>
      )}
    </div>
  )
}
