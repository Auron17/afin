import { table, integer, text, primaryKey, index } from 'sdk/db';

// Eski, shifrlanmagan ombor. Yangi yozuv tushmaydi: odam birinchi marta yangi versiyani ochganda box'ga ko'chadi va o'chadi.
export const rows = table('rows', {
  userId:    integer('user_id').notNull(),
  tbl:       text('tbl').notNull(),
  id:        text('id').notNull(),
  updatedAt: text('updated_at').notNull(),
  data:      text('data').notNull(),
  seq:       integer('seq').notNull(),
}, (t) => ({
  pk:  primaryKey({ columns: [t.userId, t.tbl, t.id] }),
  seq: index('rows_by_seq').on(t.userId, t.seq),
}));

// Odamning kaliti emas, faqat uning belgisi: qurilmalar bir xil kalit ishlatayotganini tekshirish uchun.
export const vaults = table('vaults', {
  userId: integer('user_id').primaryKey(),
  keyId:  text('key_id').notNull(),
});

// Shifrlangan yozuvlar. id ham yashirin (kalit bilan olingan hash), data AES-256-GCM. Ochiq: faqat o'zgargan vaqti va soni.
export const box = table('box', {
  userId:    integer('user_id').notNull(),
  id:        text('id').notNull(),
  updatedAt: text('updated_at').notNull(),
  data:      text('data').notNull(),
  // Odam bo'yicha o'sib boradigan tartib raqami: qurilma oxirgi ko'rganidan keyingilarini so'raydi
  seq:       integer('seq').notNull(),
}, (t) => ({
  pk:  primaryKey({ columns: [t.userId, t.id] }),
  seq: index('box_by_seq').on(t.userId, t.seq),
}));
