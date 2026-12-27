import { addDays, addMonths, capitalize, daysInMonth, monthEnd, monthName, monthOf, monthStart, partsOf, shiftMonth, toIso, weekdayIndex } from './dates';
import type { Category } from './types';

export type ReportPeriod = 'week' | 'month' | 'year';

export interface Bucket {
  label: string;
  from: string;
  to: string;
}

export interface ReportRange {
  period: ReportPeriod;
  from: string;
  to: string;
  previousFrom: string;
  previousTo: string;
  buckets: Bucket[];
  currentBucket: number;
  title: string;
  comparedTo: string;
}

export interface SpendingRow {
  id: string;
  occurredOn: string;
  amountMinor: number;
  categoryId: string;
  item: string;
}

const WEEK = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'] as const;

/** O'tgan davr ham shu kungacha olinadi, aks holda to'liq oy bilan yarim oy solishtirilib qoladi. */
export function reportRange(period: ReportPeriod, today: string): ReportRange {
  const { year, month, day } = partsOf(today);
  if (period === 'week') {
    const from = addDays(today, -weekdayIndex(today));
    return {
      period,
      from,
      to: today,
      previousFrom: addDays(from, -7),
      previousTo: addDays(today, -7),
      buckets: WEEK.map((label, index) => ({ label, from: addDays(from, index), to: addDays(from, index) })),
      currentBucket: weekdayIndex(today),
      title: 'Shu hafta',
      comparedTo: 'oʻtgan haftaga nisbatan',
    };
  }
  if (period === 'month') {
    const from = monthStart(monthOf(today));
    const previousFrom = addMonths(from, -1);
    return {
      period,
      from,
      to: today,
      previousFrom,
      previousTo: addMonths(today, -1),
      buckets: Array.from({ length: daysInMonth(year, month) }, (_, index) => {
        const iso = toIso(year, month, index + 1);
        return { label: String(index + 1), from: iso, to: iso };
      }),
      currentBucket: day - 1,
      title: `${capitalize(monthName(today))}, ${day}-kungacha`,
      comparedTo: `${monthName(previousFrom)}ning shu davriga nisbatan`,
    };
  }
  return {
    period,
    from: toIso(year, 1, 1),
    to: today,
    previousFrom: toIso(year - 1, 1, 1),
    previousTo: addMonths(today, -12),
    buckets: Array.from({ length: 12 }, (_, index) => {
      const start = `${year}-${String(index + 1).padStart(2, '0')}`;
      return { label: String(index + 1), from: monthStart(start), to: monthEnd(start) };
    }),
    currentBucket: month - 1,
    title: `${year}-yil`,
    comparedTo: 'oʻtgan yilning shu davriga nisbatan',
  };
}

export interface CategoryTotal {
  category: Category;
  amountMinor: number;
  previousMinor: number;
}

export interface Report {
  totalMinor: number;
  averageMinor: number;
  hasPrevious: boolean;
  bars: { label: string; value: number }[];
  categories: CategoryTotal[];
}

export const sumOf = (rows: readonly SpendingRow[]): number => rows.reduce((sum, row) => sum + row.amountMinor, 0);

export function buildReport(range: ReportRange, rows: readonly SpendingRow[], previous: readonly SpendingRow[], categories: readonly Category[]): Report {
  const totalMinor = sumOf(rows);
  // Yil o'rtasida boshlangan bo'lsa, yozuvsiz oylar o'rtachani tushirib yubormasin
  const firstBucket = range.period === 'year' ? Math.max(0, range.buckets.findIndex((bucket) => rows.some((row) => row.occurredOn <= bucket.to))) : 0;
  return {
    totalMinor,
    averageMinor: Math.round(totalMinor / (range.currentBucket - firstBucket + 1)),
    hasPrevious: previous.length > 0,
    bars: range.buckets.map((bucket) => ({
      label: bucket.label,
      value: sumOf(rows.filter((row) => row.occurredOn >= bucket.from && row.occurredOn <= bucket.to)) / 100,
    })),
    categories: categories
      .map((category) => ({
        category,
        amountMinor: sumOf(rows.filter((row) => row.categoryId === category.id)),
        previousMinor: sumOf(previous.filter((row) => row.categoryId === category.id)),
      }))
      .filter((row) => row.amountMinor > 0 || row.previousMinor > 0)
      .sort((a, b) => b.amountMinor - a.amountMinor),
  };
}

export const lastClosedMonth = (today: string): string => shiftMonth(monthOf(today), -1);
