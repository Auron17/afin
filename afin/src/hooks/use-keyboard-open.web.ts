import { useEffect, useState } from 'react';

const isTextField = (target: EventTarget | null): boolean => target instanceof HTMLInputElement && target.type !== 'date';

/** Brauzer klaviatura ochilganini aytmaydi: sensorli ekranda matn maydoni tanlangan bo'lsa, u ochiq. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!window.matchMedia('(pointer: coarse)').matches) return undefined;
    const show = (event: FocusEvent): void => setOpen(isTextField(event.target));
    const hide = (): void => setOpen(false);
    document.addEventListener('focusin', show);
    document.addEventListener('focusout', hide);
    return () => {
      document.removeEventListener('focusin', show);
      document.removeEventListener('focusout', hide);
    };
  }, []);
  return open;
}
