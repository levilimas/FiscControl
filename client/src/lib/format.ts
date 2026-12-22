const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export const money = (cents: number) => brl.format(cents / 100)

const utc = (date: string) => new Date(`${date}T00:00:00Z`)

export const shortDate = (date: string) =>
  utc(date).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', timeZone: 'UTC' })

export const monthName = (month: string) =>
  utc(`${month}-01`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export function shiftMonth(month: string, by: number) {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + by, 1)).toISOString().slice(0, 7)
}

export const todayInSaoPaulo = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
