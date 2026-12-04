/**
 * Минимальный бот, который открывает Mini App.
 * Без зависимостей: нужен только Node.js 18+ (там есть встроенный fetch).
 *
 * Запуск:
 *   BOT_TOKEN=123:ABC WEBAPP_URL=https://example.github.io/app node bot.js
 */

const TOKEN = process.env.BOT_TOKEN;
const WEBAPP_URL = process.env.WEBAPP_URL;

if (!TOKEN || !WEBAPP_URL) {
  console.error('Нужны переменные окружения BOT_TOKEN и WEBAPP_URL');
  process.exit(1);
}

if (!WEBAPP_URL.startsWith('https://')) {
  console.error('WEBAPP_URL должен начинаться с https:// — Telegram не открывает http.');
  process.exit(1);
}

const API = `https://api.telegram.org/bot${TOKEN}`;

async function call(method, payload) {
  const res = await fetch(`${API}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method}: ${data.description}`);
  return data.result;
}

/** Кнопка рядом со скрепкой — открывает приложение из любого места чата. */
async function setMenuButton() {
  await call('setChatMenuButton', {
    menu_button: {
      type: 'web_app',
      text: 'Задачи',
      web_app: { url: WEBAPP_URL },
    },
  });
}

async function handleUpdate(update) {
  const message = update.message;
  if (!message || !message.text) return;

  await call('sendMessage', {
    chat_id: message.chat.id,
    text: 'Открывай список задач кнопкой ниже 👇',
    reply_markup: {
      inline_keyboard: [[{ text: '📋 Мои задачи', web_app: { url: WEBAPP_URL } }]],
    },
  });
}

async function poll() {
  let offset = 0;
  console.log('Бот запущен. Ctrl+C — остановить.');

  while (true) {
    try {
      const updates = await call('getUpdates', { offset, timeout: 30 });
      for (const update of updates) {
        offset = update.update_id + 1;
        await handleUpdate(update).catch((e) => console.error('update:', e.message));
      }
    } catch (e) {
      console.error('poll:', e.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

setMenuButton()
  .then(poll)
  .catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
