import { useCallback, useEffect, useRef, useState } from 'react';
import { onDataChange } from '@/db/changes';
import type { Db } from '@/db/driver';
import { useDb } from '@/db/provider';
import { errorText } from '@/services/errors';

export type QueryState<T> =
  | { status: 'loading'; data: undefined }
  | { status: 'error'; data: undefined; message: string; retry: () => void }
  | { status: 'success'; data: T };

/** Bazadan o'qiydi va har yozuvdan keyin o'zi yangilanadi. `key` o'zgarsa qayta o'qiydi. */
export function useQuery<T>(key: string, load: (db: Db) => Promise<T>): QueryState<T> {
  const db = useDb();
  const loader = useRef(load);
  loader.current = load;
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{ data: T } | { message: string } | null>(null);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => onDataChange(refresh), [refresh]);

  useEffect(() => {
    let active = true;
    loader.current(db).then(
      (data) => active && setResult({ data }),
      (error: unknown) => active && setResult({ message: errorText(error) }),
    );
    return () => {
      active = false;
    };
  }, [db, key, version]);

  if (result === null) return { status: 'loading', data: undefined };
  if ('message' in result) return { status: 'error', data: undefined, message: result.message, retry: refresh };
  return { status: 'success', data: result.data };
}
