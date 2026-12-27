import type { CategoryNature } from '@/domain/types';
import type { Db } from './driver';

interface CategorySeed {
  id: string;
  name: string;
  icon: string;
  from: string;
  to: string;
  nature: CategoryNature;
}

const id = (n: number): string => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;

export const INTEREST_CATEGORY_ID = id(9);
export const OTHER_CATEGORY_ID = id(10);
export const FEE_CATEGORY_ID = id(11);

/** Rejadagi boshlang'ich toifalar. ID'lar hamma telefonda bir xil, keyin server qo'shilsa mos keladi. */
export const CATEGORY_SEEDS: readonly CategorySeed[] = [
  { id: id(1), name: 'Oziq-ovqat', icon: 'cart', from: '#34C759', to: '#1FA34A', nature: 'need' },
  { id: id(2), name: 'Kafe', icon: 'cup', from: '#C08A62', to: '#94603A', nature: 'want' },
  { id: id(3), name: 'Transport', icon: 'car', from: '#3DA5FF', to: '#0A6CF5', nature: 'need' },
  { id: id(4), name: 'Uy-joy', icon: 'house', from: '#FFA64D', to: '#F47A0B', nature: 'need' },
  { id: id(5), name: 'Kiyim', icon: 'shirt', from: '#FF6482', to: '#F0264E', nature: 'want' },
  { id: id(6), name: 'Sogʻliq', icon: 'heart', from: '#FF6B75', to: '#E0162B', nature: 'need' },
  { id: id(7), name: 'Taʼlim', icon: 'book', from: '#5AC8D8', to: '#148F9F', nature: 'need' },
  { id: id(8), name: 'Aloqa', icon: 'phone', from: '#6C8CFF', to: '#3D5BE0', nature: 'need' },
  { id: INTEREST_CATEGORY_ID, name: 'Kredit foizi', icon: 'percent', from: '#8A80FA', to: '#5B4FE0', nature: 'need' },
  { id: OTHER_CATEGORY_ID, name: 'Boshqa', icon: 'dots', from: '#A9A9B0', to: '#7C7C82', nature: 'want' },
  { id: FEE_CATEGORY_ID, name: 'Komissiya', icon: 'percent', from: '#9AA7BD', to: '#5F6F8C', nature: 'need' },
];

export async function seedCategories(db: Db): Promise<void> {
  const now = new Date().toISOString();
  for (const [position, seed] of CATEGORY_SEEDS.entries()) {
    await db.run(
      `INSERT INTO categories (id, name, icon, color_from, color_to, nature, position, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      [seed.id, seed.name, seed.icon, seed.from, seed.to, seed.nature, position, now, now],
    );
  }
}
