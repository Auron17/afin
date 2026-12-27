/** Sanalar telefonning o'z kuni bo'yicha YYYY-MM-DD matnida saqlanadi. */
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'] as const;

export interface DateParts {
  year: number;
  month: number;
  day: number;
}

export function partsOf(iso: string): DateParts {
  const [year = 1970, month = 1, day = 1] = iso.split('-').map(Number);
  return { year, month, day };
}

export const daysInMonth = (year: number, month: number): number => new Date(Date.UTC(year, month, 0)).getUTCDate();

const pad = (value: number): string => String(value).padStart(2, '0');

export const toIso = (year: number, month: number, day: number): string => `${year}-${pad(month)}-${pad(day)}`;

export const todayIso = (now: Date = new Date()): string => toIso(now.getFullYear(), now.getMonth() + 1, now.getDate());

export function isValidIso(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const { year, month, day } = partsOf(iso);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

export function addDays(iso: string, days: number): string {
  const { year, month, day } = partsOf(iso);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Oy qo'shadi; kun oyda bo'lmasa, oyning oxirgi kuni olinadi. */
export function addMonths(iso: string, months: number, wantedDay?: number): string {
  const { year, month, day } = partsOf(iso);
  const index = year * 12 + (month - 1) + months;
  const nextYear = Math.floor(index / 12);
  const nextMonth = (index % 12) + 1;
  return toIso(nextYear, nextMonth, Math.min(wantedDay ?? day, daysInMonth(nextYear, nextMonth)));
}

export const daysBetween = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export function wholeMonthsBetween(from: string, to: string): number {
  if (to <= from) return 0;
  const a = partsOf(from);
  const b = partsOf(to);
  const months = (b.year - a.year) * 12 + (b.month - a.month);
  return addMonths(from, months) > to ? months - 1 : months;
}

export const monthOf = (iso: string): string => iso.slice(0, 7);
export const monthStart = (month: string): string => `${month}-01`;
export const monthEnd = (month: string): string => addDays(addMonths(monthStart(month), 1), -1);
export const shiftMonth = (month: string, by: number): string => monthOf(addMonths(monthStart(month), by));

export const monthName = (iso: string): string => MONTHS[partsOf(iso).month - 1] ?? '';

export const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** 0 = dushanba */
export const weekdayIndex = (iso: string): number => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;

export function dayLabel(iso: string, today: string): string {
  if (iso === today) return 'Bugun';
  if (iso === addDays(today, -1)) return 'Kecha';
  const { year, day } = partsOf(iso);
  const label = `${day}-${monthName(iso)}`;
  return year === partsOf(today).year || Math.abs(daysBetween(iso, today)) < 90 ? label : `${label}, ${year}`;
}
