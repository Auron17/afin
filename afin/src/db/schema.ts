import type { Db } from './driver';
import { CATEGORY_SEEDS, FEE_CATEGORY_ID, INTEREST_CATEGORY_ID, seedCategories } from './seed';

const COMMON = 'created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT';

const VERSION_1 = `
CREATE TABLE wallets (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('cash','card')),
  currency TEXT NOT NULL CHECK (currency IN ('UZS','USD')), opening_minor INTEGER NOT NULL DEFAULT 0,
  position INTEGER NOT NULL, ${COMMON});
CREATE TABLE categories (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, icon TEXT NOT NULL, color_from TEXT NOT NULL, color_to TEXT NOT NULL,
  nature TEXT NOT NULL CHECK (nature IN ('need','want')), monthly_limit_minor INTEGER, position INTEGER NOT NULL, ${COMMON});
CREATE TABLE people (id TEXT PRIMARY KEY, name TEXT NOT NULL, spoken_forms TEXT, ${COMMON});
CREATE TABLE debts (
  id TEXT PRIMARY KEY, person_id TEXT NOT NULL REFERENCES people(id), direction TEXT NOT NULL CHECK (direction IN ('lent','borrowed')),
  currency TEXT NOT NULL, amount_minor INTEGER NOT NULL CHECK (amount_minor > 0), opened_on TEXT NOT NULL, due_on TEXT, ${COMMON});
CREATE TABLE loans (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, currency TEXT NOT NULL, principal_minor INTEGER NOT NULL CHECK (principal_minor > 0),
  rate_milli INTEGER NOT NULL CHECK (rate_milli >= 0), method TEXT NOT NULL CHECK (method IN ('annuity','differential','simple','compound')),
  compounding TEXT NOT NULL CHECK (compounding IN ('day','month','year')), term_months INTEGER NOT NULL CHECK (term_months > 0),
  start_on TEXT NOT NULL, payment_day INTEGER NOT NULL, ${COMMON});
CREATE TABLE entries (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('income','expense','transfer','debt','loan')),
  flow TEXT NOT NULL CHECK (flow IN ('in','out','move')), amount_minor INTEGER NOT NULL CHECK (amount_minor > 0), currency TEXT NOT NULL,
  wallet_id TEXT REFERENCES wallets(id), to_wallet_id TEXT REFERENCES wallets(id), to_amount_minor INTEGER,
  category_id TEXT REFERENCES categories(id), item TEXT NOT NULL DEFAULT '', occurred_on TEXT NOT NULL, spoken_text TEXT,
  debt_id TEXT REFERENCES debts(id), loan_id TEXT REFERENCES loans(id), ${COMMON},
  CHECK (kind <> 'transfer' OR (wallet_id IS NOT NULL AND to_wallet_id IS NOT NULL AND to_wallet_id <> wallet_id AND to_amount_minor > 0)));
CREATE INDEX entries_by_date ON entries (occurred_on DESC, created_at DESC);
CREATE INDEX entries_by_debt ON entries (debt_id);
CREATE TABLE loan_payments (
  id TEXT PRIMARY KEY, loan_id TEXT NOT NULL REFERENCES loans(id), entry_id TEXT REFERENCES entries(id), period INTEGER,
  paid_on TEXT NOT NULL, principal_minor INTEGER NOT NULL, interest_minor INTEGER NOT NULL, penalty_minor INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL CHECK (state IN ('planned','actual')), ${COMMON});
CREATE INDEX loan_payments_by_loan ON loan_payments (loan_id);
CREATE TABLE findings (
  id TEXT PRIMARY KEY, month TEXT NOT NULL, finding_key TEXT NOT NULL, entry_id TEXT, verdict TEXT NOT NULL,
  reason TEXT NOT NULL, answer TEXT, ${COMMON}, UNIQUE (month, finding_key));
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Hisob qoidasi: xarajat = oddiy chiqim + kredit to'lovining foizi va jarimasi. Qarz va asosiy qarz bunga kirmaydi.
CREATE VIEW spending AS
  SELECT id, occurred_on, currency, amount_minor, category_id, item FROM entries WHERE kind = 'expense' AND deleted_at IS NULL
  UNION ALL
  SELECT e.id, e.occurred_on, e.currency, p.interest_minor + p.penalty_minor, '${INTEREST_CATEGORY_ID}', e.item
  FROM loan_payments p JOIN entries e ON e.id = p.entry_id
  WHERE p.state = 'actual' AND p.deleted_at IS NULL AND e.deleted_at IS NULL AND p.interest_minor + p.penalty_minor > 0;

CREATE VIEW wallet_moves AS
  SELECT wallet_id, CASE flow WHEN 'in' THEN amount_minor ELSE -amount_minor END AS delta_minor
  FROM entries WHERE wallet_id IS NOT NULL AND deleted_at IS NULL
  UNION ALL
  SELECT to_wallet_id, to_amount_minor FROM entries WHERE kind = 'transfer' AND deleted_at IS NULL;
`;

/**
 * amount_minor: to'langan yoki o'tkazilgan summa. fee_minor hamyondan ustiga yechiladi va alohida xarajat (Komissiya).
 * cashback_minor hamyonga qaytadi va shu xarajatni kamaytiradi, kirim emas.
 */
const VIEWS_WITH_EXTRAS = `
DROP VIEW spending;
DROP VIEW wallet_moves;
ALTER TABLE entries ADD COLUMN fee_minor INTEGER NOT NULL DEFAULT 0;
ALTER TABLE entries ADD COLUMN cashback_minor INTEGER NOT NULL DEFAULT 0;
CREATE VIEW spending AS
  SELECT id, occurred_on, currency, amount_minor - cashback_minor AS amount_minor, category_id, item
  FROM entries WHERE kind = 'expense' AND deleted_at IS NULL
  UNION ALL
  SELECT id || ':fee', occurred_on, currency, fee_minor, '${FEE_CATEGORY_ID}', '' FROM entries WHERE fee_minor > 0 AND deleted_at IS NULL
  UNION ALL
  SELECT e.id, e.occurred_on, e.currency, p.interest_minor + p.penalty_minor, '${INTEREST_CATEGORY_ID}', e.item
  FROM loan_payments p JOIN entries e ON e.id = p.entry_id
  WHERE p.state = 'actual' AND p.deleted_at IS NULL AND e.deleted_at IS NULL AND p.interest_minor + p.penalty_minor > 0;
CREATE VIEW wallet_moves AS
  SELECT wallet_id, CASE flow WHEN 'in' THEN amount_minor ELSE -amount_minor END - fee_minor + cashback_minor AS delta_minor
  FROM entries WHERE wallet_id IS NOT NULL AND deleted_at IS NULL
  UNION ALL
  SELECT to_wallet_id, to_amount_minor FROM entries WHERE kind = 'transfer' AND deleted_at IS NULL;
`;

const migrations: ((db: Db) => Promise<void>)[] = [
  async (db) => {
    await db.exec(VERSION_1);
    await seedCategories(db);
  },
  // Qurilmalarni tenglashtirish. synced: yozuvning serverga yetib borgan oxirgi holati, undan farqi bor yozuv yuboriladi.
  async (db) => {
    await db.exec('CREATE TABLE synced (tbl TEXT NOT NULL, id TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (tbl, id))');
    // Bir xil xulosa ikki qurilmada bitta ID olsin
    await db.exec("UPDATE findings SET id = month || ':' || finding_key");
    // Yangi qurilmadagi tegilmagan toifa eski qurilmada o'zgartirilganini bosib ketmasin
    await db.exec("UPDATE categories SET updated_at = '2026-01-01T00:00:00.000Z' WHERE updated_at = created_at");
  },
  // O'chirilgan va o'zgartirilgan yozuvlar tarixi
  async (db) => {
    await db.exec(`CREATE TABLE changes (
      id TEXT PRIMARY KEY, action TEXT NOT NULL CHECK (action IN ('edit','delete')), title TEXT NOT NULL, lines TEXT NOT NULL,
      device TEXT NOT NULL, ${COMMON})`);
    await db.exec('CREATE INDEX changes_by_date ON changes (created_at DESC)');
    // Eski versiya notanish jadval qatorlarini tashlab o'tgan bo'lishi mumkin: hammasi bir marta qayta olinadi
    await db.exec("DELETE FROM settings WHERE key = 'sync_cursor'");
  },
  // Komissiya va keshbek
  async (db) => {
    await db.exec(VIEWS_WITH_EXTRAS);
    const fee = CATEGORY_SEEDS.find((seed) => seed.id === FEE_CATEGORY_ID);
    if (fee) {
      const at = '2026-01-01T00:00:00.000Z';
      await db.run(
        `INSERT OR IGNORE INTO categories (id, name, icon, color_from, color_to, nature, position, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)`,
        [fee.id, fee.name, fee.icon, fee.from, fee.to, fee.nature, CATEGORY_SEEDS.indexOf(fee), at, at],
      );
    }
    // Eski versiya yangi ustunlarni tashlab o'tgan bo'lishi mumkin: hammasi bir marta qayta olinadi
    await db.exec("DELETE FROM settings WHERE key = 'sync_cursor'");
  },
];

export async function migrate(db: Db): Promise<void> {
  const row = await db.first<{ user_version: number }>('PRAGMA user_version');
  for (let version = row?.user_version ?? 0; version < migrations.length; version += 1) {
    const step = migrations[version];
    if (!step) continue;
    await db.transaction(async () => {
      await step(db);
      await db.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
}
