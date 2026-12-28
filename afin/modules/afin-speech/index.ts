import { requireOptionalNativeModule } from 'expo';
import type { SpeechModule } from './types';

/** Expo Go'da va ovozsiz eski APK'da null. Mini App'da index.web.ts. */
export const AfinSpeech = requireOptionalNativeModule<SpeechModule>('AfinSpeech');
