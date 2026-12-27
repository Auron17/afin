import { api } from 'sdk';
import { help } from '../lib/messages.js';

export default async function (query) {
  await api.answerCallbackQuery({ callback_query_id: query.id });
  if (query.data === 'help' && query.message) await api.sendMessage({ chat_id: query.message.chat.id, ...help });
}
