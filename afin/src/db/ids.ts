import { randomUUID } from 'expo-crypto';

export const newId = (): string => randomUUID();
export const nowStamp = (): string => new Date().toISOString();
