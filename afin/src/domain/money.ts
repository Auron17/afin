import type { Currency } from './types';

/** So'm ham, dollar ham eng kichik birlikda (tiyin, sent) butun son bo'lib yuradi. */
export const MINOR = 100;
export const NBSP = '\u00a0';

export const toMinor = (major: number): number => Math.round(major * MINOR);

const group = (digits: string): string => digits.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);

export interface FormatOptions {
  signed?: boolean;
}

/** So'm butun ko'rsatiladi, dollarda sent bo'lsa ko'rinadi. */
export function formatAmount(minor: number, currency: Currency = 'UZS', options: FormatOptions = {}): string {
  const absolute = Math.abs(minor);
  let text: string;
  if (currency === 'UZS') {
    text = group(String(Math.round(absolute / MINOR)));
  } else {
    const cents = absolute % MINOR;
    text = group(String(Math.floor(absolute / MINOR))) + (cents ? `,${String(cents).padStart(2, '0')}` : '');
  }
  if (text === '0') return text;
  if (minor < 0) return `−${text}`;
  return options.signed ? `+${text}` : text;
}

export const currencyLabel = (currency: Currency): string => (currency === 'UZS' ? 'soʻm' : 'dollar');

export const formatMoney = (minor: number, currency: Currency, options?: FormatOptions): string =>
  `${formatAmount(minor, currency, options)}${NBSP}${currencyLabel(currency)}`;

/** Matn maydonidagi "12 000 000" yoki "24,5" ni songa aylantiradi. */
export function parseDecimal(text: string): number | null {
  const clean = text.replace(/[\s\u00a0]/g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  const value = Number(clean);
  return Number.isFinite(value) ? value : null;
}

/** Qatorlar uchun qisqa ko'rinish: 186 000 yoki $200 */
export function formatShort(minor: number, currency: Currency, options?: FormatOptions): string {
  const text = formatAmount(minor, currency, options);
  return currency === 'USD' ? text.replace(/^([−+]?)/, '$1$$') : text;
}

/** Matn maydonida yozilayotgan raqamni uch xonadan ajratadi. */
export function groupTyped(text: string): string {
  const clean = text.replace(/[^\d.,]/g, '').replace('.', ',');
  const [whole = '', ...rest] = clean.split(',');
  const digits = whole.replace(/^0+(?=\d)/, '').slice(0, 13);
  return group(digits) + (rest.length > 0 ? `,${rest.join('').slice(0, 2)}` : '');
}
