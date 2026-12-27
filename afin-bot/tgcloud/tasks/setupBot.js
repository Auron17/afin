// Botning logotipi, nomi, tavsifi va menyusi. O'zgartirilsa: sh setup.sh
import { api, InputFile } from 'sdk';
import { APP_URL } from '../lib/messages.js';

// Logotip kirish ma'lumotida keladi: sh setup.sh. Serverdagi kod o'z saytidan fayl ololmaydi.
export default async function ({ logo }) {
  if (logo) {
    const bytes = Uint8Array.from(logo.match(/../g), (pair) => parseInt(pair, 16));
    await api.setMyProfilePhoto({ photo: { type: 'static', photo: new InputFile(bytes, 'logo.jpg', { type: 'image/jpeg' }) } });
  }
  await api.setMyName({ name: 'Afin: shaxsiy hamyon' });
  await api.setMyShortDescription({ short_description: 'Xarajat, kirim, qarz va kreditlaringiz bitta joyda. Telegram ichida ochiladi.' });
  await api.setMyDescription({
    description: [
      'Afin pulingiz qayerga ketayotganini koʻrsatadi.',
      '',
      '• Xarajat va kirimni bir necha soniyada yozasiz',
      '• Qarz va kreditlar esdan chiqmaydi',
      '• Oy yakunida nimaga koʻp ketganini koʻrasiz',
      '',
      'Boshlash uchun START ni bosing.',
    ].join('\n'),
  });
  await api.setMyCommands({
    commands: [
      { command: 'start', description: 'Afin’ni ochish' },
      { command: 'ulash', description: 'iPhone ilovasini ulash' },
      { command: 'yordam', description: 'Qanday ishlaydi' },
    ],
  });
  await api.setChatMenuButton({ menu_button: { type: 'web_app', text: 'Afin', web_app: { url: APP_URL } } });
  await api.setMySettings({ can_join_groups: false });
  const me = await api.getMe();
  return { name: me.first_name, username: me.username, groups: me.can_join_groups };
}
