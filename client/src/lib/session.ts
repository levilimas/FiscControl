import { createContext, useContext } from 'react'
import type { User } from './types'

export interface Session {
  user: User
  logout: () => Promise<void>
}

export const SessionContext = createContext<Session | null>(null)

export function useSession(): Session {
  const session = useContext(SessionContext)
  if (!session) throw new Error('useSession fora de uma sessão')
  return session
}
