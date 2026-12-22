import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'

const baseURL = '/api/v1'
// Fora do api, para a renovação não passar pelo interceptor.
const auth = axios.create({ baseURL, timeout: 30_000 })
export const api = axios.create({ baseURL, timeout: 30_000 })

let accessToken: string | null = null
let refreshing: Promise<void> | null = null
let onSessionLost = () => {}

export const setAccessToken = (token: string | null) => {
  accessToken = token
}
export const setSessionLostHandler = (handler: () => void) => {
  onSessionLost = handler
}

/** O id do usuário dentro do access token. */
function ownerOf(token: string): string {
  const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
  return (JSON.parse(atob(payload)) as { sub: string }).sub
}

/** Quem troca o cookie de refresh passa por aqui, uma aba por vez. O lock não é reentrante. */
async function withCookieLock(task: () => Promise<void>) {
  if (navigator.locks) await navigator.locks.request('fc-refresh', task)
  else await task()
}

/**
 * Uma renovação por vez, inclusive entre abas: o refresh token vale uma vez,
 * e reusar um token antigo conta como roubo e derruba a sessão.
 */
export function refreshSession(): Promise<void> {
  const rotate = async () => {
    const { data } = await auth.post<{ accessToken: string }>('/auth/refresh')
    // O cookie é de todas as abas: outra pode ter entrado com outra conta, e
    // repetir o pedido gravaria os dados deste usuário na conta do outro.
    if (accessToken && ownerOf(accessToken) !== ownerOf(data.accessToken)) {
      onSessionLost()
      throw new Error('A sessão agora é de outro usuário')
    }
    accessToken = data.accessToken
  }
  if (refreshing) return refreshing
  refreshing = withCookieLock(rotate).finally(() => {
    refreshing = null
  })
  return refreshing
}

/** Renova a sessão e, se ela acabou de vez, avisa o app. */
async function renewSession() {
  try {
    await refreshSession()
  } catch (error) {
    if (isUnauthorized(error)) onSessionLost()
    throw error
  }
}

export async function changePassword(body: { currentPassword: string; newPassword: string }) {
  // Usa o auth, sem interceptor: renovar com o lock na mão travaria.
  const change = () =>
    withCookieLock(async () => {
      const headers = { Authorization: `Bearer ${accessToken}` }
      const { data } = await auth.post<{ accessToken: string }>('/me/password', body, { headers })
      setAccessToken(data.accessToken)
    })
  try {
    await change()
  } catch (error) {
    if (!isUnauthorized(error)) throw error
    await renewSession()
    await change()
  }
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

api.interceptors.response.use(undefined, async (error: AxiosError) => {
  const config = error.config as (InternalAxiosRequestConfig & { retried?: boolean }) | undefined
  const isLogin = config?.url === '/auth/login'
  if (error.response?.status !== 401 || !config || config.retried || isLogin) throw error
  await renewSession()
  config.retried = true
  return api.request(config)
})

export const isUnauthorized = (error: unknown) =>
  axios.isAxiosError(error) && error.response?.status === 401

/** Os erros de domínio já chegam em português; os demais ganham um texto fixo. */
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError<{ type?: string; title?: string }>(error)) {
    const problem = error.response?.data
    if (problem?.type?.startsWith('/errors/') && problem.title) return problem.title
    if (error.response?.status === 400) return 'Confira os campos e tente de novo.'
    if (!error.response) return 'Sem conexão com o servidor. Tente de novo.'
  }
  return 'Algo deu errado do nosso lado. Tente de novo.'
}
