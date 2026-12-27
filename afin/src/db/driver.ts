export type SqlValue = string | number | null;

/** Telefonda expo-sqlite, brauzerdagi sinov va testlarda sql.js shu interfeysni beradi. */
export interface Db {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: SqlValue[]): Promise<void>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
  first<T>(sql: string, params?: SqlValue[]): Promise<T | null>;
  transaction(work: () => Promise<void>): Promise<void>;
}
