/**
 * کاتالوگ آموزش صوتی و امضای موقت نشانی پخش (HMAC-SHA256).
 *
 * تا زمانی که فایل صوتی واقعی (.opus / .mp3) در فضای ذخیره‌سازی خصوصی بارگذاری
 * نشده است، فیلد `hasAudio: false` برگردانده می‌شود تا رابط کاربری صادقانه در
 * حالت پیش‌نمایش متنی بماند.
 */

export interface AudioChapterMeta {
  timeSec: number;
  titleFa: string;
}

export interface AudioEpisodeMeta {
  id: string;
  subjectId: string;
  titleFa: string;
  durationSec: number;
  summaryFa: string;
  hasAudio: boolean;
  objectKey: string | null;
  chapters: AudioChapterMeta[];
  transcriptParagraphs: string[];
}

export const AUDIO_EPISODES: AudioEpisodeMeta[] = [
  {
    id: 'aud.marketing.01',
    subjectId: 'marketing',
    titleFa: 'داستان STP و چرخهٔ عمر محصول در آزمون بازرگانی',
    durationSec: 420,
    summaryFa: 'مرور داستانی بخش‌بندی، هدف‌گیری، جایگاه‌یابی و تله‌های تستی چرخهٔ عمر محصول.',
    hasAudio: false,
    objectKey: null,
    chapters: [
      { timeSec: 0, titleFa: 'شروع و تصویر کلان از ضریب ۴ بازاریابی' },
      { timeSec: 95, titleFa: 'بخش‌بندی و هدف‌گیری بازار (STP)' },
      { timeSec: 230, titleFa: 'چرخهٔ عمر محصول (PLC) و تله‌های تستی' },
      { timeSec: 360, titleFa: 'جمع‌بندی سریع برای مرور شب آزمون' },
    ],
    transcriptParagraphs: [
      'در این اپیزود کوتاه، دو مفهومی را با هم مرور می‌کنیم که تقریباً در هر دورهٔ کنکور بازاریابی از آن‌ها تست می‌آید: فرایند «بخش‌بندی، هدف‌گیری و جایگاه‌یابی» و «چرخه عمر محصول».',
      'تصور کنید می‌خواهید یک نوشیدنی سالم تازه وارد بازار کنید. اگر به همهٔ مردم با یک پیام واحد صحبت کنید، هم بودجه هدر می‌رود و هم هیچ‌کس حس نمی‌کند این محصول برای خودش ساخته شده است. اینجا نقطهٔ شروع بخش‌بندی است: بازار بزرگ را به گروه‌های کوچک‌تری تقسیم می‌کنیم که نیاز یا رفتار خرید مشابهی دارند.',
      'پس از آن نوبت هدف‌گیری است؛ یعنی انتخاب کنیم روی کدام بخش تمرکز کنیم و با چه استراتژی وارد شویم: پوشش یکسان، متمایز یا متمرکز. در نهایت، جایگاه‌یابی در ذهن مشتری اتفاق می‌افتد. تلهٔ تستی رایج این است که جایگاه‌یابی را با تغییر ویژگی‌های فیزیکی محصول اشتباه می‌گیرند.',
      'حالا محصول وارد مسیر چرخهٔ عمر می‌شود: معرفی، رشد، بلوغ و افول. در معرفی فروش کم است و هزینهٔ ترویج بالا می‌رود. در رشد رقبا وارد می‌شوند و سود اوج می‌گیرد. در بلوغ جنگ قیمتی جدی است و تمرکز بر حفظ سهم بازار و تمایز خواهد بود.',
    ],
  },
  {
    id: 'aud.management_theories.01',
    subjectId: 'management_theories',
    titleFa: 'ارکان پنج‌گانهٔ مینتزبرگ و ساختار مکانیکی در برابر ارگانیک',
    durationSec: 480,
    summaryFa: 'آشنایی ساده با مدل پنج‌بخشی سازمان و مقایسهٔ محیط پایدار و متلاطم در تست‌های تئوری سازمان.',
    hasAudio: false,
    objectKey: null,
    chapters: [
      { timeSec: 0, titleFa: 'چرا مینتزبرگ این‌قدر در تست‌ها می‌آید؟' },
      { timeSec: 110, titleFa: 'پنج رکن اصلی سازمان از نگاه مینتزبرگ' },
      { timeSec: 270, titleFa: 'تفاوت ساختار مکانیکی و ارگانیک برنز و استاکر' },
      { timeSec: 400, titleFa: 'مرور تله‌های تستی پرتکرار' },
    ],
    transcriptParagraphs: [
      'بهترین راه برای به‌خاطرسپردن مدل پنج‌بخشی هنری مینتزبرگ، تصورکردن یک کارخانهٔ واقعی است که هر بخش آن نقش مشخصی دارد.',
      'در پایین‌ترین لایه، هستهٔ عملیاتی قرار دارد: کسانی که کار اصلی سازمان را مستقیم انجام می‌دهند. در بالای سازمان، رأس راهبردی می‌نشیند که جهت کلی و راهبرد را تعیین می‌کند. بین این دو، خط میانی رابط انتقال تصمیم‌ها و هماهنگی است.',
      'در کنار این ستون، ساختار فنی استانداردها و رویه‌ها را می‌سازد و ستاد پشتیبانی خدمات غیرمستقیم مثل حقوقی و رفاهی را فراهم می‌کند. در تست‌ها مراقب جابه‌جاکردن منابع انسانی و ستاد پشتیبانی باشید.',
      'هرجا در صورت سؤال دیدید محیط پایدار و کار روتین است، به سراغ ساختار مکانیکی بروید؛ هرجا عدم قطعیت بالا و نیاز به خلاقیت مطرح بود، گزینهٔ ارگانیک برنده است.',
    ],
  },
];

function toHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += (bytes[i] ?? 0).toString(16).padStart(2, '0');
  }
  return out;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return toHex(sig);
}

export async function signAudioStreamToken(
  secret: string,
  episodeId: string,
  userId: string,
  expSec: number,
): Promise<string> {
  return hmacSha256Hex(secret, `${episodeId}:${userId}:${expSec}`);
}

export async function verifyAudioStreamToken(
  secret: string,
  episodeId: string,
  userId: string,
  expSec: number,
  sigHex: string,
  nowSec = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!Number.isFinite(expSec) || expSec < nowSec) return false;
  if (!/^[a-f0-9]{64}$/i.test(sigHex)) return false;
  const expected = await signAudioStreamToken(secret, episodeId, userId, expSec);
  return timingSafeEqualHex(expected, sigHex.toLowerCase());
}
