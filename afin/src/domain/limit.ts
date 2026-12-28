import { formatAmount } from './money';

/** Toifaning shu oydagi holati, faqat so'mda */
export interface LimitState {
  categoryId: string;
  limitMinor: number;
  spentMinor: number;
}

const NEAR = 0.8;

export const isNearLimit = ({ spentMinor, limitMinor }: Pick<LimitState, 'spentMinor' | 'limitMinor'>): boolean => spentMinor >= limitMinor * NEAR;
export const isOverLimit = ({ spentMinor, limitMinor }: Pick<LimitState, 'spentMinor' | 'limitMinor'>): boolean => spentMinor > limitMinor;

/** "180 000 qoldi" yoki "50 000 oshdi" */
export function limitLeft({ spentMinor, limitMinor }: Pick<LimitState, 'spentMinor' | 'limitMinor'>): string {
  const left = limitMinor - spentMinor;
  return left >= 0 ? `${formatAmount(left)} qoldi` : `${formatAmount(-left)} oshdi`;
}
