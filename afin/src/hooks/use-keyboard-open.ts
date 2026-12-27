import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/** Telefonning o'z klaviaturasi ochiqmi */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // Android faqat "Did" hodisalarini yuboradi
    const when = Platform.OS === 'ios' ? 'Will' : 'Did';
    const show = Keyboard.addListener(`keyboard${when}Show`, () => setOpen(true));
    const hide = Keyboard.addListener(`keyboard${when}Hide`, () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}
