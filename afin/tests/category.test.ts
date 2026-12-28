import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db/driver';
import { CATEGORY_SEEDS, FEE_CATEGORY_ID, OTHER_CATEGORY_ID } from '@/db/seed';
import { guessCategory } from '@/domain/category-guess';
import { limitLeft } from '@/domain/limit';
import { deleteCategory, isPickable, listCategories, listLearned, listLimits, saveCategory, seedCategoryId, type CategoryDraft } from '@/services/category-service';
import { listChanges } from '@/services/change-service';
import { listHistory, saveCashEntries, saveCashEntry, type CashEntryDraft } from '@/services/entry-service';
import { loadReport } from '@/services/report-service';
import { listWallets } from '@/services/wallet-service';
import { freshDb, S } from './helpers';

const TODAY = '2026-12-28';
const seed = (name: string): string => CATEGORY_SEEDS.find((one) => one.name === name)?.id ?? '';
const SPORT: CategoryDraft = { id: null, name: 'Sport', icon: 'heart', colorFrom: '#111111', colorTo: '#222222', nature: 'want', monthlyLimitMinor: S(500_000) };

let db: Db;
let walletId: string;
beforeEach(async () => {
  db = await freshDb();
  walletId = (await listWallets(db))[0]?.id ?? '';
});
const entry = (item: string, categoryId: string | null, som = 10_000, over: Partial<CashEntryDraft> = {}): CashEntryDraft =>
  ({ id: null, kind: 'expense', amountMinor: S(som), walletId, categoryId, item, occurredOn: TODAY, ...over });
const live = async () => (await listCategories(db)).filter(isPickable);
const nameOf = async (item: string): Promise<string | null> => {
  const categories = await live();
  return categories.find((one) => one.id === guessCategory(item, categories, learnedNow, seedCategoryId))?.name ?? null;
};
let learnedNow: Awaited<ReturnType<typeof listLearned>> = [];
const learn = async (): Promise<void> => {
  learnedNow = await listLearned(db);
};
beforeEach(learn);

describe('toifani topish', () => {
  it('bir marta tuzatilgani keyin oʻzi topiladi', async () => {
    expect(await nameOf('Kofe')).toBe('Kafe');
    await saveCashEntry(db, entry('Kofe', seed('Oziq-ovqat')));
    await learn();
    for (const item of ['Kofe', 'kofega', 'Ikkita kofe']) expect(await nameOf(item)).toBe('Oziq-ovqat');
    expect(await nameOf('Lavash')).toBe('Kafe');
  });
  it('oxirgi tuzatish ustun, “Boshqa” esa bilim emas', async () => {
    await saveCashEntry(db, entry('Atir', seed('Kiyim')));
    await new Promise((resolve) => setTimeout(resolve, 5));
    await saveCashEntry(db, entry('Atir', seed('Sogʻliq')));
    await saveCashEntry(db, entry('Non', OTHER_CATEGORY_ID));
    await learn();
    expect(await nameOf('Atirga')).toBe('Sogʻliq');
    expect(await nameOf('Non')).toBe('Oziq-ovqat');
  });
  it('oʻz toifasining nomi taniladi', async () => {
    expect(await nameOf('Sport zal')).toBeNull();
    await saveCategory(db, SPORT);
    expect(await nameOf('Sport zal')).toBe('Sport');
  });
  it('gaz: oʻrganilgan boʻlsa ham gapdagi boshqa soʻz hal qiladi', async () => {
    await saveCashEntry(db, entry('Gaz', seed('Transport')));
    await learn();
    expect(await nameOf('Gazga')).toBe('Transport');
    expect(await nameOf('Uyga gaz')).toBe('Uy-joy');
  });
  it('oʻchirilgan toifa taklif qilinmaydi', async () => {
    await deleteCategory(db, seed('Kafe'));
    expect(await nameOf('Kofe')).toBeNull();
  });
});

describe('toifani boshqarish', () => {
  it('qoʻshiladi, “Boshqa” oxirida qoladi, nomi takrorlanmaydi', async () => {
    await saveCategory(db, SPORT);
    const names = (await live()).map((one) => one.name);
    expect(names.slice(-2)).toEqual(['Sport', 'Boshqa']);
    await expect(saveCategory(db, { ...SPORT, name: ' sport ' })).rejects.toThrow('Bunday nomli');
    await expect(saveCategory(db, { ...SPORT, name: '' })).rejects.toThrow('nom');
    await expect(saveCategory(db, { ...SPORT, name: 'A', monthlyLimitMinor: 0 })).rejects.toThrow('chegara');
  });
  it('oʻchirilgani eski yozuvda va hisobotda nomi bilan qoladi', async () => {
    await saveCashEntry(db, entry('Kofe', seed('Kafe'), 20_000));
    await deleteCategory(db, seed('Kafe'));
    expect((await live()).some((one) => one.name === 'Kafe')).toBe(false);
    expect((await listHistory(db, 'all', ''))[0]?.categoryName).toBe('Kafe');
    expect((await loadReport(db, 'month', TODAY)).report.categories.map((row) => [row.category.name, row.amountMinor])).toEqual([['Kafe', S(20_000)]]);
    await saveCategory(db, { ...SPORT, name: 'Kafe' });
  });
  it('“Boshqa” va hisoblanadigan toifalar oʻchirilmaydi, oʻzgarish tarixga yoziladi', async () => {
    await expect(deleteCategory(db, OTHER_CATEGORY_ID)).rejects.toThrow('oʻchirilmaydi');
    await expect(deleteCategory(db, FEE_CATEGORY_ID)).rejects.toThrow('oʻchirilmaydi');
    await expect(saveCategory(db, { ...SPORT, id: FEE_CATEGORY_ID })).rejects.toThrow('topilmadi');
    const cafe = (await live()).find((one) => one.name === 'Kafe');
    await saveCategory(db, { ...SPORT, ...cafe, id: seed('Kafe'), monthlyLimitMinor: S(1_000_000) });
    expect((await listChanges(db))[0]?.lines.map((line) => line.label)).toEqual(['Oylik chegara']);
  });
});

describe('oylik chegara', () => {
  it('faqat shu oy, keshbek ayirilgan holda', async () => {
    await saveCategory(db, SPORT);
    const sport = (await live()).find((one) => one.name === 'Sport')?.id ?? '';
    await saveCashEntry(db, entry('Zal', sport, 400_000, { cashbackMinor: S(10_000) }));
    await saveCashEntry(db, entry('Zal', sport, 999_000, { occurredOn: '2026-11-30' }));
    const [state] = await listLimits(db, TODAY);
    expect(state).toEqual({ categoryId: sport, limitMinor: S(500_000), spentMinor: S(390_000) });
    expect(state && limitLeft(state)).toBe('110\u00a0000 qoldi');
    expect(limitLeft({ limitMinor: S(100), spentMinor: S(150) })).toBe('50 oshdi');
  });
});

describe('bir nechta yozuvni birga saqlash', () => {
  it('hammasi yoki hech biri', async () => {
    await expect(saveCashEntries(db, [entry('Bozor', seed('Oziq-ovqat')), entry('Zal', null)])).rejects.toThrow('Zal: Toifani tanlang.');
    expect(await listHistory(db, 'all', '')).toEqual([]);
    await saveCashEntries(db, [entry('Bozor', seed('Oziq-ovqat')), entry('Oylik', null, 5_000_000, { kind: 'income' })]);
    expect((await listHistory(db, 'all', '')).map((row) => row.kind).sort()).toEqual(['expense', 'income']);
  });
});
