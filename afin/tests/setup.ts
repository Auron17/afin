import { vi } from 'vitest';

// Telefonda expo-crypto Swift'da ishlaydi. Testda xuddi shu format (IV + shifr + tag) Node'ning WebCrypto'si bilan.
vi.mock('expo-crypto', () => {
  const { subtle } = globalThis.crypto;
  const bytes = (base64: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const base64 = (data: Uint8Array): string => btoa(String.fromCharCode(...data));
  const gcm = (iv: Uint8Array<ArrayBuffer>, aad: string): AesGcmParams => ({ name: 'AES-GCM', iv, additionalData: bytes(aad) });
  return {
    randomUUID: () => globalThis.crypto.randomUUID(),
    getRandomBytesAsync: async (count: number) => globalThis.crypto.getRandomValues(new Uint8Array(count)),
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: async (algorithm: string, text: string) => Array.from(new Uint8Array(await subtle.digest(algorithm, new TextEncoder().encode(text))), (byte) => byte.toString(16).padStart(2, '0')).join(''),
    AESEncryptionKey: { import: async (hex: string) => subtle.importKey('raw', Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16)), 'AES-GCM', false, ['encrypt', 'decrypt']) },
    AESSealedData: { fromCombined: (combined: string) => bytes(combined) },
    aesEncryptAsync: async (text: string, key: CryptoKey, options: { additionalData: string }) => {
      const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
      const sealed = new Uint8Array(await subtle.encrypt(gcm(iv, options.additionalData), key, bytes(text)));
      return { combined: async () => base64(new Uint8Array([...iv, ...sealed])) };
    },
    aesDecryptAsync: async (combined: Uint8Array<ArrayBuffer>, key: CryptoKey, options: { additionalData: string }) =>
      base64(new Uint8Array(await subtle.decrypt(gcm(combined.slice(0, 12), options.additionalData), key, combined.slice(12)))),
  };
});
