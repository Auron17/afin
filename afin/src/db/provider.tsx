import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { ErrorState, StartState } from '@/ui/states';
import { ensureFirstWallets } from '@/services/wallet-service';
import type { Db } from './driver';
import { openDb } from './open';
import { migrate } from './schema';

const DbContext = createContext<Db | null>(null);

interface DbProviderProps {
  children: ReactNode;
  /** Sinov sahifasi uchun: ochilgan bazani tayyorlab beradi */
  prepare?: (db: Db) => Promise<void>;
  /** Mini App uchun: birinchi hamyonlar ochilishidan oldin serverdagi yozuvlarni qo'yadi */
  restore?: (db: Db) => Promise<void>;
}

export function DbProvider({ children, prepare, restore }: DbProviderProps) {
  const [db, setDb] = useState<Db | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    const start = async (): Promise<void> => {
      const opened = await openDb();
      await migrate(opened);
      await restore?.(opened);
      await ensureFirstWallets(opened);
      await prepare?.(opened);
      if (active) setDb(opened);
    };
    start().catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
    };
  }, [attempt, prepare, restore]);

  if (failed) {
    return (
      <ErrorState
        message="Maʼlumotlar bazasi ochilmadi."
        onRetry={() => {
          setFailed(false);
          setAttempt((value) => value + 1);
        }}
      />
    );
  }
  if (!db) return <StartState />;
  return <DbContext value={db}>{children}</DbContext>;
}

export function useDb(): Db {
  const db = use(DbContext);
  if (!db) throw new Error('DbProvider topilmadi');
  return db;
}
