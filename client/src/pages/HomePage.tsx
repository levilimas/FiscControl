import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AccountForm } from '../components/AccountForm'
import { PaydayForm } from '../components/PaydayForm'
import { TransactionDialog } from '../components/TransactionDialog'
import { TransactionList } from '../components/TransactionList'
import { ErrorText, LoadState } from '../components/ui'
import { api, errorMessage } from '../lib/api'
import { money, monthName, shortDate } from '../lib/format'
import {
  CATEGORY_LABELS,
  type Account,
  type Available,
  type Draft,
  type Monthly,
  type Transaction,
} from '../lib/types'
import { useLoad } from '../lib/useLoad'

export function HomePage() {
  const { data, error, reload } = useLoad<[Account[], Available, Monthly, Transaction[]]>(
    '/accounts',
    '/summary/available',
    '/summary/monthly',
    '/transactions',
  )
  const [open, setOpen] = useState<{ initial: Draft | Transaction; original?: string } | null>(null)

  if (!data) return <LoadState error={error} onRetry={reload} />
  const [accounts, available, monthly, transactions] = data

  if (!accounts.length) {
    return (
      <section className="card">
        <h1 className="text-xl font-bold">Comece pela sua conta principal</h1>
        <p className="mt-1 mb-5 text-muted">Olhe o saldo no app do banco e copie aqui.</p>
        <AccountForm onSaved={reload} />
      </section>
    )
  }

  return (
    <div className="space-y-5">
      <Hero available={available} onSaved={reload} />
      <QuickEntry onDraft={(initial, original) => setOpen({ initial, original })} />
      <MonthCard monthly={monthly} />
      <section className="card">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold">Lançamentos do mês</h2>
          <Link to="/transacoes" className="font-medium text-leaf underline-offset-4 hover:underline">
            Ver todos
          </Link>
        </div>
        {transactions.length ? (
          <TransactionList items={transactions.slice(0, 5)} onSelect={(initial) => setOpen({ initial })} />
        ) : (
          <p className="mt-2 text-muted">Nada por aqui ainda. Escreva o último gasto que você lembra.</p>
        )}
      </section>
      {open && (
        <TransactionDialog
          {...open}
          accounts={accounts}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null)
            reload()
          }}
        />
      )}
    </div>
  )
}

function Hero({ available, onSaved }: { available: Available; onSaved: () => void }) {
  const { untilPayday, balanceCents } = available
  if (!untilPayday) {
    return (
      <section className="card">
        <p className="text-muted">Saldo de hoje</p>
        <p className="text-4xl font-bold tracking-tight tabular-nums">{money(balanceCents)}</p>
        <p className="mt-5 mb-2">Quando cai o salário? Com isso dá para dizer quanto está livre por dia.</p>
        <PaydayForm payday={null} onSaved={onSaved} />
      </section>
    )
  }
  const short = untilPayday.availableCents < 0
  const amount = money(Math.abs(untilPayday.availableCents))
  return (
    <section className="rounded-2xl bg-pine p-6 text-white">
      <h1 className="text-mint">{short ? 'Faltam até o salário' : 'Livre até o salário'}</h1>
      <p
        className={`mt-1 font-bold tracking-tight tabular-nums ${amount.length > 12 ? 'text-3xl' : 'text-5xl max-[380px]:text-4xl'}`}
      >
        {amount}
      </p>
      <p className="mt-3 text-lg">
        {short ? (
          `O salário cai em ${shortDate(untilPayday.date)}.`
        ) : (
          <>
            <strong className="tabular-nums">{money(untilPayday.perDayCents)}</strong> por dia até{' '}
            {shortDate(untilPayday.date)}
          </>
        )}
      </p>
      <p className="mt-4 border-t border-white/15 pt-4 text-sm text-white/80">
        Saldo de {money(balanceCents)}
        {untilPayday.scheduledCents > 0 && `, menos ${money(untilPayday.scheduledCents)} já agendados`}. Contas
        fixas só entram se você lançar com a data do vencimento.
      </p>
    </section>
  )
}

function QuickEntry({ onDraft }: { onDraft: (draft: Draft, text: string) => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { data } = await api.post<Draft>('/transactions/quick', { text })
      onDraft(data, text)
      setText('')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="card">
      <label className="font-bold" htmlFor="quick">
        O que você gastou ou recebeu?
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="quick"
          className="field mt-0 flex-1"
          required
          maxLength={200}
          autoComplete="off"
          enterKeyHint="go"
          placeholder="45,90 mercado"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="btn" disabled={busy}>
          Lançar
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  )
}

function MonthCard({ monthly }: { monthly: Monthly }) {
  const top = monthly.byCategory[0]?.totalCents ?? 0
  return (
    <section className="card">
      <h2 className="font-bold first-letter:uppercase">{monthName(monthly.month)}</h2>
      <dl className="mt-3 grid grid-cols-2 gap-4">
        <div>
          <dt className="text-sm text-muted">Entrou</dt>
          <dd className="text-xl font-semibold text-leaf tabular-nums">{money(monthly.incomeCents)}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Saiu</dt>
          <dd className="text-xl font-semibold tabular-nums">{money(monthly.expenseCents)}</dd>
        </div>
      </dl>
      {top > 0 && (
        <ul className="mt-5 space-y-3">
          {monthly.byCategory.map(({ category, totalCents }) => (
            <li key={category}>
              <div className="flex justify-between text-sm">
                <span>{CATEGORY_LABELS[category] ?? category}</span>
                <span className="tabular-nums">{money(totalCents)}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-paper">
                <div className="h-2 rounded-full bg-leaf" style={{ width: `${(totalCents / top) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
