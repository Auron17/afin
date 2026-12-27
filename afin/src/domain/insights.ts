import { daysBetween, monthName, monthOf, shiftMonth } from './dates';
import { formatAmount } from './money';
import { sumOf, type SpendingRow } from './report';
import type { Category } from './types';

export type Verdict = 'excess' | 'good';

export interface Finding {
  key: string;
  verdict: Verdict;
  title: string;
  reason: string;
  amountMinor: number;
  /** Toifa belgisi yoki alohida belgi */
  categoryId: string | null;
  icon: 'category' | 'repeat' | 'penalty' | 'loan' | 'debt';
  /** "Bu kerak edi" deb belgilasa bo'ladimi */
  canExcuse: boolean;
  excused: boolean;
}

export interface PenaltyFact {
  loanName: string;
  amountMinor: number;
  daysLate: number;
}

export interface MonthFacts {
  month: string;
  /** Tekshirilayotgan oy va undan oldingi 3 oy xarajatlari, so'mda */
  rows: readonly SpendingRow[];
  /** Eng birinchi yozuv oyi */
  firstMonth: string | null;
  interestCategoryId: string;
  penalties: readonly PenaltyFact[];
  prepaidLoanMinor: number;
  earlyDebtMinor: number;
  excusedKeys: ReadonlySet<string>;
}

export interface MonthReview {
  totalMinor: number;
  excessMinor: number;
  goodMinor: number;
  excess: Finding[];
  good: Finding[];
  /** Birinchi uch oyda o'rtacha bilan solishtirib bo'lmaydi */
  canCompare: boolean;
}

const COMPARE_MONTHS = 3;
const REPEAT_DAYS = 90;
/** Zarur toifa o'rtachadan 10% gacha oshsa ham odatdagidek hisoblanadi */
const NEED_TOLERANCE = 1.1;
/** Xohish toifasida 5% dan kam farq e'tiborga olinmaydi */
const WANT_TOLERANCE = 1.05;

/** Uzoq xizmat qiladigan narsalar. So'z qo'shimchalar bilan ham taniladi: "quloqchinga". */
const DURABLE_WORDS = [
  'quloqchin', 'naushnik', 'krossovka', 'tufli', 'etik', 'kurtka', 'palto', 'kostyum', 'sumka', 'ryukzak', 'soat', 'telefon', 'noutbuk',
  "ko'zoynak", 'planshet', 'klaviatura', 'sichqoncha', 'monitor', 'televizor', 'zaryadlovchi', 'dazmol', 'changyutgich', 'choynak', 'mikser',
  'velosiped', 'kamera', 'gilam', 'divan',
] as const;

const plain = (text: string): string => text.toLowerCase().replace(/[ʻʼ’‘`']/g, "'");

export function durableWord(item: string): string | null {
  const words = plain(item).split(/[^\p{L}']+/u);
  return DURABLE_WORDS.find((durable) => words.some((word) => word.startsWith(durable))) ?? null;
}

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

function repeatFindings(facts: MonthFacts, own: readonly SpendingRow[]): (Finding & { rowId: string })[] {
  const found: (Finding & { rowId: string })[] = [];
  for (const row of own) {
    const word = durableWord(row.item);
    if (!word) continue;
    const earlier = facts.rows
      .filter((other) => other.id !== row.id && durableWord(other.item) === word)
      .filter((other) => other.occurredOn < row.occurredOn || (other.occurredOn === row.occurredOn && other.id < row.id))
      .filter((other) => daysBetween(other.occurredOn, row.occurredOn) <= REPEAT_DAYS)
      .sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))[0];
    if (!earlier) continue;
    const when = monthOf(earlier.occurredOn) === facts.month ? 'Shu oyda' : `${capital(monthName(earlier.occurredOn))}da`;
    found.push({
      rowId: row.id, key: `repeat:${row.id}`, verdict: 'excess', title: capital(row.item), reason: `${when} ham olgansiz`, amountMinor: row.amountMinor,
      categoryId: row.categoryId, icon: 'repeat', canExcuse: true, excused: false,
    });
  }
  return found;
}

/** Oy yakuni qoidalari. Sun'iy intellekt yo'q: har bir xulosaning sababi va raqami bor. */
export function reviewMonth(facts: MonthFacts, categories: readonly Category[]): MonthReview {
  const own = facts.rows.filter((row) => monthOf(row.occurredOn) === facts.month);
  const canCompare = facts.firstMonth !== null && facts.firstMonth <= shiftMonth(facts.month, -COMPARE_MONTHS);
  const months = Array.from({ length: COMPARE_MONTHS }, (_, index) => shiftMonth(facts.month, -(index + 1)));
  const repeats = repeatFindings(facts, own);
  const repeatedIds = new Set(repeats.map((finding) => finding.rowId));
  const findings: Finding[] = repeats.map(({ rowId: _rowId, ...finding }) => finding);

  for (const category of categories) {
    if (!canCompare || category.id === facts.interestCategoryId) continue;
    // Takror olingan narsa o'zi alohida belgilangan, toifada ikkinchi marta sanalmaydi
    const amount = sumOf(own.filter((row) => row.categoryId === category.id && !repeatedIds.has(row.id)));
    if (amount === 0) continue;
    const past = facts.rows.filter((row) => row.categoryId === category.id && months.includes(monthOf(row.occurredOn)));
    const usual = Math.round(sumOf(past) / COMPARE_MONTHS);
    const base = { key: `category:${category.id}`, title: category.name, categoryId: category.id, icon: 'category' as const, excused: false };
    if (category.nature === 'want' && usual > 0 && amount > usual * WANT_TOLERANCE) {
      findings.push({ ...base, verdict: 'excess', reason: `Odatda ${formatAmount(usual)} ketadi`, amountMinor: amount - usual, canExcuse: true });
    }
    if (category.nature === 'need' && usual > 0 && amount <= (category.monthlyLimitMinor ?? usual * NEED_TOLERANCE)) {
      findings.push({ ...base, verdict: 'good', reason: 'Odatdagi chegarada', amountMinor: amount, canExcuse: false });
    }
  }

  facts.penalties.forEach((penalty, index) => {
    findings.push({
      key: `penalty:${index}`, verdict: 'excess', title: 'Kredit jarimasi',
      reason: penalty.daysLate > 0 ? `Toʻlov ${penalty.daysLate} kun kechikdi` : penalty.loanName,
      amountMinor: penalty.amountMinor, categoryId: null, icon: 'penalty', canExcuse: false, excused: false,
    });
  });
  if (facts.prepaidLoanMinor > 0) {
    findings.push({
      key: 'prepaid', verdict: 'good', title: 'Kreditga qoʻshimcha', reason: 'Muddatidan oldin toʻlandi', amountMinor: facts.prepaidLoanMinor,
      categoryId: null, icon: 'loan', canExcuse: false, excused: false,
    });
  }
  if (facts.earlyDebtMinor > 0) {
    findings.push({
      key: 'early-debt', verdict: 'good', title: 'Qarz qaytarildi', reason: 'Muddatidan oldin', amountMinor: facts.earlyDebtMinor,
      categoryId: null, icon: 'debt', canExcuse: false, excused: false,
    });
  }

  const judged = findings.map((finding): Finding =>
    finding.canExcuse && facts.excusedKeys.has(finding.key) ? { ...finding, verdict: 'good', reason: 'Kerak edi, deb belgiladingiz', excused: true } : finding,
  );
  const byAmount = (a: Finding, b: Finding): number => b.amountMinor - a.amountMinor;
  const excess = judged.filter((finding) => finding.verdict === 'excess').sort(byAmount);
  const totalMinor = sumOf(own);
  const excessMinor = Math.min(totalMinor, excess.reduce((sum, finding) => sum + finding.amountMinor, 0));
  return {
    totalMinor, excessMinor, goodMinor: totalMinor - excessMinor, excess,
    good: judged.filter((finding) => finding.verdict === 'good').sort(byAmount), canCompare,
  };
}
