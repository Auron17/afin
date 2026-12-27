import { beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '@/db/driver';
import { durableWord } from '@/domain/insights';
import { reportRange } from '@/domain/report';
import { fillSample } from '@/preview/sample';
import { answerFinding, loadMonthReview, loadReport } from '@/services/report-service';
import { loadTotals } from '@/services/overview-service';
import { saveCashEntry } from '@/services/entry-service';
import { listWallets } from '@/services/wallet-service';
import { CATEGORY_SEEDS } from '@/db/seed';
import { freshDb, S } from './helpers';

const TODAY = '2026-12-27';
const som = (minor: number): number => Math.round(minor / 100);
let db: Db;
beforeAll(async () => {
  db = await freshDb();
  await fillSample(db);
});

describe('dizayndagi namuna raqamlar', () => {
  it('sof holat', async () => {
    const { totals } = await loadTotals(db);
    expect(som(totals.UZS.netMinor)).toBe(7_550_000 + 1_700_000 - 2_000_000 - 22_668_808);
  });
  it('dekabr hisoboti', async () => {
    const { report, closed } = await loadReport(db, 'month', TODAY);
    expect(som(report.totalMinor)).toBe(6_822_587);
    expect(report.categories[0]!.category.name).toBe('Oziq-ovqat');
    expect(som(report.categories[0]!.amountMinor)).toBe(2_140_000);
    expect(closed?.month).toBe('2026-11');
    const year = (await loadReport(db, 'year', TODAY)).report;
    expect(year.averageMinor).toBe(Math.round(year.totalMinor / 5));
  });
  it('noyabr yakuni: 666 000 ortiqcha', async () => {
    const { review, advice } = await loadMonthReview(db, '2026-11', TODAY);
    expect(som(review.totalMinor)).toBe(6_532_362);
    expect(review.excess.map((f) => [f.title, f.reason.replace(/\u00a0/g, ' '), som(f.amountMinor)])).toEqual([
      ['Kafe', 'Odatda 700 000 ketadi', 330_000],
      ['Quloqchin', 'Sentabrda ham olgansiz', 290_000],
      ['Kredit jarimasi', 'Toʻlov 3 kun kechikdi', 46_000],
    ]);
    expect(som(review.excessMinor)).toBe(666_000);
    expect(review.good.map((f) => f.title)).toEqual(['Oziq-ovqat', 'Uy-joy', 'Transport', 'Aloqa']);
    expect(som(advice!.interestSavedMinor)).toBe(266_561);
  });
  it('“kerak edi” xulosani oʻzgartiradi va qaytarsa boʻladi', async () => {
    const finding = (await loadMonthReview(db, '2026-11', TODAY)).review.excess[1]!;
    await answerFinding(db, '2026-11', finding, true);
    let review = (await loadMonthReview(db, '2026-11', TODAY)).review;
    expect(som(review.excessMinor)).toBe(376_000);
    expect(review.good.find((f) => f.key === finding.key)?.excused).toBe(true);
    await answerFinding(db, '2026-11', finding, false);
    review = (await loadMonthReview(db, '2026-11', TODAY)).review;
    expect(som(review.excessMinor)).toBe(666_000);
  });
});

describe('qoidalar', () => {
  it('birinchi uch oyda oʻrtacha bilan solishtirilmaydi, takror xarid belgilanadi', async () => {
    const own = await freshDb();
    const [wallet] = await listWallets(own);
    const add = (date: string, item: string, som_: number, category: number) =>
      saveCashEntry(own, { id: null, kind: 'expense', amountMinor: S(som_), walletId: wallet!.id, categoryId: CATEGORY_SEEDS[category]!.id, item, occurredOn: date });
    await add('2026-10-05', 'kofe', 100_000, 1);
    await add('2026-11-05', 'kofe', 900_000, 1);
    await add('2026-11-02', 'Krossovka', 400_000, 4);
    await add('2026-11-20', 'krossovkaga', 500_000, 4);
    const { review } = await loadMonthReview(own, '2026-11', TODAY);
    expect(review.canCompare).toBe(false);
    expect(review.excess.map((f) => [f.title, f.reason])).toEqual([['Krossovkaga', 'Shu oyda ham olgansiz']]);
  });
  it('narsa nomi', () => {
    expect(durableWord('Yangi quloqchinga')).toBe('quloqchin');
    expect(durableWord('Koʻzoynak')).toBe("ko'zoynak");
    expect(durableWord('Kofe')).toBeNull();
  });
  it('davrlar', () => {
    const m = reportRange('month', '2026-03-31');
    expect([m.previousFrom, m.previousTo, m.buckets.length]).toEqual(['2026-02-01', '2026-02-28', 31]);
    const w = reportRange('week', TODAY);
    expect([w.from, w.previousFrom, w.previousTo]).toEqual(['2026-12-21', '2026-12-14', '2026-12-20']);
    expect(reportRange('year', TODAY).previousTo).toBe('2025-12-27');
  });
});
