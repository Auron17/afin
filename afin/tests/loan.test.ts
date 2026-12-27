import { describe, expect, it } from 'vitest';
import { interestGrowth, loanStatus, prepaymentEffect, splitPayment, startForRemaining } from '@/domain/loan';
import type { LoanPayment, LoanTerms } from '@/domain/types';

const som = (minor: number): number => Math.round(minor / 100);
const terms = (over: Partial<LoanTerms>): LoanTerms => ({
  principalMinor: 12_000_000_00, rateMilli: 24_000, method: 'annuity', compounding: 'month',
  termMonths: 12, startOn: '2026-01-10', paymentDay: 10, ...over,
});
const total = (t: LoanTerms): number => loanStatus(t).schedule.reduce((s, r) => s + r.totalMinor, 0);

/** Rejadagi to'lovlarni birma-bir to'laydi. */
function payRegular(t: LoanTerms, count: number): LoanPayment[] {
  const payments: LoanPayment[] = [];
  for (let i = 0; i < count; i += 1) {
    const next = loanStatus(t, payments).next!;
    payments.push({ id: String(i), period: next.period, paidOn: next.dueOn, principalMinor: next.principalMinor, interestMinor: next.interestMinor, penaltyMinor: 0 });
  }
  return payments;
}

describe('rejadagi jadval: 12 000 000, 24%, 12 oy', () => {
  it('kamayib boruvchi', () => {
    const s = loanStatus(terms({ method: 'differential' }));
    expect(som(s.schedule[0]!.totalMinor)).toBe(1_240_000);
    expect(som(s.schedule[11]!.totalMinor)).toBe(1_020_000);
    expect(som(s.futureInterestMinor)).toBe(1_560_000);
  });
  it('teng toʻlov', () => {
    const s = loanStatus(terms({}));
    expect(som(s.schedule[0]!.totalMinor)).toBe(1_134_715);
    expect(som(s.futureInterestMinor)).toBe(1_616_582);
    expect(s.schedule.reduce((a, r) => a + r.principalMinor, 0)).toBe(12_000_000_00);
  });
  it('oddiy foiz', () => expect(som(total(terms({ method: 'simple' })))).toBe(14_880_000));
  it('murakkab foiz', () => {
    expect(som(total(terms({ method: 'compound' })))).toBe(15_218_902);
    const last = interestGrowth(terms({ method: 'compound' }))[11]!;
    expect(som(last.simpleMinor)).toBe(2_880_000);
    expect(som(last.simpleMinor + last.compoundMinor)).toBe(3_218_902);
  });
  it('murakkab foiz har yil va har kun', () => {
    expect(som(total(terms({ method: 'compound', compounding: 'year' })))).toBe(14_880_000);
    expect(som(total(terms({ method: 'compound', compounding: 'day' })))).toBe(Math.round(12e6 * (1 + 0.24 / 365) ** 365));
  });
});

describe('dizayndagi kredit: 30 000 000, 24%, 24 oy, 7 oy toʻlangan', () => {
  const t = terms({ principalMinor: 30_000_000_00, termMonths: 24, startOn: '2026-05-05', paymentDay: 5 });
  const paid = payRegular(t, 7);
  it('qoldiq va keyingi toʻlov', () => {
    const s = loanStatus(t, paid);
    expect(som(s.remainingPrincipalMinor)).toBe(22_668_808);
    expect(s.next!.dueOn).toBe('2027-01-05');
    expect(som(s.next!.totalMinor)).toBe(1_586_133);
    expect(som(s.next!.principalMinor)).toBe(1_132_757);
    expect(som(s.next!.interestMinor)).toBe(453_376);
  });
  it('muddatidan oldin 2 000 000', () => {
    const e = prepaymentEffect(t, paid, new Map(), 2_000_000_00, '2026-12-27');
    expect(som(e.interestSavedMinor)).toBe(776_672);
    expect(e.monthsSaved).toBe(1);
  });
  it('noyabr yakunidagi 666 000 (oʻshanda 6 oy toʻlangan edi)', () => {
    const e = prepaymentEffect(t, payRegular(t, 6), new Map(), 666_000_00, '2026-11-30');
    expect(som(e.interestSavedMinor)).toBe(285_212);
  });
  it('hammasini yopish qolgan foizning barini tejaydi', () => {
    const e = prepaymentEffect(t, paid, new Map(), 22_668_808_00 + 100, '2026-12-27');
    expect(e.interestSavedMinor).toBe(loanStatus(t, paid).futureInterestMinor);
  });
});

describe('chekka holatlar', () => {
  it('bank raqami kiritilsa qolgani qayta hisoblanadi va qarz toʻliq yopiladi', () => {
    const t = terms({});
    const s = loanStatus(t, [], new Map([[1, 500_000_00]]));
    expect(som(s.schedule[0]!.totalMinor)).toBe(500_000);
    expect(s.schedule).toHaveLength(12);
    expect(s.schedule[1]!.totalMinor).toBeGreaterThan(1_134_715_00);
    expect(Math.abs(s.schedule[11]!.totalMinor - s.schedule[1]!.totalMinor)).toBeLessThan(100);
    expect(s.schedule[11]!.balanceAfterMinor).toBe(0);
  });
  it('kam toʻlansa ortda qolgan qarz qolgan oylarga boʻlinadi', () => {
    const t = terms({});
    const split = splitPayment(t, [], new Map(), 300_000_00, '2026-02-10', false);
    expect(som(split.interestMinor)).toBe(240_000);
    const s = loanStatus(t, [{ id: 'a', period: 1, paidOn: '2026-02-10', penaltyMinor: 0, ...split }]);
    expect(s.schedule).toHaveLength(12);
    expect(s.schedule[11]!.balanceAfterMinor).toBe(0);
  });
  it.each([
    ['2026-12-27', 5, '2027-01-05'],
    ['2026-12-27', 28, '2026-12-28'],
    ['2026-12-27', 27, '2026-12-27'],
    ['2027-01-30', 31, '2027-01-31'],
    ['2027-02-10', 31, '2027-02-28'],
    ['2027-03-01', 31, '2027-03-31'],
  ])('oldingi kredit: %s da, har oy %i-kuni', (today, paymentDay, nextDue) => {
    const startOn = startForRemaining(today, paymentDay);
    const status = loanStatus({ principalMinor: 1_200_000_00, rateMilli: 0, method: 'annuity', compounding: 'month', termMonths: 12, startOn, paymentDay });
    expect(startOn <= today).toBe(true);
    expect(status.next?.dueOn).toBe(nextDue);
    expect([status.remainingPrincipalMinor, status.schedule.length]).toEqual([1_200_000_00, 12]);
  });
  it('foizsiz kredit', () => {
    const s = loanStatus(terms({ rateMilli: 0 }));
    expect(s.futureInterestMinor).toBe(0);
    expect(som(s.schedule[0]!.totalMinor)).toBe(1_000_000);
  });
  it('31-kun toʻlovi fevralda oxirgi kunga tushadi', () => {
    const s = loanStatus(terms({ startOn: '2026-01-31', paymentDay: 31 }));
    expect(s.schedule[0]!.dueOn).toBe('2026-02-28');
    expect(s.schedule[1]!.dueOn).toBe('2026-03-31');
  });
  it('oddiy foizli kreditga oʻrtada toʻlov', () => {
    const t = terms({ method: 'simple' });
    const split = splitPayment(t, [], new Map(), 7_440_000_00, '2026-07-10', true);
    expect(som(split.interestMinor)).toBe(1_440_000);
    expect(som(split.principalMinor)).toBe(6_000_000);
    const s = loanStatus(t, [{ id: 'a', period: null, paidOn: '2026-07-10', penaltyMinor: 0, ...split }]);
    expect(som(s.next!.totalMinor)).toBe(6_720_000);
  });
});
