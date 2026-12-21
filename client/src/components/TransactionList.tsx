import { money, shortDate } from '../lib/format'
import { CATEGORY_LABELS, type Transaction } from '../lib/types'

export function TransactionList({
  items,
  onSelect,
}: {
  items: Transaction[]
  onSelect: (transaction: Transaction) => void
}) {
  return (
    <ul className="divide-y divide-line">
      {items.map((t) => (
        <li key={t.id}>
          <button
            className="flex w-full cursor-pointer items-center justify-between gap-4 py-3 text-left"
            onClick={() => onSelect(t)}
          >
            <span className="min-w-0">
              <span className="block truncate font-medium">{t.description}</span>
              <span className="block text-sm text-muted">
                {shortDate(t.date)}, {CATEGORY_LABELS[t.category] ?? t.category}
              </span>
            </span>
            <span className={`shrink-0 font-semibold tabular-nums ${t.nature === 'renda' ? 'text-leaf' : ''}`}>
              {t.nature === 'renda' ? '+' : '−'} {money(t.amountCents)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
