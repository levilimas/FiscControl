import {
  addDays,
  daysBetween,
  monthRange,
  nextPayday,
  todayInSaoPaulo,
} from '../domain/calendar';
import { NotFoundError, type TransactionInput } from '../domain/ledger';
import { parseQuickEntry } from '../domain/quick-entry';
import type { LedgerRepository } from './ledger.repository';

type AccountInput = { name: string; initialBalanceCents: number };

export class LedgerService {
  constructor(
    private readonly ledger: LedgerRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private today() {
    return todayInSaoPaulo(this.now());
  }

  accounts(userId: string) {
    return this.ledger.accounts(userId, this.today());
  }

  async createAccount(userId: string, input: AccountInput) {
    const id = await this.ledger.createAccount(userId, {
      ...input,
      balanceDate: this.today(),
    });
    return this.account(userId, id);
  }

  async updateAccount(
    userId: string,
    id: string,
    changes: Partial<AccountInput>,
  ) {
    const current = await this.account(userId, id);
    await this.ledger.updateAccount(userId, id, {
      name: changes.name ?? current.name,
      initialBalanceCents:
        changes.initialBalanceCents ?? current.initialBalanceCents,
    });
    return this.account(userId, id);
  }

  async deleteAccount(userId: string, id: string) {
    if (!(await this.ledger.deleteAccount(userId, id))) {
      throw new NotFoundError('Conta não encontrada');
    }
  }

  transactions(userId: string, month?: string) {
    const { start, end } = monthRange(month ?? this.today().slice(0, 7));
    return this.ledger.transactions(userId, start, end);
  }

  createTransaction(
    userId: string,
    input: TransactionInput,
    idempotencyKey: string | null,
  ) {
    return this.ledger.createTransaction(userId, input, idempotencyKey);
  }

  async updateTransaction(
    userId: string,
    id: string,
    changes: Partial<TransactionInput>,
  ) {
    const current = await this.ledger.transaction(userId, id);
    const updated =
      current &&
      (await this.ledger.updateTransaction(userId, id, {
        ...current,
        ...changes,
      }));
    if (!updated) throw new NotFoundError('Lançamento não encontrado');
    return updated;
  }

  async deleteTransaction(userId: string, id: string) {
    if (!(await this.ledger.deleteTransaction(userId, id))) {
      throw new NotFoundError('Lançamento não encontrado');
    }
  }

  /** Só interpreta. Nada é gravado sem a confirmação do usuário. */
  quickDraft(text: string) {
    return parseQuickEntry(text, this.today());
  }

  async monthly(userId: string, month?: string) {
    const ref = month ?? this.today().slice(0, 7);
    const { start, end } = monthRange(ref);
    const totals = await this.ledger.totals(userId, start, end);
    const sum = (nature: string) =>
      totals
        .filter((t) => t.nature === nature)
        .reduce((total, t) => total + t.totalCents, 0);
    return {
      month: ref,
      incomeCents: sum('renda'),
      expenseCents: sum('gasto'),
      byCategory: totals
        .filter((t) => t.nature === 'gasto')
        .map(({ category, totalCents }) => ({ category, totalCents })),
    };
  }

  /**
   * Saldo de hoje menos os gastos já lançados com data até o dia do salário,
   * inclusive: a conta pode ser debitada antes de ele cair. Renda futura não
   * conta: só vale o dinheiro que já entrou.
   */
  async available(userId: string) {
    const today = this.today();
    const [accounts, payday] = await Promise.all([
      this.ledger.accounts(userId, today),
      this.ledger.payday(userId),
    ]);
    const balanceCents = accounts.reduce((sum, a) => sum + a.balanceCents, 0);
    if (payday === null) {
      return { today, balanceCents, payday: null, untilPayday: null };
    }

    const nextPaydayDate = nextPayday(today, payday);
    const upcoming = await this.ledger.totals(
      userId,
      addDays(today, 1),
      addDays(nextPaydayDate, 1),
    );
    const scheduledCents = upcoming
      .filter((t) => t.nature === 'gasto')
      .reduce((sum, t) => sum + t.totalCents, 0);
    const availableCents = balanceCents - scheduledCents;
    const days = daysBetween(today, nextPaydayDate);
    return {
      today,
      balanceCents,
      payday,
      untilPayday: {
        date: nextPaydayDate,
        days,
        scheduledCents,
        availableCents,
        perDayCents: Math.max(0, Math.floor(availableCents / days)),
      },
    };
  }

  setPayday(userId: string, payday: number) {
    return this.ledger.setPayday(userId, payday);
  }

  private async account(userId: string, id: string) {
    const found = (await this.accounts(userId)).find((a) => a.id === id);
    if (!found) throw new NotFoundError('Conta não encontrada');
    return found;
  }
}
