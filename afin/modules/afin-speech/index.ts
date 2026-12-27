import { requireOptionalNativeModule } from 'expo';
import type { SpeechModule } from './types';

/** Android va Expo Go'da null. Mini App'da index.web.ts. */
export const AfinSpeech = requireOptionalNativeModule<SpeechModule>('AfinSpeech');
