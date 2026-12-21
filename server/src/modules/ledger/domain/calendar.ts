const DAY_MS = 24 * 60 * 60 * 1000;

const toUtc = (date: string) => new Date(`${date}T00:00:00Z`);
const format = (date: Date) => date.toISOString().slice(0, 10);

/** O dia de hoje em São Paulo, seja qual for o fuso do servidor. */
export function todayInSaoPaulo(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function addDays(date: string, days: number): string {
  return format(new Date(toUtc(date).getTime() + days * DAY_MS));
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / DAY_MS);
}

export function monthRange(month: string): { start: string; end: string } {
  const [year, monthNumber] = month.split('-').map(Number);
  return {
    start: `${month}-01`,
    end: format(new Date(Date.UTC(year, monthNumber, 1))),
  };
}

/** Próximo salário depois de hoje. Dia 31 vira o último dia em meses curtos. */
export function nextPayday(today: string, payday: number): string {
  const [year, month] = today.split('-').map(Number);
  const inMonth = (offset: number) => {
    const last = new Date(Date.UTC(year, month + offset, 0)).getUTCDate();
    return format(
      new Date(Date.UTC(year, month - 1 + offset, Math.min(payday, last))),
    );
  };
  const current = inMonth(0);
  return current > today ? current : inMonth(1);
}
