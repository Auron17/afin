import { formatShort } from '@/domain/money';
import { parseExtra } from '@/domain/extra';
import type { Currency } from '@/domain/types';
import { Field } from './list';

interface ExtraFieldProps {
  label: string;
  value: string;
  onChange: (text: string) => void;
  amountMinor: number;
  currency: Currency;
}

/** Komissiya yoki keshbek: "1%" yoki summa. Foiz yozilsa, yonida necha pul bo'lishi ko'rinadi. */
export function ExtraField({ label, value, onChange, amountMinor, currency }: ExtraFieldProps) {
  const minor = value.includes('%') ? parseExtra(value, amountMinor) : null;
  return <Field label={label} value={value} onChange={onChange} placeholder="1% yoki summa" suffix={minor ? `= ${formatShort(minor, currency)}` : undefined} />;
}
