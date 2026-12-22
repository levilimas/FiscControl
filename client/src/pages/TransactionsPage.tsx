import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { TransactionDialog } from '../components/TransactionDialog'
import { TransactionList } from '../components/TransactionList'
import { LoadState } from '../components/ui'
import { monthName, shiftMonth, todayInSaoPaulo } from '../lib/format'
import type { Account, Transaction } from '../lib/types'
import { useLoad } from '../lib/useLoad'

export function TransactionsPage() {
  const [month, setMonth] = useState(() => todayInSaoPaulo().slice(0, 7))
  const { data, error, reload } = useLoad<[Account[], Transaction[]]>(
    '/accounts',
    `/transactions?month=${month}`,
  )
  const [editing, setEditing] = useState<Transaction | null>(null)

  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <button className="btn-quiet" aria-label="Mês anterior" onClick={() => setMonth(shiftMonth(month, -1))}>
          <ChevronLeft />
        </button>
        <h1 className="text-xl font-bold first-letter:uppercase">{monthName(month)}</h1>
        <button className="btn-quiet" aria-label="Próximo mês" onClick={() => setMonth(shiftMonth(month, 1))}>
          <ChevronRight />
        </button>
      </div>
      {!data ? (
        <LoadState error={error} onRetry={reload} />
      ) : (
        <section className="card">
          {data[1].length ? (
            <TransactionList items={data[1]} onSelect={setEditing} />
          ) : (
            <p className="text-muted">Nenhum lançamento neste mês.</p>
          )}
        </section>
      )}
      {data && editing && (
        <TransactionDialog
          initial={editing}
          accounts={data[0]}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
          }}
        />
      )}
    </>
  )
}
