import { describe, expect, it } from 'vitest';
import { CATEGORY_SEEDS } from '@/db/seed';
import { parseSpeech, usualSpelling, type SpokenEntry } from '@/domain/speech';
import type { Currency, Wallet, WalletKind } from '@/domain/types';

const TODAY = '2026-12-27';
const parse = (text: string, people: string[] = []): SpokenEntry => parseSpeech(text, TODAY, people);

describe('ovozdagi summa', () => {
  it.each<[string, number]>([
    ["Bozorlikka 50000 so'm.", 50_000],
    ['bozorlikka 50 000 soʻm', 50_000],
    ['bozorlikka 50.000 soʻm', 50_000],
    ['bozorlikka 50 ming soʻm', 50_000],
    ['bozorlikka ellik ming soʻm ketdi', 50_000],
    ['1,5 million soʻm', 1_500_000],
    ['bir yarim million soʻm', 1_500_000],
    ['bir million yarim soʻm', 1_500_000],
    ['Bir yarim 1000000 soʻm', 1_500_000],
    ['ellik 1000 soʻm', 50_000],
    ['1 000 000 soʻm', 1_000_000],
    ['yarim million', 500_000],
    ['bir million ikki yuz ellik ming soʻm', 1_250_000],
    ['yuz sakson olti mingga', 186_000],
    ['ming soʻm', 1_000],
    ['ikki yuz dollar', 200],
    ['$200 berdim', 200],
    ["bir do'stimga 300 ming berdim", 300_000],
    ['3 kilo goʻsht 270000 soʻm', 270_000],
    ['25-dekabr kuni taksiga 30 ming', 30_000],
    ['bozorga bordim', 0],
  ])('%s', (text, amount) => expect(parse(text).amount).toBe(amount));

  it('valyuta', () => {
    expect(parse('200 dollar berdim').currency).toBe('USD');
    expect(parse("200 so'm berdim").currency).toBe('UZS');
    expect(parse('200 berdim').currency).toBeNull();
  });
  it('ikkita summa sezdiriladi', () => {
    const spoken = parse("taksiga 20000 so'm, ovqatga 50000 so'm");
    expect([spoken.amount, spoken.several]).toEqual([20_000, true]);
    expect(parse("3 kilo go'sht 270000 so'm").several).toBe(false);
  });
});

describe('ovozdagi yozuv turi', () => {
  it.each<[string, SpokenEntry['mode']]>([
    ["Taksiga 25000 so'm berdim.", 'expense'],
    ["krossovka oldim 600000 so'm", 'expense'],
    ["1200000 so'm oylik tushdi", 'income'],
    ["oyligimni oldim 5 million so'm", 'income'],
    ["ishchilarga oylik berdim 3 million so'm", 'expense'],
    ["oylik internetga 100 ming to'ladim", 'expense'],
    ["Aliga 500000 so'm qarz berdim", 'debt'],
    ["Ali qarzini qaytardi 500000 so'm", 'repay'],
    ["qarzimni uzdim 200000 so'm", 'repay'],
    ["kreditga 2 million to'ladim", 'loan'],
    ["bozorlik 50000 so'm", null],
  ])('%s', (text, mode) => expect(parse(text).mode).toBe(mode));

  it.each<[string, SpokenEntry['direction'], string]>([
    ["Aliga 500000 so'm qarz berdim", 'lent', 'Ali'],
    ["Vali akadan 3000000 so'm qarz oldim", 'borrowed', 'Vali aka'],
    ["200 dollar qarz o'ldim Salimdan", 'borrowed', 'Salim'],
    ["Vali akadan 3000000 so'm qarz olding", 'borrowed', 'Vali aka'],
    ["Ali menga 500000 so'm qarz berdi", 'borrowed', 'Ali'],
    ["Ali mendan 500000 so'm qarz oldi", 'lent', 'Ali'],
    ["Olgaga 100000 so'm qarz berdim 10-yanvargacha", 'lent', 'Olga'],
  ])('%s', (text, direction, person) => {
    const spoken = parse(text);
    expect([spoken.direction, spoken.person, spoken.item, spoken.date]).toEqual([direction, person, '', null]);
  });
  it.each<[string, SpokenEntry['direction'], string, boolean]>([
    ["Alidan 500000 so'm qarz oldim", 'borrowed', 'Ali', false],
    ["oldin Alidan 500000 so'm qarz olgandim", 'borrowed', 'Ali', true],
    ["Aliga 500000 so'm qarzim bor", 'borrowed', 'Ali', true],
    ["Vali akadan 2 million qarzdorman", 'borrowed', 'Vali aka', true],
    ["Alining 300000 so'm qarzi bor", 'lent', 'Ali', true],
    ["Ali mendan 300000 so'm qarzdor", 'lent', 'Ali', true],
    ["eski qarz Dilnozaga 200 dollar bergandim", 'lent', 'Dilnoza', true],
  ])('eski qarz: %s', (text, direction, person, old) => {
    const spoken = parse(text);
    expect([spoken.mode, spoken.direction, spoken.person, spoken.old]).toEqual(['debt', direction, person, old]);
  });
  it('qarzni berib qoʻyish yangi qarz emas', () => expect(parse("Aliga qarzimni berdim 200000 so'm").mode).toBe('repay'));
  it('tanish ismni roʻyxatdagidek yozadi', () => expect(parse("nodirbekdan 100 ming qarz oldim", ['Nodirbek']).person).toBe('Nodirbek'));
});

describe('ovozdagi toifa, izoh va sana', () => {
  it.each<[string, string, string | null]>([
    ["Bozorlikka 50000 so'm ketdi", 'Bozorlik', 'Oziq-ovqat'],
    ["Taksiga 25000 so'm berdim", 'Taksi', 'Transport'],
    ["Kafeda 186000 so'm ishlatdim", 'Kafe', 'Kafe'],
    ["Kecha dorixonaga 40000 so'm berdim", 'Dorixona', 'Sogʻliq'],
    ["1500000 so'm kvartira uchun", 'Kvartira', 'Uy-joy'],
    ["non oldim 8000 so'm", 'Non', 'Oziq-ovqat'],
    ["sovgʻaga 100000 so'm berdim", 'Sovgʻa', null],
    ["notarius 100000 so'm oldi", 'Notarius', null],
    ["Mashinaga gaz soldim 50000 so'm", 'Mashinaga gaz', 'Transport'],
    ["50000 so'm gaz soldim mashinaga", 'Gaz mashina', 'Transport'],
    ["Uyga gazga pul soldim 100000 so'm", 'Uyga gaz', 'Uy-joy'],
    ["gazga 100000 so'm pul soldim", 'Gaz', 'Uy-joy'],
  ])('%s', (text, item, category) => {
    const spoken = parse(text);
    expect(spoken.item).toBe(item);
    expect(spoken.category === null ? null : CATEGORY_SEEDS[spoken.category - 1]?.name).toBe(category);
  });
  it('sana', () => {
    expect(parse('kecha taksiga 20 ming').date).toBe('2026-12-26');
    expect(parse('25-dekabr kuni taksiga 20 ming').date).toBe('2026-12-25');
    expect(parseSpeech('28-dekabrda taksiga 20 ming', '2027-01-02').date).toBe('2026-12-28');
    expect(parse('taksiga 20 ming').date).toBeNull();
  });
  it('yozuv', () => expect(usualSpelling("Göşt, çoy, tuğ, so'm, sanʼat")).toBe('Goʻsht, choy, tugʻ, soʻm, sanʼat'));
});

describe('ovozdagi komissiya va keshbek', () => {
  it.each<[string, number, string, string]>([
    ["Kartadan Aliga 100000 so'm o'tkazdim bir foiz komissiya bilan", 100_000, '1%', ''],
    ["Kartadan Aliga 100000 so'm o'tkazdim, Birfuz komissiya bilan.", 100_000, '1%', ''],
    ["100000 so'm o'tkazdim ikki foyiz komissiya", 100_000, '2%', ''],
    ["0,2% komissiya bilan 100000 so'm o'tkazdim", 100_000, '0,2%', ''],
    ["Yarim foiz komissiya bilan 100000 so'm o'tkazdim", 100_000, '0,5%', ''],
    ["100000 so'm o'tkazdim komissiyasi 1000 so'm", 100_000, '1000', ''],
    ["100000 so'm o'tkazdim 1% ushladi", 100_000, '1%', ''],
    ["Uzumdan 100000 so'm to'ladim 1% keshbek qaytdi", 100_000, '', '1%'],
    ["Bozorlikka 50000 so'm ketdi, keshbegi 500 so'm.", 50_000, '', '500'],
    ["taksiga 20000 so'm komissiya 1 foiz keshbek 2 foiz", 20_000, '1%', '2%'],
    ["taksiga 20000 so'm 1 foiz komissiya 2 foiz keshbek", 20_000, '1%', '2%'],
    ["taksiga 20000 so'm keshbek 2 foiz", 20_000, '', '2%'],
    ["taksiga 20000 so'm keshbek", 20_000, '', ''],
    ["Aliga 500000 so'm qarz berdim 1% komissiya", 500_000, '1%', ''],
    ["24 foizli kreditga 2 million to'ladim", 2_000_000, '', ''],
  ])('%s', (text, amount, fee, cashback) => {
    const spoken = parse(text);
    expect([spoken.amount, spoken.fee, spoken.cashback, spoken.several]).toEqual([amount, fee, cashback, false]);
  });
  it('raqami eshitilmasa, aytib qoʻyadi', () => {
    expect(parse("100000 so'm o'tkazdim komissiyasi bor").extraUnheard).toBe('Komissiya');
    expect(parse("taksiga 20000 so'm keshbek").extraUnheard).toBe('Keshbek');
    expect(parse("100000 so'm o'tkazdim 1% komissiya").extraUnheard).toBeNull();
    expect(parse("100000 so'm o'tkazdim").extraUnheard).toBeNull();
  });
  it('izohga aralashmaydi', () => {
    expect(parse("Bozorlikka 50000 so'm kitgi, keshbegi 500 so'm.").item).toBe('Bozorlik');
    expect(parse("Bozorlikka 50000 so'm ketdi 1% keshbek qaytdi").item).toBe('Bozorlik');
    expect(parse("taksiga 20000 so'm berdim komissiyasi 200 so'm").item).toBe('Taksi');
  });
});

describe('ovozdagi hamyon', () => {
  const wallet = (id: string, name: string, kind: WalletKind, currency: Currency = 'UZS'): Wallet => ({ id, name, kind, currency, openingMinor: 0 });
  const wallets = [wallet('cash', 'Naqd', 'cash'), wallet('card', 'Karta', 'card'), wallet('humo', 'Humo oylik', 'card'), wallet('usd', 'Dollar', 'cash', 'USD')];
  const spoken = (text: string, list = wallets): SpokenEntry => parseSpeech(text, TODAY, [], list);
  it.each<[string, string | null, string]>([
    ["kartadan gazga 50000 so'm pul soldim", 'card', 'Gaz'],
    ["gazga 50000 so'm soldim plastikdan", 'card', 'Gaz'],
    ["Kartadan gazga 50000 so'm pul solding.", 'card', 'Gaz'],
    ["taksiga naqd 20000 so'm berdim", 'cash', 'Taksi'],
    ["bozorlikka naqd puldan 50000 so'm ketdi", 'cash', 'Bozorlik'],
    ["karta orqali non oldim 8000 so'm", 'card', 'Non'],
    ["humo oylikdan taksiga 20000 so'm berdim", 'humo', 'Taksi'],
    ["oylik kartaga tushdi 5000000 so'm", 'card', 'Oylik'],
    ['taksiga 20 dollar berdim', 'usd', 'Taksi'],
    ['taksiga 20 ming berdim', null, 'Taksi'],
  ])('%s', (text, id, item) => {
    const result = spoken(text);
    expect([result.walletId, result.item]).toEqual([id, item]);
  });
  it.each<[string, string, string | null, string | null, string]>([
    ["Uzumdan taksiga 20000 so'm to'ladim", 'Uzum', 'uzum', null, 'Taksi'],
    ["uzum bankdan taksiga 20000 so'm to'ladim", 'Uzum bank', 'uzum', null, 'Taksi'],
    ["uzumdan taksiga 20000 so'm to'ladim", 'Uzum bank', 'uzum', null, 'Taksi'],
    ["Uzum kartadan taksiga 20000 so'm berdim", 'Uzum', 'uzum', null, 'Taksi'],
    ["uzumdan krossovka oldim 300000 so'm", 'Uzum', null, null, 'Uzumdan krossovka'],
    ["uzum oldim 30000 so'm", 'Uzum', null, null, 'Uzum'],
    ["uzum kartadan krossovka oldim 300000 so'm", 'Uzum', 'uzum', null, 'Krossovka'],
    ["Uzumdan taksiga 20000 so'm to'ladim", 'Boshqa', 'card', 'Uzum', 'Taksi'],
  ])('uzum: %s (%s hamyoni bor)', (text, name, id, unknown, item) => {
    const result = spoken(text, [wallet('cash', 'Naqd', 'cash'), wallet('card', 'Karta', 'card'), wallet('uzum', name, 'card')]);
    expect([result.walletKind && result.walletId, result.unknownWallet, result.item]).toEqual([id, unknown, item]);
  });
  it('qarzda hamyon odam ismiga aralashmaydi', () => {
    const result = spoken("kartadan Aliga 500000 so'm qarz berdim");
    expect([result.walletId, result.person, result.direction]).toEqual(['card', 'Ali', 'lent']);
  });
  it('mos hamyon boʻlmasa, turi baribir maʼlum', () => {
    const result = spoken("kartadan taksiga 20000 so'm berdim", [wallet('cash', 'Naqd', 'cash')]);
    expect([result.walletKind, result.walletId]).toEqual(['card', null]);
  });
  it('oʻz kartasiga solingan pul xarajat emas', () => {
    expect(spoken("kartaga 100000 so'm soldim").mode).toBe('transfer');
    expect(spoken("kartadan gazga 100000 so'm soldim").mode).toBe('expense');
  });
});
