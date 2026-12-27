import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Linking } from 'react-native';
import { onDataChange } from '@/db/changes';
import { useDb } from '@/db/provider';
import { errorText, UserError } from '@/services/errors';
import { resumeSync, setSyncOwner, syncOwner, syncStopped } from '@/services/sync-service';
import { openLink } from './cipher';
import { clearSession, forgetLinkNonce, isMiniApp, loadKey, loadSession, newLinkNonce, pendingLinkNonce, saveSession } from './session';
import { askLinkUrl, readLinkCode, readReturnUrl, SessionExpired, WrongKey, type Session } from './telegram';
import { Erased, eraseServer, syncAll, syncDevice } from './vault';

const EVERY_MS = 20_000;
const AFTER_WRITE_MS = 800;

/** locked: shifr kaliti topilmadi yoki mos emas. erased: serverdagi yozuvlar o'chirilgan, qayta yoqilmaguncha to'xtagan */
export type SyncStatus = 'syncing' | 'done' | 'offline' | 'expired' | 'locked' | 'erased';

export interface SyncState {
  /** undefined: hali o'qilmadi, null: Telegram'ga ulanmagan */
  session: Session | null | undefined;
  /** Bu telefon oldin ulangan edi, lekin hozir qayta ulash kerak */
  wasLinked: boolean;
  status: SyncStatus;
  /** Oxirgi muvaffaqiyatli tenglashtirish */
  lastAt: Date | null;
  sync: () => void;
  link: (code: string) => Promise<void>;
  /** Telegram'ni ochadi, u yerda "Ulash" bosilsa, ilovaga o'zi qaytadi */
  askLink: () => Promise<void>;
  /** Telegram'dan qaytgandan keyingi holat */
  linking: boolean;
  linkError: string | null;
  unlink: () => Promise<void>;
  /** Serverdagi hamma yozuvni butunlay o'chiradi va tenglashtirishni to'xtatadi */
  erase: () => Promise<void>;
  /** Mini App: o'chirilgandan keyin qayta yoqish. Telefonda buning o'rniga qayta ulanadi */
  resume: () => Promise<void>;
}

const SyncContext = createContext<SyncState | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [status, setStatus] = useState<SyncStatus>('syncing');
  const [lastAt, setLastAt] = useState<Date | null>(null);
  const [wasLinked, setWasLinked] = useState(false);
  const running = useRef(false);
  const again = useRef(false);

  useEffect(() => {
    loadSession().then(setSession, () => setSession(null));
    syncOwner(db).then((owner) => setWasLinked(owner !== null), () => undefined);
    syncStopped(db).then((stopped) => stopped && setStatus('erased'), () => undefined);
  }, [db]);

  const stop = useCallback(async () => {
    await clearSession();
    setLastAt(null);
    setStatus('erased');
    // Mini App'da hisob Telegram'ning o'zidan keladi, telefonda esa ulanish uziladi
    if (!isMiniApp) setSession(null);
  }, []);

  const sync = useCallback(() => {
    if (!session) return;
    // Bir vaqtda bitta: ish ketayotganda kelgan so'rov undan keyin bajariladi
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    setStatus('syncing');
    syncDevice(db, session, loadKey)
      .then(
        () => {
          setStatus('done');
          setLastAt(new Date());
        },
        (error: unknown) => {
          again.current = false;
          if (error instanceof Erased) return stop();
          setStatus(error instanceof SessionExpired ? 'expired' : error instanceof WrongKey ? 'locked' : 'offline');
          return undefined;
        },
      )
      .finally(() => {
        running.current = false;
        if (again.current) {
          again.current = false;
          sync();
        }
      });
  }, [db, session, stop]);

  const stopped = status === 'expired' || status === 'locked' || status === 'erased';
  useEffect(() => {
    if (!session || stopped) return undefined;
    let soon: ReturnType<typeof setTimeout> | undefined;
    sync();
    const every = setInterval(() => {
      if (AppState.currentState === 'active') sync();
    }, EVERY_MS);
    const stopData = onDataChange(() => {
      clearTimeout(soon);
      soon = setTimeout(sync, AFTER_WRITE_MS);
    });
    const app = AppState.addEventListener('change', (next) => {
      if (next === 'active') sync();
    });
    return () => {
      clearTimeout(soon);
      clearInterval(every);
      stopData();
      app.remove();
    };
  }, [session, stopped, sync]);

  const link = useCallback(
    async (code: string) => {
      const { session: next, key } = readLinkCode(code) ?? {};
      if (!next || !key) throw new UserError('Kod notoʻgʻri. Botdan toʻliq nusxalab, qayta qoʻying.');
      const owner = await syncOwner(db);
      if (owner !== null && owner !== String(next.user.id)) throw new UserError('Bu telefondagi yozuvlar boshqa Telegram hisobiga tegishli.');
      try {
        await syncAll(db, next, key);
      } catch (error) {
        throw new UserError(error instanceof SessionExpired || error instanceof WrongKey ? 'Kod eskirgan. Botdan yangi kod oling.' : 'Serverga ulanib boʻlmadi. Internetni tekshiring.');
      }
      await setSyncOwner(db, next.user.id);
      await resumeSync(db);
      await saveSession(next, key);
      setWasLinked(true);
      setStatus('done');
      setLastAt(new Date());
      setSession(next);
    },
    [db],
  );

  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  const askLink = useCallback(async () => {
    setLinkError(null);
    const nonce = await newLinkNonce();
    await Linking.openURL(askLinkUrl(nonce)).catch(() => {
      throw new UserError('Telegram ochilmadi. U oʻrnatilganini tekshiring.');
    });
  }, []);

  useEffect(() => {
    if (isMiniApp) return undefined;
    const open = async (url: string | null | undefined): Promise<void> => {
      const sealed = url ? readReturnUrl(url) : null;
      const nonce = sealed ? await pendingLinkNonce() : null;
      // Biz so'ramagan, soxta yoki ishlatib bo'lingan havola jim tashlanadi
      const code = sealed && nonce ? await openLink(nonce, sealed) : null;
      if (!code) return;
      await forgetLinkNonce();
      setLinking(true);
      setLinkError(null);
      try {
        await link(code);
      } catch (error) {
        setLinkError(errorText(error));
      } finally {
        setLinking(false);
      }
    };
    Linking.getInitialURL().then(open).catch(() => undefined);
    const subscription = Linking.addEventListener('url', ({ url }) => void open(url));
    return () => subscription.remove();
  }, [link]);

  const unlink = useCallback(async () => {
    await clearSession();
    setSession(null);
    setLastAt(null);
  }, []);

  const erase = useCallback(async () => {
    if (!session) return;
    try {
      await eraseServer(db, session);
    } catch (error) {
      throw new UserError(error instanceof SessionExpired ? 'Ulanish eskirgan. Qayta ulab, keyin oʻchiring.' : 'Oʻchirib boʻlmadi. Internetni tekshirib, qayta urinib koʻring.');
    }
    await stop();
  }, [db, session, stop]);

  const resume = useCallback(async () => {
    await resumeSync(db);
    setStatus('syncing');
  }, [db]);

  const value = useMemo(
    () => ({ session, wasLinked, status, lastAt, sync, link, askLink, linking, linkError, unlink, erase, resume }),
    [session, wasLinked, status, lastAt, sync, link, askLink, linking, linkError, unlink, erase, resume],
  );
  return <SyncContext value={value}>{children}</SyncContext>;
}

export function useSync(): SyncState {
  const state = use(SyncContext);
  if (!state) throw new Error('SyncProvider topilmadi');
  return state;
}
