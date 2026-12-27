import type { Database } from 'sql.js';
import type { Db, SqlValue } from './driver';

export function createSqlJsDb(database: Database, onCommit: () => void = () => undefined): Db {
  let depth = 0;
  let queue: Promise<void> = Promise.resolve();
  const all = async <T>(sql: string, params: SqlValue[] = []): Promise<T[]> => {
    const statement = database.prepare(sql);
    try {
      statement.bind(params);
      const rows: T[] = [];
      while (statement.step()) rows.push(statement.getAsObject() as T);
      return rows;
    } finally {
      statement.free();
    }
  };
  return {
    async exec(sql) {
      database.exec(sql);
    },
    async run(sql, params = []) {
      database.run(sql, params);
      if (depth === 0) onCommit();
    },
    all,
    async first<T>(sql: string, params: SqlValue[] = []) {
      const rows = await all<T>(sql, params);
      return rows[0] ?? null;
    },
    transaction(work) {
      const run = async (): Promise<void> => {
        database.exec('BEGIN');
        depth += 1;
        try {
          await work();
          database.exec('COMMIT');
        } catch (error) {
          database.exec('ROLLBACK');
          throw error;
        } finally {
          depth -= 1;
        }
        onCommit();
      };
      const result = queue.then(run);
      queue = result.catch(() => undefined);
      return result;
    },
  };
}
