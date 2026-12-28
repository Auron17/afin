import { dictionaryCategory, isGasWord, plain, withoutCase, wordMatches } from './speech';
import type { Category } from './types';

/** Oldin shu izoh bilan yozilgan xarajat qaysi toifaga qo'yilgan. key: izohning qo'shimchasiz so'zlari */
export interface Learned {
  key: string;
  categoryId: string;
}

const stems = (text: string): string[] =>
  text.split(/\s+/).map((word) => plain(withoutCase(word)).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);

export const learnedKey = (item: string): string => stems(item).join(' ');

/**
 * Izohdan toifani topadi: avval odamning o'zi oldin qo'ygani, keyin toifa nomi, oxirida tayyor lug'at.
 * learned yangisidan eskisiga qarab keladi, shuning uchun oxirgi tuzatish ustun.
 */
export function guessCategory(
  item: string, categories: readonly Category[], learned: readonly Learned[], seedId: (position: number | null) => string | null,
): string | null {
  const words = stems(item);
  if (words.length === 0) return null;
  const live = new Set(categories.map((category) => category.id));
  const known = learned.filter((one) => live.has(one.categoryId));
  const byKey = (key: string): string | undefined => known.find((one) => one.key === key)?.categoryId;
  const first = (group: readonly string[], find: (word: string) => string | null | undefined): string | null => {
    for (const word of group) {
      const id = find(word);
      if (id && live.has(id)) return id;
    }
    return null;
  };
  const byName = (group: readonly string[]): string | null =>
    categories.find((category) => plain(category.name).split(/[\s-]+/).every((part) => group.some((word) => wordMatches(word, part))))?.id ?? null;
  const byDictionary = (word: string): string | null => seedId(dictionaryCategory(word));
  // "Uyga gaz" va "mashinaga gaz" ikki xil toifa: gapdagi boshqa so'z aniqroq, gaz oxirida qaraladi
  const sure = words.filter((word) => !isGasWord(word));
  const gas = words.filter(isGasWord);
  return byKey(words.join(' ')) ?? first(sure, byKey) ?? byName(sure) ?? first(sure, byDictionary) ?? first(gas, byKey) ?? first(gas, byDictionary);
}
