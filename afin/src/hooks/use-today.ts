import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { todayIso } from '@/domain/dates';

/** Ilova qayta ochilganda kun almashgan bo'lsa yangilanadi. */
export function useToday(): string {
  const [today, setToday] = useState(() => todayIso());
  useEffect(() => {
    const subscription = AppState.addEventListener('change', () => setToday(todayIso()));
    return () => subscription.remove();
  }, []);
  return today;
}
