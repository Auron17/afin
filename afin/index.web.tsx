import { registerRootComponent } from 'expo';
import { useState } from 'react';
import { App } from '@/app';
import type { Db } from '@/db/driver';
import { prepareSample } from '@/preview/sample';
import { LinkPhoneScreen } from '@/screens/link-phone-screen';
import { askedNonce, isMiniApp, loadKey, loadSession } from '@/sync/session.web';
import { readSession } from '@/sync/telegram';
import { syncAll } from '@/sync/vault';
import { ErrorState } from '@/ui/states';

/** Internet bo'lmasa, saqlangan nusxa bilan ochiladi, tenglashtirish keyin davom etadi. */
async function restore(db: Db): Promise<void> {
  const session = await loadSession();
  if (session) await loadKey(session).then((key) => syncAll(db, session, key)).catch(() => undefined);
}

if (isMiniApp) {
  const app = window.Telegram?.WebApp;
  app?.ready();
  app?.expand();
  app?.disableVerticalSwipes?.();
  app?.setBackgroundColor?.('#F2F2F7');
  app?.setHeaderColor?.('#C6E1FF');
}

// Telegram'da haqiqiy yozuvlar, oddiy brauzerda sinov uchun namuna bilan ochiladi.
function WebApp() {
  const [nonce, setNonce] = useState(askedNonce);
  if (!isMiniApp) return <App prepare={prepareSample} />;
  const app = window.Telegram?.WebApp;
  const session = readSession(app?.initData ?? '');
  if (!session) return <ErrorState message="Afin’ni Telegram’dagi @afinhamyonbot orqali oching." />;
  // Safari ochiladi, chunki ilovaga faqat u qaytara oladi
  if (nonce) return <LinkPhoneScreen session={session} nonce={nonce} onOpen={(url) => app?.openLink(url, { try_browser: 'safari' })} onDone={() => setNonce(null)} />;
  return <App restore={restore} />;
}

registerRootComponent(WebApp);
