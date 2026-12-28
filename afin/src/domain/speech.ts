import { addDays, daysBetween, isValidIso, partsOf, toIso } from './dates';
import type { Currency, DebtDirection, Wallet, WalletKind } from './types';

export interface SpokenEntry {
  /** repay: qarz qaytarilgan, transfer: hamyondan hamyonga o'tgan; ikkalasi bu formada yozilmaydi. null: gapdan turi bilinmadi */
  mode: 'expense' | 'income' | 'debt' | 'loan' | 'repay' | 'transfer' | null;
  /** So'm yoki dollarda, 0: summa eshitilmadi */
  amount: number;
  currency: Currency | null;
  /** Gapda bittadan ortiq pul summasi bor */
  several: boolean;
  item: string;
  date: string | null;
  direction: DebtDirection | null;
  person: string;
  /** Qarz ilovadan oldin olingan yoki berilgan: puli hozirgi hamyonga tegmaydi */
  old: boolean;
  /** Aytilgan hamyon turi, null: aytilmadi */
  walletKind: WalletKind | null;
  /** Aytilgan komissiya va keshbek: "1%" yoki so'mda "1000", bo'sh: aytilmadi */
  fee: string;
  cashback: string;
  /** Komissiya yoki keshbek aytilgan, lekin raqami eshitilmagan */
  extraUnheard: 'Komissiya' | 'Keshbek' | null;
  /** Aytilgan, lekin ro'yxatda yo'q bank yoki karta nomi: "Uzum" */
  unknownWallet: string | null;
  /** Aytilgan nom, tur va valyutaga mos hamyon, null: hech biri aytilmadi yoki mosi yo'q */
  walletId: string | null;
}

const UNITS: Record<string, number> = { bir: 1, ikki: 2, uch: 3, "to'rt": 4, besh: 5, olti: 6, yetti: 7, sakkiz: 8, "to'qqiz": 9 };
const TENS: Record<string, number> = {
  "o'n": 10, yigirma: 20, "o'ttiz": 30, qirq: 40, ellik: 50, oltmish: 60, yetmish: 70, sakson: 80, "to'qson": 90,
};
const SCALES: Record<string, number> = { ming: 1e3, million: 1e6, mln: 1e6, milliard: 1e9, mlrd: 1e9 };
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

/** Tartib raqami seed.ts dagi toifalar bilan bir xil. Uch harfli so'zlar faqat qo'shimcha bilan yoki yolg'iz mos keladi. */
const CATEGORY_WORDS: readonly [number, readonly string[]][] = [
  [1, ['bozor', 'oziq', 'ovqat', 'non', "go'sht", 'sabzavot', 'meva', 'market', 'supermarket', 'korzinka', 'sut', 'tuxum', 'guruch', 'shakar', 'kartoshka', 'piyoz', 'produkt']],
  [2, ['kafe', 'restoran', 'choyxona', 'kofe', 'qahva', 'osh', 'oshxona', "lag'mon", 'somsa', 'burger', 'pitsa', 'lavash', 'tushlik', 'obed', 'abed', 'shashlik']],
  [3, ['taksi', 'benzin', 'metro', 'avtobus', 'yandeks', 'moshina', 'mashina', 'zapravka', 'metan', 'propan', "yo'l", "yo'lkira", 'poyezd', 'parkovka']],
  [4, ['ijara', 'kvartira', 'uy', 'svet', 'elektr', 'gaz', 'suv', 'kommunal', 'remont', 'mebel']],
  [5, ['kiyim', "ko'ylak", 'shim', 'oyoq', 'krossovka', 'tufli', 'etik', 'kurtka', 'futbolka', 'paypoq']],
  [6, ['dori', 'shifokor', 'doktor', 'kasalxona', 'klinika', 'tish', 'stomatolog', 'analiz', 'vrach']],
  [7, ['kurs', 'kitob', 'maktab', "o'qish", 'universitet', 'kontrakt', 'repetitor', 'daftar', "bog'cha"]],
  [8, ['internet', 'telefon', 'paynet', 'aloqa', 'tarif', 'bilayn', 'beeline', 'ucell', 'mobiuz', 'uzmobile']],
];

const INCOME_SURE = /^(tush(di|gan)|keldi|kirim|daromad|foyda|sotdim|sotdik|topdim)/;
const INCOME_MAYBE = /^(oylig|oylik|maosh|avans|stipendiya|pensiya|nafaqa|bonus|mukofot)/;
// Model "oldim" ni ba'zan "o'ldim" yoki "olding" deb eshitadi
const TOOK = /^o'?ldi(m|k|ng)$/;
const EXPENSE = /^(berdi(m|k|ng)|to'la|sarfla|ishlat|k[ei]t(di|ti|gi|gan)|xarajat|xarid|sotib|chiqim|sol(di(m|k|ng)|ib)|tashla(di(m|k|ng)|b)|o'tkaz|o'?ldi(m|k|ng)$)/;
const REPAID = /^(qaytar|qayt(di|gan)|uz(di|dim|dik|gan)$|to'la)/;
const FILLER = /^(uchun|kuni|pul|pulim|pulni|puldan|orqali|bilan|bor|men|biz|menga|mendan|va|ham|esa|deb|yoz|yozib|yozgin|qo'sh|qo'y|qo'ygin|qarz\S*|edi|bo'ldi|jami|taxminan|e+|a+|berdi|bergan|berib|olib|oldi|olgan|yana)$/;
/** "Qarzim bor", "qarzdorman": men qarzdorman. "Qarzi bor", "qarzdor": menga qarzdor. Ikkalasida ham pul hozir o'tmagan. */
const I_OWE = /^qarz(im|imiz|man|miz|dorman|dormiz)$/;
const OWES_ME = /^qarz(i|lari|dor)$/;
const BEFORE = /^(eski|oldin|oldingi|oldindan|avval|avvalgi|avvaldan|ilgari|ilgarigi|qolgan|qoldi)$/;
const DATIVE = "(?:ga|ka|qa|da|dan|ni|ning|lar|larga|larni|im|imga|lik|likka)";

/** Model yangi alifboda yozadi (ş ç ö ğ), ilova matni esa amaldagi lotinda. */
export function usualSpelling(text: string): string {
  const map: Record<string, string> = { ş: 'sh', ç: 'ch', ö: 'oʻ', ğ: 'gʻ', Ş: 'Sh', Ç: 'Ch', Ö: 'Oʻ', Ğ: 'Gʻ' };
  return text.replace(/[şçöğŞÇÖĞ]/g, (letter) => map[letter] ?? letter).replace(/([oOgG])['‘’`ʼ]/g, '$1ʻ').replace(/['‘’`]/g, 'ʼ');
}

interface Token {
  /** Ko'rsatiladigan yozuvi */
  text: string;
  /** Solishtirish uchun: kichik harf, bitta xil tutuq belgisi */
  key: string;
  used: boolean;
  /** Hamyon emas, sotib olingan narsa yoki do'kon */
  goods?: boolean;
}

export const plain = (text: string): string => text.toLowerCase().replace(/[ʻʼ‘’`']/g, "'");

function tokenize(text: string): Token[] {
  const spaced = usualSpelling(text)
    .replace(/\$/g, ' $ ')
    .replace(/%/g, ' foiz ')
    // Model "bir foiz" ni ba'zan "birfuz" deb qo'shib yozadi
    .replace(/([a-zʻʼ])f(?:oi|oyi|u)z(?=\P{L}|$)/giu, '$1 foiz')
    .replace(/(^|\P{L})f(?:oyi|u)z(?=\P{L}|$)/giu, '$1foiz')
    .replace(/(\d)-(?=[a-zA-Z])/g, '$1 ')
    .replace(/(\d)(?=[a-zA-Z])/g, '$1 ')
    // 50.000 va 50,000: mingliklar ajratilgan
    .replace(/(\d)[.,](?=\d{3}(?!\d))/g, '$1');
  return spaced
    .split(/[\s\u00a0]+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}$]+|[^\p{L}\p{N}$]+$/gu, ''))
    .filter(Boolean)
    .map((word) => ({ text: word, key: plain(word), used: false }));
}

/** "mingga", "millionlik" kabi qo'shimchali son so'zlari ham taniladi. */
function lookup(table: Record<string, number>, key: string): number | undefined {
  return table[key] ?? table[key.replace(/(ga|ni|dan|lik|likka|ta|tasi)$/, '')];
}

const PERCENT = /^foiz/;
const FEE = /^(komm?iss?iya|xizmat haqi|ustama)/;
const CASHBACK = /^(keshb|kashb|kesb|cashb)/;

/** Model "bir yarim million" ni ba'zan "bir yarim 1000000" deb yozadi, shuning uchun raqamli 1000 ham ko'paytuvchi bo'la oladi. */
const scaleOf = (key: string): number | undefined => lookup(SCALES, key) ?? (/^1(000){1,3}$/.test(key) ? Number(key) : undefined);

interface Sum {
  from: number;
  to: number;
  value: number;
  currency: Currency | null;
}

const currencyOf = (key: string | undefined): Currency | null =>
  key === undefined ? null : /^(so'm|som|sum)/.test(key) ? 'UZS' : /^(dollar|\$$|usd)/.test(key) ? 'USD' : null;

/** Ketma-ket kelgan son so'zlari va raqamlarni bitta songa yig'adi, son boshlanmasa null. */
function readNumber(tokens: readonly Token[], from: number): { value: number; to: number } | null {
  let total = 0;
  let part = 0;
  let scale = Infinity;
  let previousDigits = false;
  let at = from;
  /** Oxirgi "ming" yoki "million" dan keyingi joy: undan keyingi son boshqa son bo'lib chiqsa, shu yerga qaytiladi */
  let afterScale = from;
  for (; at < tokens.length; at += 1) {
    const key = tokens[at]?.key ?? '';
    if (tokens[at]?.used) break;
    const next = tokens[at + 1]?.key ?? '';
    const small = lookup(UNITS, key);
    const ten = lookup(TENS, key);
    const big = part > 0 && !previousDigits ? scaleOf(key) : lookup(SCALES, key);
    if (big === undefined && /^\d+([.,]\d+)?$/.test(key)) {
      if (part !== 0 && !(previousDigits && /^\d{3}$/.test(key))) break;
      part = part * 1000 + Number(key.replace(',', '.'));
      previousDigits = true;
      continue;
    }
    if (small !== undefined && part % 10 === 0) part += small;
    else if (ten !== undefined && part % 100 === 0) part += ten;
    else if (/^yuz(ta|ga|lik)?$/.test(key) && part < 10) part = (part || 1) * 100;
    else if (key === 'yarim' && (scaleOf(next) !== undefined || PERCENT.test(next))) part += 0.5;
    else if (key === 'yarim' && part === 0 && scale !== Infinity) {
      total += scale / 2;
      afterScale = at + 1;
    } else if (big !== undefined && big < scale) {
      total += (part || 1) * big;
      part = 0;
      scale = big;
      afterScale = at + 1;
    } else break;
    previousDigits = false;
  }
  // "50 ming 1%", "8 ming 3 kilo", "100 ming 50 ming": keyingi son oldingisining davomi emas
  const next = tokens[at]?.key ?? '';
  const separate = PERCENT.test(next) || part >= scale || lookup(SCALES, next) !== undefined || (part < 100 && currencyOf(next) === null);
  if (afterScale > from && part > 0 && separate) return { value: total, to: afterScale };
  return at === from ? null : { value: total + part, to: at };
}

function readSums(tokens: Token[]): Sum[] {
  const sums: Sum[] = [];
  for (let at = 0; at < tokens.length; ) {
    const number = readNumber(tokens, at);
    if (!number) {
      at += 1;
      continue;
    }
    const after = currencyOf(tokens[number.to]?.key);
    const dollarBefore = tokens[at - 1]?.key === '$';
    sums.push({ from: dollarBefore ? at - 1 : at, to: after ? number.to + 1 : number.to, value: number.value, currency: after ?? (dollarBefore ? 'USD' : null) });
    at = after ? number.to + 1 : number.to;
  }
  return sums;
}

/** Sana aytilgan so'zlarni topib, summaga qo'shilib ketmasligi uchun belgilab qo'yadi. */
function takeDate(tokens: Token[], today: string): string | null {
  let date: string | null = null;
  tokens.forEach((token, index) => {
    const month = MONTHS.findIndex((name) => new RegExp(`^${name}(da|dagi|gacha|ga|ning)?$`).test(token.key));
    const before = tokens[index - 1];
    if (month >= 0 && before && /^\d{1,2}$/.test(before.key)) {
      token.used = true;
      before.used = true;
      // "10-yanvargacha": qaytarish muddati, pul berilgan kun emas
      if (/(gacha|ga)$/.test(token.key)) return;
      const { year } = partsOf(today);
      const thisYear = toIso(year, month + 1, Number(before.key));
      const spoken = thisYear <= today ? thisYear : toIso(year - 1, month + 1, Number(before.key));
      if (isValidIso(spoken) && daysBetween(spoken, today) <= 183) date = spoken;
      return;
    }
    const days = /^bugun(gi)?$/.test(token.key) ? 0 : /^kecha(gi)?$/.test(token.key) ? 1 : null;
    if (days === null) return;
    token.used = true;
    date = addDays(today, -days);
  });
  return date;
}

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Uzun so'z boshidan, qisqasi faqat qo'shimchasi bilan mos keladi: "non" → "nonga", lekin "nonushta" emas */
export const wordMatches = (key: string, word: string): boolean =>
  word.length > 4 ? key.startsWith(word) : new RegExp(`^${escaped(word)}(?:xona)?${DATIVE}?$`).test(key);

/** Gaz uyniki ham, mashinaniki ham bo'ladi */
export const isGasWord = (key: string): boolean => /^gaz(?!eta)/.test(key);

/** Tayyor lug'at: bitta so'zdan toifaning tartib raqami */
export const dictionaryCategory = (key: string): number | null =>
  CATEGORY_WORDS.find(([, words]) => words.some((word) => wordMatches(key, word)))?.[0] ?? null;

const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** "bozorlikka" → "bozorlik", "taksiga" → "taksi" */
export function withoutCase(word: string): string {
  const base = word.replace(/(?:(?<=k)ka|(?<=q)qa|ga|dan|da|ni|ning)$/, '');
  return base.length >= 3 ? base : word;
}

function personOf(rest: readonly Token[], people: readonly string[]): string {
  for (const name of people) {
    const wanted = plain(name).split(/\s+/);
    const found = rest.some((_, at) => wanted.every((part, i) => {
      const key = rest[at + i]?.key;
      return key !== undefined && (key === part || (i === wanted.length - 1 && new RegExp(`^${part.replace(/[^\p{L}\p{N}']/gu, '.')}(ga|ka|qa|dan|ning)$`, 'u').test(key)));
    }));
    if (found) return name;
  }
  const marked = rest.findIndex((token) => /(ga|ka|qa|dan|ning)$/.test(token.key) && token.key !== 'aka' && token.key !== 'uka');
  const words = marked >= 0 ? rest.slice(Math.max(0, marked - 1), marked + 1) : rest.slice(0, 1);
  return upperFirst(words.map((token, i) => (i === words.length - 1 ? withoutCase(token.text) : token.text)).join(' '));
}

/** Raqamning o'zi, foiz bo'lsa "foiz" so'zi bilan birga nechta so'z egallaydi */
interface Spoken extends Sum {
  percent: boolean;
  end: number;
}

/**
 * Komissiya va keshbekni topib, ularning raqamini asosiy summadan ajratadi. Foiz aniqroq belgi, shuning uchun avval u
 * qaraladi; foizsiz raqam faqat gapda yana bitta summa bo'lsa olinadi ("50 000 so'm, keshbegi 500 so'm").
 */
function takeExtras(tokens: Token[], sums: readonly Sum[]): { fee: string; cashback: string; unheard: SpokenEntry['extraUnheard']; rest: Sum[] } {
  let free: Spoken[] = sums.map((sum) => {
    const percent = PERCENT.test(tokens[sum.to]?.key ?? '');
    return { ...sum, percent, end: percent ? sum.to + 1 : sum.to };
  });
  const found = { fee: '', cashback: '' };
  const named = new Set<'fee' | 'cashback'>();
  const take = (sum: Spoken, kind: 'fee' | 'cashback'): void => {
    free = free.filter((other) => other !== sum);
    for (let at = sum.from; at < sum.end; at += 1) (tokens[at] as Token).used = true;
    found[kind] ||= `${String(sum.value).replace('.', ',')}${sum.percent ? '%' : ''}`;
  };
  tokens.forEach((token, index) => {
    const kind = FEE.test(token.key) ? 'fee' : CASHBACK.test(token.key) ? 'cashback' : null;
    if (!kind) return;
    token.used = true;
    named.add(kind);
    // Raqam nomidan oldin ("1% komissiya") yoki keyin ("komissiyasi 1%"), orada ko'pi bilan bitta so'z
    const gap = (sum: Spoken): number => (sum.end <= index ? index - sum.end : sum.from - index - 1);
    const near = free.filter((sum) => gap(sum) <= 1);
    const percent = near.filter((sum) => sum.percent).sort((a, b) => a.from - b.from)[0];
    const plainSums = free.filter((sum) => !sum.percent);
    const sum = percent ?? (plainSums.length > 1 ? near.sort((a, b) => a.value - b.value)[0] : undefined);
    if (sum) take(sum, kind);
  });
  // "1% ushladi" komissiya, "1% qaytdi" keshbek
  const back = tokens.some((token) => /^qayt/.test(token.key));
  for (const sum of free.filter((one) => one.percent)) take(sum, back ? 'cashback' : 'fee');
  const unheard = named.has('fee') && !found.fee ? 'Komissiya' : named.has('cashback') && !found.cashback ? 'Keshbek' : null;
  return { ...found, unheard, rest: free };
}

const CARD = /^(karta|plastik|uzcard|uzkard|humo|xumo|visa|viza|click|klik|payme|peyme)/;
/** Hamyon nomi bo'lishi mumkin bo'lgan bank va kartalar */
const BRANDS: Record<string, RegExp> = { Uzum: /^uzum/, Humo: /^[hx]umo/, Uzcard: /^uz[ck]ard/, Visa: /^vi[sz]a/, Payme: /^p[ae]yme/, Click: /^[ck]li[ck]k?/ };
const GENERIC = /^(karta|bank|hamyon|naqd|plastik)/;
const CASH = /^(naqd|naqt|naxt|naxd)/;

/** Hamyon aytilgan so'zlarni belgilaydi: "kartadan", "naqd pulga" yoki hamyonning o'z nomi. */
function takeWallet(tokens: Token[], wallets: readonly Wallet[], currency: Currency | null): Pick<SpokenEntry, 'walletKind' | 'walletId' | 'unknownWallet'> {
  // "Uzum" karta ham, do'kon ham, meva ham bo'ladi: "uzum kartadan" va "uzumdan to'ladim" karta, "uzumdan oldim" va "uzum oldim" xarid
  const bought = tokens.some((token) => TOOK.test(token.key) || /^sotib/.test(token.key));
  tokens.forEach((token, i) => {
    if (!/^uzum/.test(token.key) || GENERIC.test(tokens[i + 1]?.key ?? '')) return;
    if (bought || token.key === 'uzum') token.goods = true;
  });
  const fits = wallets.filter((wallet) => currency === null || wallet.currency === currency);
  let named: Wallet | undefined;
  let best = 0;
  for (const wallet of fits) {
    // "Uzum bank" hamyoni "uzumdan" deganda ham taniladi
    const full = plain(wallet.name).split(/\s+/);
    const own = full.filter((part) => !GENERIC.test(part));
    const find = (parts: readonly string[]): number => tokens.findIndex((_, i) => parts.every((part, j) => {
      const key = tokens[i + j]?.goods ? undefined : tokens[i + j]?.key;
      return key !== undefined && (key === part || (j === parts.length - 1 && key.startsWith(part) && new RegExp(`^${DATIVE}$`).test(key.slice(part.length))));
    }));
    const whole = find(full);
    const parts = whole >= 0 || own.length !== 1 ? full : own;
    const at = whole >= 0 ? whole : own.length === 1 ? find(own) : -1;
    // "Uzum kartadan": o'z nomi bor hamyon "Karta" dan ustun. "Karta" va "Karta 2" bo'lsa, uzunroq nom aniqroq
    const exact = (own.length > 0 ? 1000 : 0) + wallet.name.length;
    if (at < 0 || exact <= best) continue;
    best = exact;
    named = wallet;
    parts.forEach((_, j) => ((tokens[at + j] as Token).used = true));
  }
  let walletKind: WalletKind | null = named?.kind ?? null;
  let unknownWallet: string | null = null;
  for (const [i, token] of tokens.entries()) {
    if (named && /^bank/.test(token.key)) token.used = true;
    const brand = token.used || token.goods ? undefined : Object.keys(BRANDS).find((name) => BRANDS[name]?.test(token.key));
    if (!brand) continue;
    token.used = true;
    if (/^bank/.test(tokens[i + 1]?.key ?? '')) (tokens[i + 1] as Token).used = true;
    walletKind ??= 'card';
    if (!named) unknownWallet ??= brand;
  }
  for (const token of tokens) {
    const kind = CARD.test(token.key) ? 'card' : CASH.test(token.key) ? 'cash' : null;
    if (!kind) continue;
    token.used = true;
    walletKind ??= kind;
  }
  return { walletKind, unknownWallet, walletId: (named ?? (walletKind || currency ? fits.find((wallet) => walletKind === null || wallet.kind === walletKind) : undefined))?.id ?? null };
}

/** Aytilgan gapni yozuv maydonlariga ajratadi. Hech narsani saqlamaydi: natijani odam ko'rib tasdiqlaydi. */
export function parseSpeech(text: string, today: string, people: readonly string[] = [], wallets: readonly Wallet[] = []): SpokenEntry {
  const tokens = tokenize(text);
  const has = (pattern: RegExp): boolean => tokens.some((token) => pattern.test(token.key));
  const date = takeDate(tokens, today);

  const debt = has(/^qarz/);
  const credit = has(/^kredit/);
  const { fee, cashback, unheard, rest: sums } = credit ? { fee: '', cashback: '', unheard: null, rest: readSums(tokens) } : takeExtras(tokens, readSums(tokens));
  const money = sums.filter((sum) => sum.currency !== null);
  const best = money[0] ?? sums.reduce<Sum | null>((top, sum) => (top && top.value >= sum.value ? top : sum), null);
  for (const sum of money.length > 0 ? money : best ? [best] : []) for (let at = sum.from; at < sum.to; at += 1) (tokens[at] as Token).used = true;

  const wallet = takeWallet(tokens, wallets, best?.currency ?? null);

  const spokenMode: SpokenEntry['mode'] = credit ? 'loan'
    : debt ? (has(REPAID) || has(/^qarz(im|i|imiz)ni$/) ? 'repay' : 'debt')
    : has(INCOME_SURE) ? 'income'
    : has(EXPENSE) && !(has(INCOME_MAYBE) && has(TOOK)) ? 'expense'
    : has(INCOME_MAYBE) ? 'income'
    : null;

  const extras = fee !== '' || cashback !== '';
  const rest = tokens.filter((token) => !token.used && !(extras && /^(qayt|ushla|olin|yechil)/.test(token.key)) && !(debt && BEFORE.test(token.key)) && !FILLER.test(token.key) && !currencyOf(token.key)
    && !EXPENSE.test(token.key) && !/^(tush(di|gan)|keldi|kirim)/.test(token.key));
  // "Kartaga 100 ming soldim": nima uchunligi aytilmagan, pul o'zining hamyoniga o'tgan
  const mode = spokenMode === 'expense' && rest.length === 0 && has(/^(karta|plastik|naqd)\S*ga$/) ? 'transfer' : spokenMode;
  const direction: DebtDirection | null = mode !== 'debt' ? null
    : has(I_OWE) ? 'borrowed'
    : has(OWES_ME) ? 'lent'
    : has(/^mendan$/) ? 'lent'
    : has(/^menga$/) ? 'borrowed'
    : has(/^berdi(m|k|ng)/) ? 'lent'
    : has(TOOK) ? 'borrowed'
    // Fe'l buzilib eshitilgan bo'lsa, "Alidan" yoki "Aliga" dan bilinadi
    : rest.some((token) => /dan$/.test(token.key)) ? 'borrowed'
    : rest.some((token) => /(ga|ka|qa)$/.test(token.key) && !/^[au]ka$/.test(token.key)) ? 'lent'
    : null;
  const item = mode === 'debt' ? '' : rest.map((token, i) => (i === rest.length - 1 ? withoutCase(token.text) : token.text)).join(' ');
  return {
    mode,
    amount: best?.value ?? 0,
    currency: best?.currency ?? null,
    several: sums.filter(isMoney).length > 1,
    item: upperFirst(item),
    date,
    direction,
    person: mode === 'debt' ? personOf(rest, people) : '',
    old: mode === 'debt' && (has(I_OWE) || has(OWES_ME) || has(BEFORE)),
    fee,
    cashback,
    extraUnheard: unheard,
    ...wallet,
  };
}

/** Pul summasi: valyutasi aytilgan yoki mingdan katta. "Ikkita non" dagi ikki summa emas */
const isMoney = (sum: Sum): boolean => sum.currency !== null || sum.value >= 1000;

/**
 * "Bozorga 240 ming, taksiga 30 ming" ni bo'laklarga ajratadi. Narsa summadan oldin aytilgan bo'lsa, bo'lak summa va
 * undan keyingi fe'l bilan tugaydi; "240 ming bozorga, 30 ming taksiga" da esa har bo'lak summadan boshlanadi.
 * tail: oxirgi summadan keyingi so'zlar, ulardagi hamyon va sana butun gapga tegishli.
 */
function splitSpeech(text: string, today: string): { parts: string[]; tail: string } | null {
  const tokens = tokenize(text);
  // Qarz va kreditda bitta gapda ikkinchi summa boshqa ma'noda bo'ladi (qaytarilgani, qolgani)
  if (tokens.some((token) => /^(qarz|kredit)/.test(token.key))) return null;
  takeDate(tokens, today);
  const dated = new Set(tokens.filter((token) => token.used));
  const sums = takeExtras(tokens, readSums(tokens)).rest.filter(isMoney);
  const [first, last] = [sums[0], sums[sums.length - 1]];
  if (!first || !last || first === last) return null;
  const isVerb = (token: Token): boolean => INCOME_SURE.test(token.key) || EXPENSE.test(token.key);
  const isExtra = (token: Token): boolean => token.used && !dated.has(token);
  const named = tokens.slice(0, first.from).some((token) => !token.used && !FILLER.test(token.key) && !isVerb(token) && !CARD.test(token.key) && !CASH.test(token.key));
  const starts = [0];
  for (const [i, sum] of sums.entries()) {
    const next = sums[i + 1];
    if (!next) break;
    let end = named ? sum.to : next.from;
    while (named && end < next.from && (isVerb(tokens[end] as Token) || isExtra(tokens[end] as Token))) end += 1;
    starts.push(end);
  }
  const joined = (from: number, to?: number): string => tokens.slice(from, to).map((token) => token.text).join(' ');
  return { parts: starts.map((from, i) => joined(from, starts[i + 1])), tail: joined(last.to) };
}

const CORRECTION = /^(yo'q|aniqrog'i|to'g'rirog'i)/;

/** Bitta gapdagi hamma yozuv. Ishonchli bo'linmasa, butun gap bitta yozuv bo'lib qaytadi. */
export function parseSpeechAll(text: string, today: string, people: readonly string[] = [], wallets: readonly Wallet[] = []): SpokenEntry[] {
  const parse = (part: string): SpokenEntry => parseSpeech(part, today, people, wallets);
  const split = splitSpeech(text, today);
  const entries = split?.parts.map(parse) ?? [];
  const clear = entries.length > 1 && entries.every((one) => one.amount > 0 && one.item !== '' && !CORRECTION.test(plain(one.item)) && (one.mode === null || one.mode === 'expense' || one.mode === 'income'));
  if (!split || !clear) return [parse(text)];
  // Hamyon va sana bir marta aytilsa, keyingi yozuvlarga ham tegishli; gap oxirida aytilsa, hammasiga
  const tail = parse(split.tail);
  let date = tail.date;
  let wallet = tail;
  return entries.map((entry) => {
    if (entry.date !== null) date = entry.date;
    if (entry.walletKind !== null) wallet = entry;
    const fits = entry.walletKind === null && wallet.walletKind !== null
      && (entry.currency === null || wallets.find((one) => one.id === wallet.walletId)?.currency === entry.currency);
    return { ...entry, date, ...(fits ? { walletKind: wallet.walletKind, walletId: wallet.walletId, unknownWallet: wallet.unknownWallet } : {}) };
  });
}
