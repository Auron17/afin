import { useCallback, useEffect, useRef, useState } from 'react';
import { AfinSpeech } from '../../modules/afin-speech';
import { usualSpelling } from '@/domain/speech';

export type SpeechStatus = 'idle' | 'starting' | 'listening' | 'finishing';

export interface SpeechState {
  /** Bu qurilmada ovoz bilan yozish bormi */
  available: boolean;
  status: SpeechStatus;
  text: string;
  /** Model yuklanishi, foizda. null: yuklanmayapti */
  loading: number | null;
  error: string | null;
  start: () => void;
  stop: () => void;
}

const DENIED = 'Mikrofonga ruxsat yoʻq. Sozlamalar → Afin → Mikrofon orqali yoqing.';
/** Gapirib bo'lib shuncha jim turilsa, gap o'zi qabul qilinadi */
const SILENCE_MS = 3000;
const FAILED = 'Ovozni yozib boʻlmadi. Qayta urinib koʻring.';

export function useSpeech(onHeard: (text: string) => void): SpeechState {
  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Tugma ikki marta bosilsa, render kutilmasdan to'siladi
  const current = useRef<SpeechStatus>('idle');
  const mounted = useRef(true);
  const heard = useRef(onHeard);

  useEffect(() => {
    heard.current = onHeard;
  });

  const move = useCallback((next: SpeechStatus) => {
    current.current = next;
    setStatus(next);
    if (next !== 'starting') setLoading(null);
  }, []);

  const stop = useCallback(() => {
    if (!AfinSpeech || current.current !== 'listening') return;
    move('finishing');
    AfinSpeech.stop()
      .then((result) => {
        if (!mounted.current) return;
        const final = usualSpelling(result);
        setText(final);
        move('idle');
        heard.current(final);
      })
      .catch(() => {
        if (!mounted.current) return;
        setError(FAILED);
        move('idle');
      });
  }, [move]);

  const start = useCallback(() => {
    const speech = AfinSpeech;
    if (!speech || current.current !== 'idle') return;
    move('starting');
    setText('');
    setError(null);
    speech
      .requestPermission()
      .then(async (allowed) => {
        if (!mounted.current) return;
        if (!allowed) {
          setError(DENIED);
          move('idle');
          return;
        }
        await speech.start();
        if (mounted.current) move('listening');
        else await speech.cancel();
      })
      .catch(() => {
        if (!mounted.current) return;
        setError(FAILED);
        move('idle');
      });
  }, [move]);

  useEffect(() => {
    mounted.current = true;
    // Matn o'zgarmay turishi jimlik belgisi. Hali hech narsa aytilmagan bo'lsa, kutaveradi.
    let last = '';
    let silence: ReturnType<typeof setTimeout> | undefined;
    const onText = AfinSpeech?.addListener('onText', ({ text: said }) => {
      if (said === last) return;
      last = said;
      setText(usualSpelling(said));
      clearTimeout(silence);
      if (said) silence = setTimeout(stop, SILENCE_MS);
    });
    const onInterrupted = AfinSpeech?.addListener('onInterrupted', stop);
    const onLoading = AfinSpeech?.addListener('onLoading', ({ percent }) => setLoading(percent));
    return () => {
      mounted.current = false;
      clearTimeout(silence);
      onText?.remove();
      onInterrupted?.remove();
      onLoading?.remove();
      if (current.current !== 'idle') AfinSpeech?.cancel().catch(() => undefined);
    };
  }, [stop]);

  return { available: AfinSpeech !== null, status, text, loading, error, start, stop };
}
