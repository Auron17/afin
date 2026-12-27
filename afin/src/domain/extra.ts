import { parseDecimal, toMinor } from './money';

/**
 * Komissiya yoki keshbek matni: "1%", "0,2 %" yoki so'mdagi "1 000". Foiz yozuv summasidan olinadi.
 * null: tushunarsiz yozilgan.
 */
export function parseExtra(text: string, amountMinor: number): number | null {
  const clean = text.trim();
  if (!clean) return 0;
  const percent = /^(.+?)\s*%$/.exec(clean)?.[1];
  const value = parseDecimal(percent ?? clean);
  if (value === null) return null;
  return percent === undefined ? toMinor(value) : Math.round((amountMinor * value) / 100);
}
