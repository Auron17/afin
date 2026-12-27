import { table, integer, text, primaryKey, index } from 'sdk/db';

// Afin'dagi har bir yozuv o'z holicha (JSON) turadi: ilova jadvali o'zgarsa, bu yer o'zgarmaydi.
export const rows = table('rows', {
  userId:    integer('user_id').notNull(),
  tbl:       text('tbl').notNull(),
  id:        text('id').notNull(),
  updatedAt: text('updated_at').notNull(),
  data:      text('data').notNull(),
  // Odam bo'yicha o'sib boradigan tartib raqami: qurilma oxirgi ko'rganidan keyingilarini so'raydi
  seq:       integer('seq').notNull(),
}, (t) => ({
  pk:  primaryKey({ columns: [t.userId, t.tbl, t.id] }),
  seq: index('rows_by_seq').on(t.userId, t.seq),
}));
