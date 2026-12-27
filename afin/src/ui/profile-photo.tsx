import { useState } from 'react';
import { Image } from 'react-native';
import type { TelegramUser } from '@/sync/telegram';
import { Avatar } from './icon';

/** Rasm ochilmasa (internet yo'q yoki formati mos emas), ismning bosh harfi ko'rinadi. */
export function ProfilePhoto({ user, size }: { user: TelegramUser; size: number }) {
  const [failed, setFailed] = useState(false);
  if (!user.photoUrl || failed) return <Avatar name={user.name} size={size} />;
  return <Image accessibilityIgnoresInvertColors source={{ uri: user.photoUrl }} onError={() => setFailed(true)} style={{ width: size, height: size, borderRadius: size / 2 }} />;
}
