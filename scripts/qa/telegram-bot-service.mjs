/**
 * سرویس پس‌زمینه ربات تلگرام — آموزش کنکور
 * Long-polling مقاوم در برابر قطعی و بدون نیاز به وب‌هوک
 */

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
if (!BOT_TOKEN) {
  console.error(
    'CRITICAL: TELEGRAM_BOT_TOKEN environment variable is required. ' +
      'Set it in your shell or .env file before starting the bot service.',
  );
  process.exit(1);
}
// مینی‌اپ باید از دامنهٔ Worker سرو شود: تصحیح سمت سرور (R-036) از مسیرهای نسبی
// /api استفاده می‌کند و فقط هم‌مبأ با Worker کار می‌کند. Pages تعطیل است (پلن ریپو).
const APP_URL = process.env.APP_URL || 'https://konkortelegrambot.go.altare.global';
const ADMIN_URL = APP_URL.replace(/\/$/, '') + '?startapp=admin';
const ADMIN_TELEGRAM_IDS = new Set(
  (process.env.ADMIN_TELEGRAM_IDS || '345648482')
    .split(/[;,\s]+/)
    .map((item) => item.trim())
    .filter(Boolean),
);
const ADMIN_TELEGRAM_USERNAMES = new Set(
  (process.env.ADMIN_TELEGRAM_USERNAMES || 'rera101')
    .split(/[;,\s]+/)
    .map((item) => item.trim().replace(/^@/, '').toLowerCase())
    .filter(Boolean),
);
const API_BASE = `https://api.telegram.org/bot${BOT_TOKEN}`;
const ALLOW_LEGACY_BOT_POLLING =
  process.env.ALLOW_LEGACY_BOT_POLLING === '1' ||
  process.env.ALLOW_LEGACY_BOT_POLLING === 'true';

function isLocalAppUrl(raw) {
  try {
    const host = new URL(raw).hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
  } catch {
    return false;
  }
}

// Long polling calls deleteWebhook at startup, which would silently break the
// production Rust webhook backend. Only allow non-local targets when the
// operator explicitly opts in.
if (!isLocalAppUrl(APP_URL) && !ALLOW_LEGACY_BOT_POLLING) {
  console.error(
    'Refusing to start the legacy long-polling bot against a non-local APP_URL because ' +
      'deleteWebhook would disable production webhook delivery. Use the Rust backend webhook ' +
      'for production, or set ALLOW_LEGACY_BOT_POLLING=1 for an intentional legacy run.',
  );
  process.exit(1);
}

async function tg(method, body = {}) {
  const res = await fetch(`${API_BASE}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function startPolling() {
  await tg('setMyCommands', {
    commands: [
      { command: 'start', description: 'شروع / بازکردن سامانه' },
      { command: 'help', description: 'راهنما و دکمه‌های ورود' },
      { command: 'reminder', description: 'یادآور روزانهٔ مرور' },
    ],
  });
  console.log('[Telegram Service] Starting long polling for آموزش کنکور...');

  // Ensure webhook is deleted so getUpdates works
  await tg('deleteWebhook');
  console.log('[Telegram Service] Webhook removed, listening for updates...');

  let offset = 0;

  while (true) {
    try {
      const res = await fetch(`${API_BASE}/getUpdates?offset=${offset}&timeout=25`);
      const data = await res.json();

      if (data.ok && Array.isArray(data.result)) {
        for (const update of data.result) {
          offset = Math.max(offset, update.update_id + 1);

          // دکمه‌های شیشه‌ای (callback_query) فیلد message سطح بالا ندارند؛
          // باید پیش از بررسی پیام متنی پردازش شوند.
          if (update.callback_query) {
            const callback = update.callback_query;
            await tg('answerCallbackQuery', { callback_query_id: callback.id });
            if (callback.data === 'reminder_info' && callback.message?.chat?.id) {
              await tg('sendMessage', {
                chat_id: callback.message.chat.id,
                text:
                  '⏰ یادآور روزانه\n\n' +
                  'از داخل مینی‌اپ وارد تنظیمات شو، ساعت مطالعه روزانه را مشخص کن و یک زمان ثابت برای مرور بگذار.',
                reply_markup: {
                  inline_keyboard: [
                    [{ text: '⚙️ باز کردن تنظیمات', web_app: { url: APP_URL } }],
                  ],
                },
              });
            }
            continue;
          }

          const msg = update.message || update.edited_message;
          if (!msg || !msg.chat) continue;

          const chatId = msg.chat.id;
          const userFirstName = msg.from?.first_name || 'داوطلب';
          const text = (msg.text || '').trim();

          console.log(`[Telegram Service] Message from ${userFirstName} (${chatId}): ${text}`);

          const normalizedText = text.toLowerCase();
          const isAdminCommand =
            normalizedText === 'admin' ||
            normalizedText === '/admin' ||
            normalizedText.startsWith('/admin ') ||
            normalizedText.startsWith('/admin@');
          if (isAdminCommand) {
            const senderId = String(msg.from?.id ?? chatId);
            const username = String(msg.from?.username || '').replace(/^@/, '').toLowerCase();
            const isAdmin = ADMIN_TELEGRAM_IDS.has(senderId) || ADMIN_TELEGRAM_USERNAMES.has(username);
            if (isAdmin) {
              await tg('sendMessage', {
                chat_id: chatId,
                text:
                  '📊 داشبورد مدیریت\n\n' +
                  'برای دیدن آمار، نمودارها و رسیدگی به گزارش‌ها و اعتراض‌ها دکمهٔ زیر را بزنید.',
                reply_markup: {
                  inline_keyboard: [
                    [{ text: 'باز کردن داشبورد مدیریت', web_app: { url: ADMIN_URL } }],
                  ],
                },
              });
            } else {
              await tg('sendMessage', {
                chat_id: chatId,
                text: 'این بخش فقط برای مدیر سامانه است.',
              });
            }
          } else if (text.startsWith('/reminder')) {
            // یادآور روزانه: راهنمای فعال‌سازی؛ زمان‌بندی سروری به نوبت بعدی (worker cron) واگذار می‌شود
            await tg('sendMessage', {
              chat_id: chatId,
              text: '⏰ یادآور روزانه\n\nبرای اینکه مرور امروز یادتان نرود، از داخل مینی‌اپ: تب «تنظیمات» → ساعت مطالعه روزانه را انتخاب کنید.\nپیشنهاد: یک زمان ثابت انتخاب کنید (مثلاً ۲۱:۰۰) — عادت‌سازی روی زمان ثابت مؤثرتر است.',
              reply_markup: {
                inline_keyboard: [
                  [{ text: '⚙️ تنظیم ساعت مطالعه', web_app: { url: APP_URL } }],
                ],
              },
            });
          } else if (text.startsWith('/start')) {
            // بهترین شیوهٔ onboarding: پیام کوتاه + دکمه؛ نه نسخهٔ محصول، نه اصطلاح فنی
            await tg('sendMessage', {
              chat_id: chatId,
              text: `سلام ${userFirstName}! 👋\n\nبه سامانهٔ آموزش کنکور مدیریت خوش آمدی.\nاز اینجا می‌تونی شروع کنی:\n\n🎯 تعیین سطح — ۵ سؤال سریع\n📚 مطالعهٔ کتاب فصل‌به‌فصل\n🗂 فلش‌کارت‌های مرور هوشمند\n📝 کنکورهای ۱۳۹۱ تا ۱۴۰۵`,
              reply_markup: {
                inline_keyboard: [
                  [
                    {
                      text: '🎯 تعیین سطح — ۵ سؤال',
                      web_app: { url: APP_URL + '?startapp=placement' },
                    },
                  ],
                  [
                    { text: '📖 مطالعهٔ کتاب', web_app: { url: APP_URL + '?startapp=lessons' } },
                    { text: '🗂 فلش‌کارت', web_app: { url: APP_URL + '?startapp=flashcards' } },
                  ],
                  [
                    { text: '📝 کنکورهای سالانه', web_app: { url: APP_URL + '?startapp=yearly_exams' } },
                  ],
                  [{ text: '📅 یادآور روزانه', callback_data: 'reminder_info' }],
                ],
              },
            });
          } else {
            await tg('sendMessage', {
              chat_id: chatId,
              text: `برای ورود به سامانهٔ «آموزش کنکور» و مشاهدهٔ سرفصل‌ها و تست‌های تطبیقی، روی دکمهٔ زیر بزنید:`,
              reply_markup: {
                inline_keyboard: [
                  [
                    {
                      text: '🚀 باز کردن آموزش کنکور',
                      web_app: { url: APP_URL },
                    },
                  ],
                ],
              },
            });
          }
        }
      } else {
        await new Promise((r) => setTimeout(r, 2000));
      }
    } catch (err) {
      console.error('[Telegram Service] Polling error:', err.message);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

startPolling();
