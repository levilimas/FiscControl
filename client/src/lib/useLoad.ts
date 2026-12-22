import { useCallback, useEffect, useState } from 'react'
import { api, errorMessage } from './api'

/** Busca várias rotas juntas. A lista de rotas define quando buscar de novo. */
export function useLoad<T extends unknown[]>(...paths: string[]) {
  const key = paths.join('|')
  const [version, setVersion] = useState(0)
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key })

  useEffect(() => {
    let current = true
    Promise.all(key.split('|').map((path) => api.get(path)))
      .then((all) => current && setState({ key, data: all.map((r) => r.data) as T }))
      .catch((error) => current && setState({ key, error: errorMessage(error) }))
    return () => {
      current = false
    }
  }, [key, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const fresh = state.key === key ? state : undefined
  return { data: fresh?.data, error: fresh?.error, reload }
}
