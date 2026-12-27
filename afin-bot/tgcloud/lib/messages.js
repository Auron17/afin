export const APP_URL = 'https://app9219438898.tgcloud.ai/';

const open = { text: 'Afin’ni ochish', style: 'primary', web_app: { url: APP_URL } };
const buttons = (...rows) => ({ inline_keyboard: rows });

export const welcome = (name) => ({
  photo: `${APP_URL}bot/salom.jpg`,
  caption: [
    `Assalomu alaykum${name ? `, ${escape(name)}` : ''}!`,
    '',
    '<b>Afin</b> xarajat, kirim, qarz va kreditlaringizni bitta joyda hisoblab boradi.',
    '',
    '• Xarajatni bir necha soniyada yozasiz',
    '• Oy oxirida pul nimaga ketganini koʻrasiz',
    '• Kim sizdan, siz kimdan qarzdorligingiz esdan chiqmaydi',
    '',
    'Boshlash uchun pastdagi tugmani bosing.',
  ].join('\n'),
  parse_mode: 'HTML',
  reply_markup: buttons([open], [{ text: 'Qanday ishlaydi?', callback_data: 'help' }]),
});

export const help = {
  text: [
    '<b>Qanday ishlaydi</b>',
    '',
    '<b>1.</b> Afin’ni oching va hamyonlaringizda hozir qancha pul borligini kiriting.',
    '<b>2.</b> Har xarajat yoki kirimni <b>+</b> tugmasi bilan yozing.',
    '<b>3.</b> “Hisobot” boʻlimida pul nimaga ketayotganini koʻring.',
    '',
    '<b>Maʼlumotlaringiz</b>',
    'Yozuvlar sizning Telegram hisobingizga bogʻlanib, Telegram serverida saqlanadi. Telefon almashsa, botni qayta ochsangiz boʻldi.',
    '',
    'iPhone ilovasini ulash: /ulash',
  ].join('\n'),
  parse_mode: 'HTML',
  reply_markup: buttons([open]),
};

export const link = {
  text: [
    '<b>iPhone’dagi Afin’ni ulash</b>',
    '',
    'iPhone’da Afin’ni oching, chap yuqoridagi belgini bosing va <b>Telegram bilan ulash</b>ni tanlang. Qolganini ilova oʻzi koʻrsatadi.',
    '',
    'Shundan keyin yozuvlar ikkala joyda bir xil boʻladi.',
  ].join('\n'),
  parse_mode: 'HTML',
  reply_markup: buttons([open]),
};

/** Telefondagi Afin botni ulash uchun ochgan. nonce: o'sha so'rovning raqami */
export const linkAsk = (nonce) => ({
  text: 'Telefondagi Afin’ni shu Telegram hisobiga ulash uchun tugmani bosing.',
  reply_markup: buttons([{ text: 'Afin’ni ulash', style: 'primary', web_app: { url: `${APP_URL}?ulash=${nonce}` } }]),
});

export const other = {
  text: 'Yozuvlar Afin ichida kiritiladi. Oching va <b>+</b> tugmasini bosing.',
  parse_mode: 'HTML',
  reply_markup: buttons([open], [{ text: 'Qanday ishlaydi?', callback_data: 'help' }]),
};

function escape(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
