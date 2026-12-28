# پلن اجرایی گام‌به‌گام راستی‌آزمایی ۵٬۱۱۸ پاسخ موقت (`provisional`)

این پلن طوری نوشته شده است که حتی یک ایجنت کوچک یا ضعیف بتواند بدون ابهام، بدون شکستن قوانین پروژه و در دسته‌های کوچک ۲۰سؤالی، پاسخ‌های موقت را با **دو منبع مستقل و معتبر** بررسی و نتیجه را با برچسب **`derived_verified`** («جواب تأییدِ استنتاج‌شده») ثبت کند.

---

## ۱. هدف و قانون اصلی دو منبع

- **هدف:** بررسی علمی ۵٬۱۱۸ رکورد با وضعیت `adjudication_status: "provisional"` در فایل `content/exam-import-staging/all-courses-20261224/stage2/explanations.jsonl`.
- **قانون تأیید دو‌منبعی (دستور مالک):**
  1. برای هر سؤال، باید با جست‌وجو یا بازکردن صفحهٔ وب (و در صورت نیاز با مرورگر `Obscura` برای صفحاتی که نیاز به اجرای جاوااسکریپت دارند) از **دو منبع مستقل و معتبر** به پاسخ برسید.
  2. اگر **هر دو منبع مستقل دقیقاً به یک گزینهٔ یکسان رسیدند** و استدلال با صورت سؤال سازگار بود، وضعیت را **`derived_verified`** ثبت کنید.
  3. اگر **دو منبع با هم اختلاف داشتند**، وضعیت را **`derived_needs_review`** ثبت کنید و خلاصهٔ هر دو دیدگاه و نشانی هر دو منبع را بنویسید.
  4. اگر **منبع معتبر دوم پیدا نشد** یا صورت سؤال ناقص و مخدوش بود، وضعیت را **`unresolved_after_research`** ثبت کنید.
  5. اگر با استدلال معتبر ثابت شد هیچ گزینه‌ای درست نیست یا دو گزینه درست است، به‌ترتیب **`no_correct_option`** یا **`multi_answer`** ثبت کنید.

---

## ۲. خط قرمزهای غیرقابل نقض

هیچ ایجنتی تحت هیچ شرایطی نباید این موارد را نقض کند:

1. **برچسب رسمی ممنوع است:** هیچ پاسخ تأییدشده با دو منبع نباید برچسب `official` یا `official_key` بگیرد؛ فقط `derived_verified`.
2. **چهار سؤال قفل‌شده دست‌نخورده بمانند:** `q.phd2170.1397.134E.7`، `q.phd2170.1400.333A.21`، `q.phd2170.1400.333A.24` و `q.phd2170.1405.623A.23`.
3. **دفترهای تاریخی بازنویسی نشوند:** فایل‌های داوری `2026-12-01` و `2026-12-12` و اعضای قفل‌شدهٔ `AEL Pack` و پوشهٔ `content/exam-import-staging/phd-tourism-2170-20261220/` تغییر داده نشوند.
4. **فایل اصلی `staging` مستقیم ویرایش نشود:** تمام خروجی‌های جدید فقط در پوشهٔ جداگانهٔ `content/exam-key-evidence/provisional-dual-source/` ذخیره شوند تا بعداً پس از ممیزی تجمیع شوند.
5. **سایت‌های کلید کنکور منبع علمی نیستند:** فقط دنبال **مفهوم علمی، تعریف کتاب درسی، فرمول ریاضی، قاعدهٔ دستوری، واژه‌نامه یا مقالهٔ دانشگاهی** بگردید. دو سایت کپی‌شده از یک متن واحد، «دو منبع مستقل» محسوب نمی‌شوند.
6. **اندازهٔ هر دسته:** فقط **۲۰ سؤال در هر نوبت**. بیشتر از ۲۰ سؤال در یک نوبت بررسی نکنید.

---

## ۳. منابع معتبر پیشنهادی به تفکیک نوع درس

| نوع درس | منابع مستقل قابل قبول |
|---|---|
| ریاضی، آمار و تحقیق در عملیات | حل گام‌به‌گام جبری مستقل + یک مرجع مانند `Wikipedia`، `Wolfram MathWorld`، `StatTrek` یا کتاب‌های دانشگاهی |
| اقتصاد، مالی، حسابداری و سرمایه‌گذاری | `Investopedia`، `Corporate Finance Institute`، `Economics Help`، `Wikipedia`، اسناد استاندارد حسابداری |
| مدیریت، بازاریابی، منابع انسانی و کارآفرینی | `Britannica`، `Wikipedia`، `Harvard Business Review`، `MindTools`، `Oxford Reference`، صفحات دانشگاهی |
| زبان انگلیسی (گرامر و واژگان) | `Cambridge Dictionary`، `Merriam-Webster`، `Oxford Learner's Dictionaries`، `Wiktionary`، `Purdue OWL` |
| مدیریت اسلامی و علوم انسانی فارسی | منابع دانشگاهی، `Wikifeqh`، متون اصلی تفسیر و نهج‌البلاغه، مقالات علمی‌پژوهشی (نه وبلاگ‌های متفرقه) |

**وضعیت دسترسی دامنه‌های آزمایش‌شده (در تست عملی ۲۰۲۶-۱۲-۲۷):**

- دامنه‌های باز و بدون خطا با دریافت مستقیم صفحه: `openstax.org`، `en.wikipedia.org` و `en.wiktionary.org`.
- دامنه‌هایی که خطای `403` یا `404` دادند: `investopedia.com` (در صورت نیاز فقط با مرورگر `Obscura` باز شود) و `biz.libretexts.org` (نشانی صفحهٔ امتحان‌شده `404` برگرداند).
- همیشه **عنوان نهایی صفحه** را پس از تغییر مسیر (`redirect`) بررسی کنید؛ برای نمونه، نشانی `en.wikipedia.org/wiki/Marketing_concept` در تست واقعی به صفحهٔ `Customer relationship management` هدایت شد. همچنین نشانی‌ها را حدس نزنید (نشانی حدسی `openstax.org/.../5-4-positioning` خطای `404` داد).

---

## ۴. اولویت‌بندی درس‌ها (آمار واقعی از `lesson-profiles.json`)

مجموع کل: **۵٬۱۱۸** پاسخ موقت در **۲۰** درس. درس‌های فعال را به ترتیب زیر و در دسته‌های ۲۰سؤالی پیش ببرید:

| ردیف | شناسهٔ درس (`section_id`) | نام درس | تعداد موقت | تعداد بستهٔ ۲۰سؤالی | وضعیت پروفایل |
|---:|---|---|---:|---:|---|
| ۱ | `math_stats` | ریاضی و آمار | ۴۶۱ | ۲۴ | فعال |
| ۲ | `marketing` | بازاریابی | ۴۲۲ | ۲۲ | فعال |
| ۳ | `entrepreneurship` | مبانی کارآفرینی | ۴۰۸ | ۲۱ | فعال |
| ۴ | `english` | زبان عمومی و تخصصی (انگلیسی) | ۳۸۴ | ۲۰ | فعال |
| ۵ | `business_transportation` | دانش مدیریت بازرگانی و حمل‌ونقل | ۳۴۸ | ۱۸ | فعال |
| ۶ | `management_theories` | تئوری‌های مدیریت | ۳۲۸ | ۱۷ | فعال |
| ۷ | `phd_specialized` | دروس تخصصی دکتری مدیریت (چتری) | ۳۱۶ | ۱۶ | فعال |
| ۸ | `islamic` | اصول و مبانی مدیریت از دیدگاه اسلام | ۳۰۶ | ۱۶ | فعال |
| ۹ | `economics` | اقتصاد خرد و کلان | ۲۴۹ | ۱۳ | فعال |
| ۱۰ | `investment_risk` | مدیریت سرمایه‌گذاری و ریسک | ۲۳۴ | ۱۲ | فعال |
| ۱۱ | `accounting` | حسابداری مالی و صنعتی | ۲۳۲ | ۱۲ | فعال |
| ۱۲ | `production` | مدیریت تولید | ۲۳۱ | ۱۲ | فعال |
| ۱۳ | `operations_research` | تحقیق در عملیات | ۲۲۸ | ۱۲ | فعال |
| ۱۴ | `financial_management` | مدیریت مالی | ۲۲۵ | ۱۲ | فعال |
| ۱۵ | `public_finance` | مالیه عمومی و بودجه | ۲۰۷ | ۱۱ | فعال |
| ۱۶ | `transportation` | دانش حمل‌ونقل | ۱۹۳ | ۱۰ | فعال |
| ۱۷ | `human_resources` | مدیریت منابع انسانی | ۱۵۱ | ۸ | فعال |
| ۱۸ | `phd_aptitude` | آزمون استعداد تحصیلی دکتری | ۴۵ | ۳ | فعال |
| ۱۹ | `publishing` | اصول و مبانی نشر | ۹۵ | ۵ | کنارگذاشته با دلیل (تا تصمیم جدید متوقف) |
| ۲۰ | `governmental_accounting` | حسابداری دولتی | ۵۵ | ۳ | نیازمند تصمیم مالک (تا تصمیم جدید متوقف) |

---

## ۵. روش اجرای دقیق هر دسته (۷ گام ساده)

### گام ۱: استخراج بستهٔ ۲۰سؤالی (پیوند سه‌جانبهٔ تست‌شده و تشخیص هم‌پوشانی)

فایل `explanations.jsonl` به تنهایی `course_id` و متن سؤال را ندارد؛ بنابراین استخراج باید با **پیوند سه‌جانبه** بین `explanations.jsonl` (برای وضعیت و `final_answer.option_id`)، `occurrences.jsonl` (برای `course_id`) و `content/questions/bank-official_traced_{arshad,phd}.json` (برای `questionText` و `options`) انجام شود. این دستور همچنین هم‌پوشانی با دسته‌های قبلی در `blind-derivation/*/derived-keys.json` را به‌صورت خودکار علامت‌گذاری می‌کند تا کار تکراری انجام نشود (مقدار `SECTION` و `BATCH` را عوض کنید):

```powershell
$env:SECTION = "marketing"
$env:BATCH = "1"
node -e "
const fs = require('node:fs');
const path = require('node:path');
const section = process.env.SECTION;
const batch = Number(process.env.BATCH);
const size = 20;

const qToCourse = new Map();
for (const line of fs.readFileSync('content/exam-import-staging/all-courses-20261224/stage1/occurrences.jsonl', 'utf8').split(/\r?\n/).filter(Boolean)) {
  const o = JSON.parse(line);
  const qid = o.canonical_question_id || o.question_id;
  if (qid && o.course_id) qToCourse.set(qid, o.course_id);
}

const qBank = new Map();
for (const f of ['bank-official_traced_arshad.json', 'bank-official_traced_phd.json']) {
  const d = JSON.parse(fs.readFileSync('content/questions/' + f, 'utf8'));
  const arr = Array.isArray(d) ? d : (d.questions || d.items || []);
  for (const q of arr) {
    if (q.id) qBank.set(q.id, { questionText: q.questionText, options: q.options });
  }
}

const prior = new Map();
const priorBase = 'content/exam-key-evidence/blind-derivation';
if (fs.existsSync(priorBase)) {
  for (const dir of fs.readdirSync(priorBase)) {
    const f = path.join(priorBase, dir, 'derived-keys.json');
    if (!fs.existsSync(f)) continue;
    const d = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const k of (d.keys || [])) {
      prior.set(k.question_id, { batch: dir, status: k.adjudication_status, answer: k.answer });
    }
  }
}

const rows = [];
for (const line of fs.readFileSync('content/exam-import-staging/all-courses-20261224/stage2/explanations.jsonl', 'utf8').split(/\r?\n/).filter(Boolean)) {
  const r = JSON.parse(line);
  if (r.adjudication_status !== 'provisional') continue;
  const courseId = qToCourse.get(r.question_id) || '';
  const sec = courseId.replace(/^course\./, '');
  if (sec !== section) continue;
  const b = qBank.get(r.question_id);
  const p = prior.get(r.question_id) || null;
  rows.push({
    question_id: r.question_id,
    course_id: courseId,
    section_id: sec,
    candidate_option_1based: r.final_answer?.option_id ?? null,
    questionText: b?.questionText || '',
    options: b?.options || [],
    has_text: Boolean(b?.questionText),
    already_in_prior_derivation: p
  });
}

const slice = rows.slice((batch - 1) * size, batch * size);
const out = 'C:\\\\Users\\\\rrasi_oorj8fq\\\\AppData\\\\Local\\\\Temp\\\\opencode\\\\' + section + '-batch-' + String(batch).padStart(2,'0') + '.json';
fs.writeFileSync(out, JSON.stringify({
  section,
  batch,
  total_in_section: rows.length,
  missing_text: rows.filter(r => !r.has_text).length,
  prior_overlaps_in_batch: slice.filter(r => r.already_in_prior_derivation).length,
  count: slice.length,
  items: slice
}, null, 2), 'utf8');
console.log('OK', out, 'count=' + slice.length, 'of', rows.length, 'missing_text=' + rows.filter(r => !r.has_text).length, 'prior_overlaps=' + slice.filter(r => r.already_in_prior_derivation).length);
"
```

### گام ۲: خواندن فایل بسته و پرهیز از دوباره‌کاری

فایل خروجی در پوشهٔ موقت را بخوانید:

- اگر `prior_overlaps_in_batch` بزرگ‌تر از صفر بود، سؤال‌هایی را که فیلد `already_in_prior_derivation` دارند بررسی کنید؛ اگر قبلاً با وضعیت `derived_verified` ثبت شده‌اند، می‌توانید با ذکر ارجاع به دستهٔ قبلی از پژوهش تکراری پرهیز کنید.
- اگر `has_text` برابر `false` بود، همان سؤال را با وضعیت `unresolved_after_research` علامت بزنید تا بعداً متن اصلی آن بازیابی شود.

### گام ۳: پژوهش مفهومی مستقل از روی دو منبع

برای **هر سؤال** به ترتیب زیر عمل کنید:

1. مفهوم اصلی سؤال را استخراج کنید (مثلاً تعریف یک اصطلاح، یک فرمول آماری یا یک قاعدهٔ گرامری).
2. در وب یا منابع مرجع دنبال همان مفهوم بگردید (نه کلید کنکور).
3. از ابزار جست‌وجو یا دریافت صفحه استفاده کنید؛ اگر صفحه‌ای فقط با جاوااسکریپت باز می‌شود یا خطای `403` می‌دهد، آن صفحه را در مرورگر `Obscura` باز کنید و متن بخش مرتبط را بخوانید.
4. پیش از استناد به هر صفحه، **عنوان اصلی صفحه** را بعد از هر تغییر مسیر (`redirect`) بررسی کنید تا مطمئن شوید دربارهٔ همان مفهوم است.
5. برای **دومین منبع مستقل** به یک دامنهٔ متفاوت (مثلاً اگر منبع اول `openstax.org` است، منبع دوم `en.wikipedia.org` یا `en.wiktionary.org` یا یک صفحهٔ دانشگاهی باشد) مراجعه کنید.
6. اگر درس محاسباتی است، محاسبه را مستقل و گام‌به‌گام بنویسید و با یک منبع فرمول یا تعریف تطبیق دهید.

### گام ۴: تصمیم‌گیری وضعیت هر سؤال

فقط یکی از این ۵ مقدار مجاز است:

- وضعیت `derived_verified`: دو منبع مستقل دقیقاً به یک گزینهٔ واحد رسیدند.
- وضعیت `derived_needs_review`: دو منبع با هم اختلاف دارند یا ابهام مفهومی وجود دارد.
- وضعیت `unresolved_after_research`: دو منبع معتبر پیدا نشد یا متن سؤال مخدوش است.
- وضعیت `no_correct_option`: با استناد به دو منبع، هیچ گزینه‌ای صحیح نیست.
- وضعیت `multi_answer`: با استناد به دو منبع، بیش از یک گزینه صحیح است.

### گام ۵: ذخیرهٔ خروجی بسته در قالب استاندارد

خروجی را در این مسیر ذخیره کنید:

`content/exam-key-evidence/provisional-dual-source/<section_id>/batch-<XX>.json`

قالب دقیق هر ردیف (حتماً `UTF-8` و با اعداد انگلیسی در فیلدهای عددی):

```json
{
  "schema_version": 1,
  "policy": "dual_source_derived_not_official",
  "section_id": "marketing",
  "batch": 1,
  "created_at": "2026-12-27",
  "entries": [
    {
      "question_id": "q.example.1",
      "candidate_option_1based": 3,
      "derived_option_1based": 3,
      "adjudication_status": "derived_verified",
      "matches_candidate": true,
      "sources": [
        {
          "title": "نام منبع اول",
          "url": "https://example.org/source-1",
          "domain": "example.org",
          "conclusion_fa": "نتیجهٔ علمی استخراج‌شده از منبع اول."
        },
        {
          "title": "نام منبع دوم",
          "url": "https://another-example.edu/source-2",
          "domain": "another-example.edu",
          "conclusion_fa": "نتیجهٔ علمی استخراج‌شده از منبع دوم."
        }
      ],
      "rationale_fa": "توضیح کوتاه فارسی که نشان می‌دهد چرا هر دو منبع به همین گزینه می‌رسند.",
      "expertReviewed": false
    }
  ]
}
```

### گام ۶: خودبازبینی ماشینی پس از هر بسته

این اسکریپت ارتقایافته را پس از نوشتن هر فایل بسته اجرا کنید تا علاوه بر خط قرمزها، تکراری نبودن `question_id`، معتبر بودن نشانی منابع و داشتن حداقل یک منبع بیرونی نیز کنترل شود:

```powershell
$env:BATCH_FILE = "content/exam-key-evidence/provisional-dual-source/marketing/batch-01.json"
node -e "
const fs = require('node:fs');
const p = process.env.BATCH_FILE;
const d = JSON.parse(fs.readFileSync(p, 'utf8'));
const locked = new Set(['q.phd2170.1397.134E.7','q.phd2170.1400.333A.21','q.phd2170.1400.333A.24','q.phd2170.1405.623A.23']);
const valid = new Set(['derived_verified','derived_needs_review','unresolved_after_research','no_correct_option','multi_answer']);
const errs = [];
const seenIds = new Set();
for (const e of (d.entries || [])) {
  if (seenIds.has(e.question_id)) errs.push('DUPLICATE_ID: ' + e.question_id);
  seenIds.add(e.question_id);
  if (locked.has(e.question_id)) errs.push('LOCKED_ID: ' + e.question_id);
  if (e.adjudication_status === 'official' || e.adjudication_status === 'official_key') errs.push('FORBIDDEN_OFFICIAL: ' + e.question_id);
  if (!valid.has(e.adjudication_status)) errs.push('BAD_STATUS: ' + e.question_id + ' ' + e.adjudication_status);
  if (e.adjudication_status === 'derived_verified') {
    const doms = new Set((e.sources || []).map(s => (s.domain || '').toLowerCase()).filter(Boolean));
    const externalDoms = new Set([...doms].filter(x => x !== 'local.repo'));
    if (doms.size < 2) errs.push('NEEDS_2_INDEPENDENT_DOMAINS: ' + e.question_id);
    if (externalDoms.size < 1) errs.push('NEEDS_WEB_OR_PRIMARY_SOURCE: ' + e.question_id);
    for (const s of (e.sources || [])) {
      if (!s.url || !/^https?:\/\//.test(s.url)) errs.push('BAD_URL: ' + e.question_id + ' ' + s.url);
    }
    if (![1,2,3,4].includes(e.derived_option_1based)) errs.push('BAD_OPTION: ' + e.question_id);
  }
  if (!e.rationale_fa || e.rationale_fa.trim().length < 15) errs.push('SHORT_RATIONALE: ' + e.question_id);
}
if (errs.length) { console.error('FAIL', errs); process.exit(1); }
const stats = {};
for (const e of d.entries) stats[e.adjudication_status] = (stats[e.adjudication_status] || 0) + 1;
console.log('OK', p, 'entries=' + d.entries.length, stats);
"
```

### گام ۷: گزارش کوتاه پایان هر بسته

پس از سبز شدن گام ۶، فقط در چند خط گزارش دهید:

- نام درس و شمارهٔ بسته
- تعداد `derived_verified`، `derived_needs_review` و `unresolved_after_research`
- چند سؤال که پاسخ استنتاج‌شده با گزینهٔ نامزد قبلی فرق داشت (`matches_candidate: false`)
- نام بستهٔ بعدی که آمادهٔ اجرا است

---

## ۶. دستور آماده برای سپردن یک بسته به ایجنت ضعیف

این متن را عیناً برای ایجنت بعدی کپی کنید و فقط نام درس و شمارهٔ بسته را جایگزین کنید:

> طبق فایل `docs/pipeline/PLAN_VERIFY_5118_PROVISIONAL_KEYS_FA.md`، فقط بستهٔ شمارهٔ `<BATCH>` از درس `<SECTION>` (حداکثر ۲۰ سؤال) را اجرا کن.
> قوانین الزامی:
> ۱. برای هر سؤال فقط از روی مفهوم علمی در وب یا مرورگر `Obscura` از دو منبع مستقل با دامنهٔ متفاوت تحقیق کن (سایت‌های کلید کنکور ممنوع).
> ۲. فقط اگر دو منبع مستقل دقیقاً به یک گزینه رسیدند، مقدار `adjudication_status` را `derived_verified` بگذار.
> ۳. هیچ‌گاه از برچسب `official` یا `official_key` استفاده نکن.
> ۴. خروجی را در `content/exam-key-evidence/provisional-dual-source/<SECTION>/batch-<XX>.json` بنویس.
> ۵. در پایان حتماً اسکریپت خودبازبینی گام ۶ را اجرا کن و فقط پس از خروجی `OK` گزارش بده.

---

## ۷. معیار پایان کل پروژه

- همهٔ بسته‌های ۱۸ درس فعال (`۴٬۹۶۸` سؤال) با خروجی `OK` از اسکریپت گام ۶ ثبت شوند.
- پس از تأیید نهایی مالک دربارهٔ دو درس `publishing` و `governmental_accounting`، آن ۱۵۰ سؤال هم با همین روش بررسی شوند.
- هیچ رکوردی بدون دو دامنهٔ مستقل و استدلال فارسی وارد `derived_verified` نشود.
- در نهایت، اسکریپت تجمیع فقط ردیف‌های تأییدشدهٔ ممیزی‌شده را بدون لمس `official` و چهار سؤال قفل‌شده در گزارش نهایی قرار دهد و `npm run build:lesson-profiles`، `npm run check:lesson-profiles` و `npm run audit:lesson-profiles:check` اجرا شوند.

---

## ۸. گزارش تست عملی پلن (بستهٔ ۱ از درس `marketing`، تاریخ ۲۰۲۶-۱۲-۲۷)

در تست عملی، چهار ایراد واقعی شناسایی و در همین نسخه اصلاح شد:

1. **خطای استخراج اولیه (`count=0 of 0`):** فایل `explanations.jsonl` فیلدهای `course_id`، `section_id`، `answer` و `stem` را نداشت. راه‌حل: پیوند سه‌جانبه با `occurrences.jsonl` و `bank-official_traced_{arshad,phd}.json` با استفاده از `final_answer.option_id` و `questionText` (`total_in_section=422`، `missing_text=0`).
2. **هم‌پوشانی با استنتاج‌های قبلی:** در بستهٔ ۱ درس `marketing`، سه سؤال (`q.k1391.301`، `q.k1391.311` و `q.k1392.311`) قبلاً در `marketing-pilot-20261226` با وضعیت `derived_verified` ثبت شده بودند. راه‌حل: افزودن پرچم خودکار `already_in_prior_derivation` در گام ۱.
3. **خطای دامنه‌ها و تغییر مسیر (`redirect`):** `investopedia.com` خطای `403`/`404` داد، `biz.libretexts.org` و نشانی حدسی `openstax.org/.../5-4-positioning` خطای `404` دادند و `Marketing_concept` در ویکی‌پدیا به صفحهٔ دیگری هدایت شد. راه‌حل: مستندسازی دامنه‌های آزمایش‌شده و الزام کنترل عنوان نهایی صفحه.
4. **ضعف‌های اسکریپت خودبازبینی گام ۶:** خطاهای `DUPLICATE_ID`، `BAD_URL` و نبود منبع بیرونی بررسی نمی‌شدند. اسکریپت جدید در تست مثبت (`OK count=3`) و تست منفی (گرفتن همهٔ ۵ خطای تزریق‌شده) تأیید شد.
