import type { Db } from '@/db/driver';
import { CATEGORY_SEEDS, INTEREST_CATEGORY_ID } from '@/db/seed';
import type { Category, CategoryNature } from '@/domain/types';

interface CategoryRow {
  id: string;
  name: string;
  icon: string;
  color_from: string;
  color_to: string;
  nature: CategoryNature;
  monthly_limit_minor: number | null;
}

export async function listCategories(db: Db): Promise<Category[]> {
  const rows = await db.all<CategoryRow>('SELECT * FROM categories WHERE deleted_at IS NULL ORDER BY position');
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    icon: row.icon,
    colorFrom: row.color_from,
    colorTo: row.color_to,
    nature: row.nature,
    monthlyLimitMinor: row.monthly_limit_minor,
  }));
}

/** Kredit foizi qo'lda tanlanmaydi, kredit to'lovidan o'zi hisoblanadi. */
export const isPickable = (category: Category): boolean => category.id !== INTEREST_CATEGORY_ID;

/** Ovozdan topilgan toifa: seed'dagi tartib raqami bo'yicha ID. */
export const seedCategoryId = (position: number | null): string | null => (position === null ? null : (CATEGORY_SEEDS[position - 1]?.id ?? null));
