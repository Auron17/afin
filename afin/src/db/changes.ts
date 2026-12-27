import type { Db } from './driver';

type Listener = () => void;
const listeners = new Set<Listener>();

export function onDataChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Hamma yozish shu yerdan o'tadi: bitta tranzaksiya, so'ng ochiq ekranlar yangilanadi. */
export async function write(db: Db, work: () => Promise<void>): Promise<void> {
  await db.transaction(work);
  listeners.forEach((listener) => listener());
}
