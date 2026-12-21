import { House, List, Wallet } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { LoadState } from './components/ui'
import { api, errorMessage, isUnauthorized, refreshSession, setAccessToken, setSessionLostHandler } from './lib/api'
import { SessionContext } from './lib/session'
import type { User } from './lib/types'
import { AccountsPage } from './pages/AccountsPage'
import { AuthPage } from './pages/AuthPage'
import { HomePage } from './pages/HomePage'
import { TransactionsPage } from './pages/TransactionsPage'

const NAV = [
  { to: '/inicio', label: 'Início', Icon: House },
  { to: '/transacoes', label: 'Lançamentos', Icon: List },
  { to: '/contas', label: 'Contas', Icon: Wallet },
]

export default function App() {
  /** undefined: ainda descobrindo se há sessão. */
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [error, setError] = useState<string>()

  const signOut = useCallback(() => {
    setAccessToken(null)
    setUser(null)
  }, [])

  const restore = useCallback(
    () =>
      refreshSession()
        .then(() => api.get<User>('/me'))
        .then(({ data }) => setUser(data))
        // Sem rede não é o mesmo que sem sessão: aí oferece tentar de novo.
        .catch((e) => (isUnauthorized(e) ? signOut() : setError(errorMessage(e)))),
    [signOut],
  )

  useEffect(() => {
    setSessionLostHandler(signOut)
    void restore()
  }, [restore, signOut])

  const session = useMemo(
    () =>
      user && {
        user,
        logout: async () => {
          await api.post('/auth/logout')
          signOut()
        },
      },
    [user, signOut],
  )

  if (user === undefined) {
    return (
      <LoadState
        error={error}
        onRetry={() => {
          setError(undefined)
          void restore()
        }}
      />
    )
  }

  if (!session) {
    const onSignedIn = (signedIn: User, accessToken: string) => {
      setAccessToken(accessToken)
      setUser(signedIn)
    }
    return (
      <Routes>
        <Route path="/login" element={<AuthPage key="login" mode="login" onSignedIn={onSignedIn} />} />
        <Route path="/cadastro" element={<AuthPage key="register" mode="register" onSignedIn={onSignedIn} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }

  return (
    <SessionContext value={session}>
      <main className="mx-auto max-w-xl px-4 pt-6 pb-28">
        <Routes>
          <Route path="/inicio" element={<HomePage />} />
          <Route path="/transacoes" element={<TransactionsPage />} />
          <Route path="/contas" element={<AccountsPage />} />
          <Route path="*" element={<Navigate to="/inicio" replace />} />
        </Routes>
      </main>
      <nav className="fixed inset-x-0 bottom-0 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-xl">
          {NAV.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className="flex h-16 flex-1 flex-col items-center justify-center gap-1 text-sm text-muted aria-[current=page]:font-semibold aria-[current=page]:text-leaf"
            >
              <Icon size={22} aria-hidden />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
    </SessionContext>
  )
}
