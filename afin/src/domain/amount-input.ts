import { NBSP, parseDecimal, toMinor } from './money';

export type AmountKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '000' | ',' | 'ming' | 'mln' | 'delete';

const MAX_MAJOR = 1e12;

const fromNumber = (value: number): string => String(Number(value.toFixed(2))).replace('.', ',');

/** Klaviatura bosilganda kiritilayotgan summa matni qanday o'zgarishini hisoblaydi. */
export function pressAmountKey(text: string, key: AmountKey): string {
  if (key === 'delete') return text.slice(0, -1);
  if (key === ',') return text.includes(',') ? text : `${text || '0'},`;
  if (key === 'ming' || key === 'mln') {
    const factor = key === 'ming' ? 1e3 : 1e6;
    const value = (parseDecimal(text.replace(/,$/, '')) ?? 1) * factor;
    return value > 0 && value <= MAX_MAJOR ? fromNumber(value) : text;
  }
  if (text === '' && key === '000') return text;
  const next = text === '0' ? (key === '000' ? '0' : key) : text + key;
  const [, decimals = ''] = next.split(',');
  if (decimals.length > 3) return text;
  const value = parseDecimal(next);
  return value !== null && value <= MAX_MAJOR ? next : text;
}

export function amountTextToMinor(text: string): number {
  const value = parseDecimal(text.replace(/,$/, ''));
  return value === null ? 0 : toMinor(value);
}

export const minorToAmountText = (minor: number): string => (minor === 0 ? '' : fromNumber(minor / 100));

export function displayAmountText(text: string): string {
  if (!text) return '0';
  const [whole = '0', decimals] = text.split(',');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return decimals === undefined ? grouped : `${grouped},${decimals}`;
}
