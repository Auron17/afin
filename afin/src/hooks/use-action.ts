import { useCallback, useRef, useState } from 'react';
import type { Db } from '@/db/driver';
import { useDb } from '@/db/provider';
import { errorText } from '@/services/errors';

export interface ActionState {
  pending: boolean;
  error: string | null;
  /** Ish muvaffaqiyatli tugasagina `onDone` chaqiriladi, forma undan oldin yopilmaydi. */
  run: (work: (db: Db) => Promise<unknown>, onDone?: () => void) => void;
  clearError: () => void;
}

export function useAction(): ActionState {
  const db = useDb();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback<ActionState['run']>(
    (work, onDone) => {
      if (busy.current) return;
      busy.current = true;
      setPending(true);
      setError(null);
      work(db)
        .then(() => onDone?.())
        .catch((reason: unknown) => setError(errorText(reason)))
        .finally(() => {
          busy.current = false;
          setPending(false);
        });
    },
    [db],
  );
  const clearError = useCallback(() => setError(null), []);
  return { pending, error, run, clearError };
}
