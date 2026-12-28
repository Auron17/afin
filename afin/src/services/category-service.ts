import { write } from '@/db/changes';
import type { Db } from '@/db/driver';
import { newId, nowStamp } from '@/db/ids';
import { CATEGORY_SEEDS, FEE_CATEGORY_ID, INTEREST_CATEGORY_ID, OTHER_CATEGORY_ID } from '@/db/seed';
import { learnedKey, type Learned } from '@/domain/category-guess';
import { monthEnd, monthOf, monthStart } from '@/domain/dates';
import type { LimitState } from '@/domain/limit';
import { formatMoney } from '@/domain/money';
import type { Category, CategoryNature } from '@/domain/types';
import { logDelete, logEdit } from './change-service';
import { UserError } from './errors';

interface CategoryRow {
  id: string;
  name: string;
  icon: string;
  color_from: string;
  color_to: string;
  nature: CategoryNature;
  monthly_limit_minor: number | null;
  deleted_at: string | null;
}

/** O'chirilganlari ham qaytadi: eski yozuvlar tarix va hisobotda o'z toifasi bilan turadi. Tanlash uchun isPickable. */
export async function listCategories(db: Db): Promise<Category[]> {
  const rows = await db.all<CategoryRow>('SELECT * FROM categories ORDER BY id = ?, position, created_at', [OTHER_CATEGORY_ID]);
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    icon: row.icon,
    colorFrom: row.color_from,
    colorTo: row.color_to,
    nature: row.nature,
    monthlyLimitMinor: row.monthly_limit_minor,
    deleted: row.deleted_at !== null,
  }));
}

/** Kredit foizi va komissiya qo'lda tanlanmaydi, to'lovning o'zidan hisoblanadi. */
export const isPickable = (category: Category): boolean => !category.deleted && category.id !== INTEREST_CATEGORY_ID && category.id !== FEE_CATEGORY_ID;

/** "Boshqa" hamma narsa sig'adigan oxirgi toifa, u doim qoladi. */
export const isRemovable = (category: Category): boolean => isPickable(category) && category.id !== OTHER_CATEGORY_ID;

/** Ovozdan topilgan toifa: seed'dagi tartib raqami bo'yicha ID. */
export const seedCategoryId = (position: number | null): string | null => (position === null ? null : (CATEGORY_SEEDS[position - 1]?.id ?? null));

const NATURE: Record<CategoryNature, string> = { need: 'Zarur', want: 'Xohish' };
const limitLabel = (minor: number | null): string | null => (minor === null ? null : formatMoney(minor, 'UZS'));

export interface CategoryDraft {
  id: string | null;
  name: string;
  icon: string;
  colorFrom: string;
  colorTo: string;
  nature: CategoryNature;
  /** null: chegara yo'q */
  monthlyLimitMinor: number | null;
}

export async function saveCategory(db: Db, draft: CategoryDraft): Promise<void> {
  const name = draft.name.trim();
  if (!name) throw new UserError('Toifaga nom bering.');
  if (draft.monthlyLimitMinor !== null && (!Number.isSafeInteger(draft.monthlyLimitMinor) || draft.monthlyLimitMinor <= 0)) throw new UserError('Oylik chegarani raqam bilan yozing.');
  const live = (await listCategories(db)).filter((category) => !category.deleted);
  if (live.some((category) => category.id !== draft.id && category.name.toLowerCase() === name.toLowerCase())) throw new UserError('Bunday nomli toifa bor.');
  const now = nowStamp();
  if (draft.id === null) {
    await write(db, () =>
      db.run(
        `INSERT INTO categories (id, name, icon, color_from, color_to, nature, monthly_limit_minor, position, created_at, updated_at)
         VALUES (?,?,?,?,?,?,?,(SELECT COALESCE(MAX(position), 0) + 1 FROM categories),?,?)`,
        [newId(), name, draft.icon, draft.colorFrom, draft.colorTo, draft.nature, draft.monthlyLimitMinor, now, now],
      ),
    );
    return;
  }
  const current = live.find((category) => category.id === draft.id);
  if (!current || !isPickable(current)) throw new UserError('Toifa topilmadi.');
  await write(db, async () => {
    await db.run(
      'UPDATE categories SET name = ?, icon = ?, color_from = ?, color_to = ?, nature = ?, monthly_limit_minor = ?, updated_at = ? WHERE id = ?',
      [name, draft.icon, draft.colorFrom, draft.colorTo, draft.nature, draft.monthlyLimitMinor, now, current.id],
    );
    await logEdit(db, `${current.name} toifasi`, [
      ['Nomi', current.name, name],
      ['Turi', NATURE[current.nature], NATURE[draft.nature]],
      ['Oylik chegara', limitLabel(current.monthlyLimitMinor), limitLabel(draft.monthlyLimitMinor)],
    ]);
  });
}

/** Toifa tanlovdan olinadi. Yozuvlari o'zgarmaydi: ular tarix va hisobotda shu nom bilan qoladi. */
export async function deleteCategory(db: Db, id: string): Promise<void> {
  const category = (await listCategories(db)).find((one) => one.id === id);
  if (!category || !isRemovable(category)) throw new UserError('Bu toifa oʻchirilmaydi.');
  const now = nowStamp();
  await write(db, async () => {
    await logDelete(db, `${category.name} toifasi`, [['Oylik chegara', limitLabel(category.monthlyLimitMinor)]]);
    await db.run('UPDATE categories SET deleted_at = ?, updated_at = ? WHERE id = ?', [now, now, id]);
  });
}

/**
 * Odam oldin qaysi izohga qaysi toifani qo'ygan, yangisidan eskisiga. Alohida lug'at saqlanmaydi: yozuvlarning o'zi
 * yetarli va ular qurilmalar orasida tenglashadi. "Boshqa" bilim emas, topilmaganning belgisi.
 */
export async function listLearned(db: Db): Promise<Learned[]> {
  const rows = await db.all<{ item: string; category_id: string }>(
    `SELECT item, category_id FROM entries WHERE kind = 'expense' AND deleted_at IS NULL AND item <> '' AND category_id <> ?
     ORDER BY updated_at DESC, rowid DESC LIMIT 2000`,
    [OTHER_CATEGORY_ID],
  );
  const found = new Map<string, Learned>();
  for (const row of rows) {
    const key = learnedKey(row.item);
    if (key && !found.has(key)) found.set(key, { key, categoryId: row.category_id });
  }
  return [...found.values()];
}

/** Chegarasi bor toifalar shu oyda qancha sarflagan */
export async function listLimits(db: Db, today: string): Promise<LimitState[]> {
  const month = monthOf(today);
  return db.all<LimitState>(
    `SELECT c.id AS categoryId, c.monthly_limit_minor AS limitMinor, COALESCE(SUM(s.amount_minor), 0) AS spentMinor
     FROM categories c LEFT JOIN spending s ON s.category_id = c.id AND s.currency = 'UZS' AND s.occurred_on BETWEEN ? AND ?
     WHERE c.deleted_at IS NULL AND c.monthly_limit_minor IS NOT NULL GROUP BY c.id ORDER BY c.position`,
    [monthStart(month), monthEnd(month)],
  );
}
