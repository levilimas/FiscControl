export type Nature = 'renda' | 'gasto'

export interface User {
  id: string
  email: string
  name: string
}

export interface Account {
  id: string
  name: string
  initialBalanceCents: number
  /** Lançamento anterior a este dia não muda o saldo. */
  balanceDate: string
  balanceCents: number
}

export interface Draft {
  nature: Nature
  amountCents: number
  description: string
  category: string
  date: string
}

export interface Transaction extends Draft {
  id: string
  accountId: string
}

export interface Monthly {
  month: string
  incomeCents: number
  expenseCents: number
  byCategory: { category: string; totalCents: number }[]
}

export interface Available {
  today: string
  balanceCents: number
  payday: number | null
  untilPayday: {
    date: string
    days: number
    scheduledCents: number
    availableCents: number
    perDayCents: number
  } | null
}

export const CATEGORY_LABELS: Record<string, string> = {
  mercado: 'Mercado',
  alimentacao: 'Alimentação',
  transporte: 'Transporte',
  moradia: 'Moradia',
  saude: 'Saúde',
  lazer: 'Lazer',
  compras: 'Compras',
  educacao: 'Educação',
  assinaturas: 'Assinaturas',
  renda: 'Renda',
  'sem-categoria': 'Sem categoria',
}
