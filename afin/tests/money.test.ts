import { describe, expect, it } from 'vitest';
import { amountTextToMinor, displayAmountText, pressAmountKey, type AmountKey } from '@/domain/amount-input';
import { addMonths, dayLabel, weekdayIndex, wholeMonthsBetween } from '@/domain/dates';
import { formatAmount, formatMoney } from '@/domain/money';

const type = (...keys: AmountKey[]): number => amountTextToMinor(keys.reduce<string>((text, key) => pressAmountKey(text, key), ''));

describe('summa kiritish', () => {
  it.each<[AmountKey[], number]>([
    [['1', '8', '6', 'ming'], 186_000],
    [['1', ',', '5', 'mln'], 1_500_000],
    [['2', '5', '000'], 25_000],
    [['mln'], 1_000_000],
    [['1', ',', '2', '5', '5', 'mln'], 1_255_000],
    [['5', 'delete'], 0],
    [['0', '7'], 7],
    [['000', '4'], 4],
    [['9', 'mln', 'mln'], 9_000_000],
  ])('%j', (keys, som) => expect(type(...keys)).toBe(som * 100));
  it('koʻrsatish', () => expect(displayAmountText('1234567,5')).toBe('1\u00a0234\u00a0567,5'));
});

describe('koʻrinish va sana', () => {
  it('summa', () => {
    expect(formatAmount(-2_000_000_00)).toBe('−2\u00a0000\u00a0000');
    expect(formatAmount(1_700_000_00, 'UZS', { signed: true })).toBe('+1\u00a0700\u00a0000');
    expect(formatMoney(20_50, 'USD')).toBe('20,50\u00a0dollar');
    expect(formatAmount(-20)).toBe('0');
  });
  it('sana', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-05', 1)).toBe('2027-01-05');
    expect(wholeMonthsBetween('2026-01-31', '2026-02-28')).toBe(1);
    expect(wholeMonthsBetween('2026-01-31', '2026-02-27')).toBe(0);
    expect(weekdayIndex('2026-12-27')).toBe(6);
    expect(dayLabel('2026-12-26', '2026-12-27')).toBe('Kecha');
    expect(dayLabel('2026-12-25', '2026-12-27')).toBe('25-dekabr');
  });
});
