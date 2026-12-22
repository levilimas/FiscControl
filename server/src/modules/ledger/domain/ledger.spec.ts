import {
  daysBetween,
  monthRange,
  nextPayday,
  todayInSaoPaulo,
} from './calendar';
import { UnreadableEntryError } from './ledger';
import { parseQuickEntry } from './quick-entry';

const today = '2026-12-21';

describe('parseQuickEntry', () => {
  it.each([
    ['45,90 mercado', 4590, 'Mercado', 'mercado', 'gasto'],
    ['mercado 45.9', 4590, 'Mercado', 'mercado', 'gasto'],
    ['R$ 1.234,56 aluguel', 123456, 'Aluguel', 'moradia', 'gasto'],
    ['1.500 aluguel', 150000, 'Aluguel', 'moradia', 'gasto'],
    ['gastei 32 no ifood', 3200, 'Ifood', 'alimentacao', 'gasto'],
    ['2 pizzas 45,90', 4590, '2 pizzas', 'sem-categoria', 'gasto'],
    ['recebi 3.000 salário', 300000, 'Salário', 'renda', 'renda'],
    ['+200 freela', 20000, 'Freela', 'renda', 'renda'],
    ['paguei 800 salário da babá', 80000, 'Salário da babá', '', 'gasto'],
    ['0,05 bala', 5, 'Bala', 'sem-categoria', 'gasto'],
    ['30', 3000, 'Gasto', 'sem-categoria', 'gasto'],
    ['comprei 2 pizzas por 50 reais', 5000, '2 pizzas', '', 'gasto'],
    ['2 pizzas por 50', 5000, '2 pizzas', '', 'gasto'],
    ['2 pizzas 50', 5000, '2 pizzas', '', 'gasto'],
    ['gastei 50 em 2 pizzas', 5000, '2 pizzas', '', 'gasto'],
    ['45,90 por 2 pizzas', 4590, 'Por 2 pizzas', '', 'gasto'],
    ['aluguel 2 mil', 200_000, 'Aluguel', 'moradia', 'gasto'],
    ['aluguel 2 mil e 500', 250_000, 'Aluguel', 'moradia', 'gasto'],
    ['recebi 1,5 mil', 150_000, 'Renda', 'renda', 'renda'],
    ['R$ 2mil reais aluguel', 200_000, 'Aluguel', 'moradia', 'gasto'],
    ['5 milho', 500, 'Milho', 'sem-categoria', 'gasto'],
  ])('%s', (text, cents, description, category, nature) => {
    const draft = parseQuickEntry(text, today);
    expect(draft).toMatchObject({
      amountCents: cents,
      description,
      nature,
      date: today,
    });
    if (category) expect(draft.category).toBe(category);
  });

  it('entende ontem', () => {
    expect(parseQuickEntry('uber 23 ontem', '2027-01-01')).toMatchObject({
      date: '2026-12-31',
      description: 'Uber',
      category: 'transporte',
    });
  });

  it.each(['uber 23 anteontem', 'uber 23 antes de ontem'])(
    'entende "%s"',
    (text) => {
      expect(parseQuickEntry(text, '2027-01-01')).toMatchObject({
        date: '2026-12-30',
        description: 'Uber',
      });
    },
  );

  it.each(['mercado', '', '0 mercado', '99999999999999 casa'])(
    'recusa "%s"',
    (text) => {
      expect(() => parseQuickEntry(text, today)).toThrow(UnreadableEntryError);
    },
  );
});

describe('calendário', () => {
  it('usa o dia de São Paulo, não o do servidor', () => {
    expect(todayInSaoPaulo(new Date('2027-01-01T02:00:00Z'))).toBe(
      '2026-12-31',
    );
  });

  it.each([
    ['2026-12-21', 25, '2026-12-25'],
    ['2026-12-21', 5, '2027-01-05'],
    ['2026-12-21', 21, '2027-01-21'],
    ['2027-02-10', 31, '2027-02-28'],
    ['2027-01-31', 31, '2027-02-28'],
    ['2028-02-10', 30, '2028-02-29'],
  ])('salário depois de %s, dia %i: %s', (from, payday, expected) => {
    expect(nextPayday(from, payday)).toBe(expected);
  });

  it('fecha o mês de dezembro em janeiro', () => {
    expect(monthRange('2026-12')).toEqual({
      start: '2026-12-01',
      end: '2027-01-01',
    });
    expect(daysBetween('2026-12-21', '2027-01-05')).toBe(15);
  });
});
