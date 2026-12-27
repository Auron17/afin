import type { SpeechModule } from './types';

const FOLDER = '/ovoz/';
/** Yuklanadigan modelning hajmi: foizni ko'rsatish uchun */
const MODEL_BYTES = 36_129_699;

type Listener = (event: { text: string } & { percent: number }) => void;
type Reply = { type: 'done'; id: number; result: string } | { type: 'failed'; id: number; message: string }
  | { type: 'text'; text: string } | { type: 'loading'; percent: number } | { type: 'interrupted' };

/** Mini App: model shu qurilmaning brauzerida ishlaydi, ovoz hech qayerga yuborilmaydi. */
function createModule(): SpeechModule {
  const listeners = new Map<string, Set<Listener>>();
  const emit = (name: string, event: { text?: string; percent?: number } = {}): void =>
    listeners.get(name)?.forEach((listener) => listener({ text: event.text ?? '', percent: event.percent ?? 0 }));
  const waiting = new Map<number, { resolve: (text: string) => void; reject: (error: Error) => void }>();
  let worker: Worker | null = null;
  let nextId = 0;
  let context: AudioContext | null = null;
  let stream: MediaStream | null = null;

  const ask = (type: 'load' | 'begin' | 'finish' | 'cancel'): Promise<string> => {
    if (!worker) {
      worker = new Worker(`${FOLDER}worker.js`);
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (data.type === 'text') emit('onText', { text: data.text });
        else if (data.type === 'loading') emit('onLoading', { percent: data.percent });
        else if (data.type === 'interrupted') interrupt();
        else {
          const call = waiting.get(data.id);
          waiting.delete(data.id);
          if (data.type === 'done') call?.resolve(data.result);
          else call?.reject(new Error(data.message));
        }
      };
      worker.onerror = () => {
        waiting.forEach((call) => call.reject(new Error('worker')));
        waiting.clear();
        worker = null;
      };
    }
    const id = (nextId += 1);
    const target = worker;
    return new Promise((resolve, reject) => {
      waiting.set(id, { resolve, reject });
      target.postMessage({ type, id, total: MODEL_BYTES });
    });
  };

  const closeMicrophone = (): void => {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    void context?.close();
    context = null;
  };

  function interrupt(): void {
    if (!context) return;
    closeMicrophone();
    emit('onInterrupted');
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) interrupt();
  });

  return {
    async requestPermission() {
      closeMicrophone();
      // iOS ovoz oqimini faqat tugma bosilgan zahoti ochishga ruxsat beradi
      context = new AudioContext();
      void context.resume();
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        return true;
      } catch {
        closeMicrophone();
        return false;
      }
    },
    async start() {
      await ask('load');
      await ask('begin');
      // Model yuklanguncha sahifa yopilgan bo'lishi mumkin
      if (!context || !stream) throw new Error('mikrofon yopilgan');
      await context.audioWorklet.addModule(`${FOLDER}microphone.js`);
      const node = new AudioWorkletNode(context, 'microphone');
      node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => worker?.postMessage({ type: 'audio', samples: data }, [data.buffer]);
      context.createMediaStreamSource(stream).connect(node);
      stream.getAudioTracks().forEach((track) => track.addEventListener('ended', interrupt));
      if (context.state === 'suspended') await context.resume();
    },
    async stop() {
      // Odam ko'pincha oxirgi bo'g'in tugamasdan tugmani bosadi
      if (context) await new Promise((resolve) => setTimeout(resolve, 250));
      closeMicrophone();
      return ask('finish');
    },
    async cancel() {
      closeMicrophone();
      if (worker) await ask('cancel');
    },
    addListener(name, listener) {
      const all = listeners.get(name) ?? new Set();
      listeners.set(name, all.add(listener as Listener));
      return { remove: () => void all.delete(listener as Listener) };
    },
  };
}

const supported = typeof window !== 'undefined' && 'Telegram' in window && 'mediaDevices' in navigator && 'AudioWorkletNode' in window && 'DecompressionStream' in window;

export const AfinSpeech: SpeechModule | null = supported ? createModule() : null;
