export interface SpeechEvents {
  /** Shu paytgacha aytilgan butun matn; oxirgi so'zlari hali o'zgarishi mumkin */
  onText: (event: { text: string }) => void;
  /** Mikrofon o'zi o'chdi (qo'ng'iroq, fon, 60 soniya). Matnni `stop` qaytaradi */
  onInterrupted: () => void;
  /** Faqat Mini App: model birinchi marta yuklanmoqda */
  onLoading: (event: { percent: number }) => void;
}

export interface SpeechModule {
  requestPermission(): Promise<boolean>;
  start(): Promise<void>;
  stop(): Promise<string>;
  cancel(): Promise<void>;
  addListener<K extends keyof SpeechEvents>(name: K, listener: SpeechEvents[K]): { remove: () => void };
}
