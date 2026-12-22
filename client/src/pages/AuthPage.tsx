import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { ErrorText, ShowPassword } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import type { User } from '../lib/types'

type Fields = { name: string; email: string; password: string }

export function AuthPage({
  mode,
  onSignedIn,
}: {
  mode: 'login' | 'register'
  onSignedIn: (user: User, accessToken: string) => void
}) {
  const isRegister = mode === 'register'
  const [error, setError] = useState<string | null>(null)
  const [shown, setShown] = useState(false)
  const { register, handleSubmit, formState } = useForm<Fields>({ shouldUnregister: true })

  const submit = handleSubmit(async (fields) => {
    setError(null)
    try {
      const { data } = await api.post<{ user: User; accessToken: string }>(`/auth/${mode}`, fields)
      onSignedIn(data.user, data.accessToken)
    } catch (e) {
      setError(errorMessage(e))
    }
  })

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <img src="/icon.svg" alt="" className="mb-6 size-14 rounded-2xl" />
      <h1 className="text-3xl font-bold tracking-tight text-balance">Quanto está livre até o salário?</h1>
      <p className="mt-2 mb-8 text-muted">
        O FiscControl responde com um número. Lance um gasto escrevendo “45,90 mercado”.
      </p>
      <form onSubmit={submit} className="space-y-4">
        {isRegister && (
          <label className="label">
            Nome
            <input className="field" autoComplete="name" required maxLength={120} {...register('name')} />
          </label>
        )}
        <label className="label">
          E-mail
          <input className="field" type="email" autoComplete="email" required {...register('email')} />
        </label>
        <label className="label">
          Senha
          <input
            className="field"
            type={shown ? 'text' : 'password'}
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            required
            minLength={isRegister ? 8 : undefined}
            {...register('password')}
          />
          {isRegister && (
            <span className="mt-1 block font-normal">
              Pelo menos 8 caracteres. Senhas comuns são recusadas; uma frase longa funciona bem. Guarde bem:
              ainda não dá para recuperar a senha.
            </span>
          )}
        </label>
        <ShowPassword shown={shown} onChange={setShown} />
        <ErrorText>{error}</ErrorText>
        <button className="btn w-full" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? 'Aguarde…' : isRegister ? 'Criar conta' : 'Entrar'}
        </button>
      </form>
      <Link className="btn-quiet mt-3" to={isRegister ? '/login' : '/cadastro'}>
        {isRegister ? 'Já tenho conta' : 'Criar uma conta'}
      </Link>
    </main>
  )
}
