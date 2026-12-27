import { api } from 'sdk';
import { help, link, linkAsk, other, welcome } from '../lib/messages.js';

export default async function (message) {
  if (message.chat.type !== 'private') return;
  const chat_id = message.chat.id;
  const text = message.text ?? '';
  // Ulash kodi parolga o'xshaydi: adashib chatga tashlansa, o'chiriladi
  if (/AFIN\d\./.test(text)) {
    await api.deleteMessage({ chat_id, message_id: message.message_id }).catch(() => undefined);
    await api.sendMessage({ chat_id, ...link });
    return;
  }
  const asked = /^\/start ulash_([0-9a-f]{32})$/.exec(text)?.[1];
  if (asked) {
    await api.sendMessage({ chat_id, ...linkAsk(asked) });
    return;
  }
  const command = /^\/(\w+)/.exec(text)?.[1];
  if (command === 'start') {
    const { photo, caption, ...rest } = welcome(message.from?.first_name);
    // Rasm yuklanmasa ham kirish xabari yetib borsin
    await api.sendPhoto({ chat_id, photo, caption, ...rest }).catch(() => api.sendMessage({ chat_id, text: caption, ...rest }));
  }
  else if (command === 'yordam' || command === 'help') await api.sendMessage({ chat_id, ...help });
  else if (command === 'ulash') await api.sendMessage({ chat_id, ...link });
  else await api.sendMessage({ chat_id, ...other });
}
