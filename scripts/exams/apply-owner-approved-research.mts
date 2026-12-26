/**
 * اعمال تصمیم‌های پذیرفته‌شدهٔ مالک در تاریخ ۲۰۲۶-۱۲-۲۴ بر بانک، لایه‌های کلید،
 * تعارض‌های شناخته‌شده، پروندهٔ پژوهش، بستهٔ تصمیم و دفتر مالک.
 *
 * اجرا:
 *   node --import tsx scripts/exams/apply-owner-approved-research.mts
 *   node --import tsx scripts/exams/apply-owner-approved-research.mts --check
 *
 * این اسکریپت توضیح‌های بانک را بازنویسی نمی‌کند؛ توضیح‌ها تنها از طریق دسته‌های
 * تأییدشدهٔ content/explanations اعمال می‌شوند. ردیف‌های محافظت‌شدهٔ 2170 و
 * دفترهای تاریخی بازداوری دست‌نخورده می‌مانند.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const checkOnly = process.argv.includes('--check');
const decisionDate = '2026-12-24';
const ledgerRel = 'content/exam-key-evidence/owner-approved-research-decisions-20261224.json';
const researchRel = 'content/exam-key-evidence/action6-english-research-20261224.json';
const packetRel = 'content/exam-key-evidence/owner-decision-packet-20261224.json';
const conflictsRel = 'content/exam-key-evidence/known-key-conflicts.json';

interface LedgerItem {
  id: string;
  group: string;
  subgroup: string;
  decision: string;
  disposition: string;
  decision_date: string;
  previous_bank_correct_option?: number | null;
  target_correct_option: number;
  target_option_number: number;
  target_option_text_fa: string;
  verification_status_after: string;
  review_status_after: string;
  confidence: string;
  rationale: string;
  source_ids: string[];
  notes_fa: string;
  conflict_note_fa?: string;
  web_evidence?: unknown[];
}

interface LedgerSource {
  source_id: string;
  title: string;
  url: string;
  accessed_at: string;
  claim_fa: string;
}

interface LedgerDoc {
  schema_version: number;
  ledger_id: string;
  status: string;
  applied: boolean;
  summary: Record<string, unknown>;
  sources: LedgerSource[];
  items: LedgerItem[];
}

function readJson<T>(rel: string): T {
  return JSON.parse(readFileSync(join(root, rel), 'utf8')) as T;
}

const pendingWrites: { rel: string; doc: unknown; text: string }[] = [];
const drift: string[] = [];
const notes: string[] = [];

function queueJson(rel: string, doc: unknown, before: string): void {
  const next = `${JSON.stringify(doc, null, 2)}\n`;
  if (next === before) return;
  pendingWrites.push({ rel, doc, text: next });
  drift.push(rel);
}

const ledgerBefore = readFileSync(join(root, ledgerRel), 'utf8');
const ledger = JSON.parse(ledgerBefore) as LedgerDoc;

/**
 * اصلاح متن‌های کهنهٔ دفتر مالک تا با تصمیم نهایی و شاهد وب هم‌خوان باشند.
 * این اصلاح فقط روی نویسندهٔ تازه اثر دارد و دفترهای تاریخی را تغییر نمی‌دهد.
 */
const ledgerTextOverrides: Record<
  string,
  { notes_fa?: string; rationale?: string; conflict_note_fa?: string; addSourceIds?: string[] }
> = {
  'q.phd2169.1400.332A.2': {
    notes_fa:
      'کلید فعلی بانک گزینهٔ ۲ (صفرمبنا ۱) با کشف ریاضی هم‌خوان است و مالک آن را تأیید کرد. وضعیت ردیف به derived_verified و needs_review ارتقا یافت و هیچ برچسب رسمی به ردیف داده نشد.',
  },
  'q.phd2169.1401.132F.39': {
    rationale:
      'جدول کلید آزمون دکتری مدیریت بازرگانی و راهبردی ۱۴۰۱ (کد ۲۱۶۲) در منبع phdtalent سؤال ۳۹ را گزینهٔ ۳ یعنی فرامبناگرا ثبت کرده و با کلید فعلی بانک هم‌خوان است. پژوهش انگلیسی معادل یکتایی برای «حکمت مضاف» پیدا نکرده بود، اما شاهد وب و تصمیم مالک کلید فعلی را تأیید کرد. چون شاهد از منبع ثالث است، ردیف مشتق‌شده می‌ماند و برچسب رسمی نمی‌گیرد.',
  },
  'q.phd2169.1401.132F.73': {
    rationale:
      'در چارچوب استراتژی‌های عمومی پورتر، هماهنگی مؤثر میان تحقیق و توسعه، بازاریابی و عملیات از الزامات سازمانی استراتژی تمایز است. رهبری هزینه بر کنترل دقیق هزینه، گزارش‌های تفصیلی و کارایی تکیه دارد. متن پرسش هماهنگی بالا میان تحقیق و توسعه، بازاریابی و توسعهٔ محصول را می‌پرسد، بنابراین گزینهٔ ۳ یعنی تمایز پاسخ درست است. جدول منتشرشدهٔ phdtalent برای این سؤال گزینهٔ ۴ را ثبت کرده و تعارض صادقانه ثبت شد؛ کلید پذیرفته‌شده برچسب رسمی ندارد.',
  },
  'q.k1400.288': {
    notes_fa:
      'با تصمیم مالک در ۲۰۲۶-۱۲-۲۴ کلید گزینهٔ ۲ (صفرمبنا ۱، ارتباط شفاهی) برای ردیف افزوده شد. شاهد اصلی صفحهٔ اختصاصی سؤال ۲۸۸ در konkurstudy و رکورد answers-by-year است. ردیف برچسب official_key_cited_in_reference و reviewStatus not_reviewed خود را حفظ کرد.',
    rationale:
      'منابع ارتباطات سازمانی مزیت ارتباط شفاهی را سرعت و بازخورد فوری می‌دانند و ارتباط کتبی را زمان‌بر و فاقد بازخورد توصیف می‌کنند. پرسش دربارهٔ ترجیح مدیران به دلیل پرهزینه بودن تهیهٔ راهنمای سازمان است و گزینهٔ ارتباط شفاهی با این استدلال هم‌خوان است. صفحهٔ اختصاصی سؤال ۲۸۸ در konkurstudy و رکورد answers-by-year نیز گزینهٔ ۲ را ثبت کرده‌اند و مالک این کلید را پذیرفت.',
    addSourceIds: ['S_KONKURSTUDY_1400_Q288'],
  },
  'q.k1396.38': {
    rationale:
      'پاسخ‌نامهٔ منتشرشدهٔ آزمون ارشد مدیریت ۱۳۹۶ (کد ۱۱۴۲) در منبع SAEDNEWS سؤال ۳۸ را گزینهٔ ۴ ثبت کرده و مدخل ۱۳۹۶ سؤال ۳۸ در جدول answers-by-year نیز ۴ است. کلید بانک پیش‌تر گزینهٔ ۴ بود؛ با شاهد وب و تصمیم مالک تثبیت شد و رکورد تعارض از کلید اولیهٔ ۱ به توافق دو شاهد ۴ به‌روزرسانی شد.',
    notes_fa:
      'بازبینی وب در ۲۰۲۶-۱۲-۲۴ نشان داد PDF کلید ارشد مدیریت ۱۳۹۶ (کد ۱۱۴۲) سؤال ۳۸ را گزینهٔ ۴ ثبت کرده و جدول answers-by-year نیز ۴ است. کلید فعلی بانک (مسأله‌شناسی و زمان‌شناسی) تأیید شد و رکورد تعارض با وضعیت bank_correct به‌روزرسانی شد.',
  },
  'q.k1394.182': {
    rationale:
      'برای محصول لوکس، قیمت‌گذاری پرستیژی یا تصویری یک استراتژی شناخته‌شده است که قیمت بالا را نشانهٔ کیفیت برتر و انحصار قرار می‌دهد. فرهنگ بازاریابی موناش این شیوه را با نام Image Pricing و ارجاع به Psychological Pricing معرفی می‌کند. گزینهٔ ۳ یعنی قیمت‌گذاری روان‌شناختی پاسخ درست است و مالک آن را جایگزین گزینهٔ ۲ کرد.',
    notes_fa:
      'کلید بانک از گزینهٔ ۲ (ارزش) به گزینهٔ 3 (صفرمبنا ۲، قیمت‌گذاری روان‌شناختی/تصویری) اصلاح شد. شاهد: منابع Monash و Shopify و تصمیم مالک در ۲۰۲۶-۱۲-۲۴. لایهٔ docx و رکورد تعارض نیز هم‌گام شدند.',
  },
  'q.k1399.198': {
    rationale:
      'منبع اصلی ارزش ویژهٔ مشتری، ارزش ویژهٔ رابطه را تمایل مشتری به ماندن با برند می‌داند، فراتر از ارزیابی‌های عینی و ذهنی او از برند. متن پرسش نیز «تمایل مشتری به وفاداری به یک برند» را می‌پرسد که با ارزش ویژهٔ رابطه مطابقت دارد. گزینهٔ ۱ یعنی ارزش ویژهٔ رابطه پاسخ درست است و مالک آن را جایگزین ارزش ویژهٔ برند کرد.',
    notes_fa:
      'کلید بانک از گزینهٔ ۲ (ارزش ویژهٔ برند) به گزینهٔ ۱ (ارزش ویژهٔ رابطه) اصلاح شد. شاهد: Lemon, Rust & Zeithaml (2001) و Edward Elgar Handbook و تصمیم مالک در ۲۰۲۶-۱۲-۲۴. رکورد تعارض به bank_correct به‌روزرسانی شد؛ وضعیت official_key_cited_in_reference و officialKeyStatus اولیه حفظ شد.',
  },
  'q.k1404.26': {
    rationale:
      'صفحهٔ پاسخ تشریحی ارشد مدیریت ۱۴۰۴ در konkurstudy و جدول answers-by-year سؤال ۲۶ را گزینهٔ ۱ یعنی «مأمور و معذور» ثبت کرده‌اند. کلید پیشین بانک گزینهٔ ۳ بود و شاهد وب آن را رد کرد. مالک کلید گزینهٔ ۱ را پذیرفت و ردیف را از گزینهٔ ۳ به گزینهٔ ۱ اصلاح کرد.',
    notes_fa:
      'بازبینی وب نشان داد صفحهٔ konkurstudy برای ارشد مدیریت ۱۴۰۴ سؤال ۲۶ را گزینهٔ ۱ (مأمور و معذور) ثبت کرده و با جدول answers-by-year هم‌خوان است؛ کلید بانک از گزینهٔ ۳ به گزینهٔ ۱ اصلاح شد و لایه‌های docx و فارسی هم‌گام شدند.',
  },
  'q.k1404.215': {
    rationale:
      'صفحهٔ پاسخ تشریحی ارشد مدیریت ۱۴۰۴ در konkurstudy و جدول answers-by-year سؤال ۲۱۵ را گزینهٔ ۲ یعنی «بهره‌برداری» ثبت کرده‌اند. کلید پیشین بانک گزینهٔ ۱ (رشد) بود و شاهد وب آن را رد کرد. مالک کلید گزینهٔ ۲ را پذیرفت و ردیف را از گزینهٔ ۱ به گزینهٔ ۲ اصلاح کرد.',
    notes_fa:
      'بازبینی وب نشان داد صفحهٔ konkurstudy برای ارشد مدیریت ۱۴۰۴ سؤال ۲۱۵ را گزینهٔ ۲ (بهره‌برداری) ثبت کرده و با جدول answers-by-year هم‌خوان است؛ کلید بانک از گزینهٔ ۱ به گزینهٔ ۲ اصلاح شد و لایهٔ docx هم‌گام شد.',
  },
  'q.phd2162.1404.950A.10': {
    rationale:
      'کلید پاسخ‌نامهٔ استعداد تحصیلی دکتری مدیریت ۱۴۰۴ (کد ۹۵۰A) در دو منبع NOGAM و Konkurin سؤال ۱۰ را گزینهٔ ۲ ثبت کرده است. نمودار صورت سؤال در بانک موجود نیست، بنابراین حل مستقل و بازتولید کلید ممکن نبود؛ مالک کلید را بر پایهٔ شاهد رسمی منتشرشده پذیرفت و محدودیت نبود نمودار ثبت شد. ردیف مشتق‌شده می‌ماند و برچسب رسمی نمی‌گیرد.',
  },
  'q.phd2162.1404.950A.17': {
    rationale:
      'کلید پاسخ‌نامهٔ استعداد تحصیلی دکتری مدیریت ۱۴۰۴ (کد ۹۵۰A) در دو منبع NOGAM و Konkurin سؤال ۱۷ را گزینهٔ ۴ ثبت کرده است. نمودار جای میخ‌ها و کش‌ها در بانک موجود نیست، بنابراین حل مستقل ممکن نبود؛ مالک کلید را بر پایهٔ شاهد رسمی منتشرشده پذیرفت و محدودیت نبود نمودار ثبت شد. ردیف مشتق‌شده می‌ماند و برچسب رسمی نمی‌گیرد.',
  },
  'q.phd2162.1404.950A.20': {
    rationale:
      'کلید پاسخ‌نامهٔ استعداد تحصیلی دکتری مدیریت ۱۴۰۴ (کد ۹۵۰A) در دو منبع NOGAM و Konkurin سؤال ۲۰ را گزینهٔ ۲ ثبت کرده است. نمودار جای میخ‌ها و کش‌ها در بانک موجود نیست، بنابراین حل مستقل ممکن نبود؛ مالک کلید را بر پایهٔ شاهد رسمی منتشرشده پذیرفت و محدودیت نبود نمودار ثبت شد. ردیف مشتق‌شده می‌ماند و برچسب رسمی نمی‌گیرد.',
  },
};

for (const item of ledger.items) {
  const override = ledgerTextOverrides[item.id];
  if (!override) continue;
  if (override.notes_fa) item.notes_fa = override.notes_fa;
  if (override.rationale) item.rationale = override.rationale;
  if (override.conflict_note_fa) item.conflict_note_fa = override.conflict_note_fa;
  for (const sourceId of override.addSourceIds ?? []) {
    if (!item.source_ids.includes(sourceId)) item.source_ids.push(sourceId);
  }
}
ledger.status = 'accepted_and_applied';
ledger.applied = true;
queueJson(ledgerRel, ledger, ledgerBefore);

const ledgerById = new Map(ledger.items.map((item) => [item.id, item]));
const ownerIds = new Set(ledgerById.keys());

/* ------------------------------------------------------------------ بانک */
interface BankRow {
  id: string;
  options?: string[];
  correctOption?: number;
  explanation?: string;
  verificationStatus?: string;
  reviewStatus?: string;
  sourceReference?: string;
  preservationNote?: string;
}

interface BankDoc {
  questions: BankRow[];
}

const bankFiles: Record<'arshad' | 'phd', string> = {
  arshad: 'content/questions/bank-official_traced_arshad.json',
  phd: 'content/questions/bank-official_traced_phd.json',
};

const sourceSuffix: Record<string, string> = {
  'q.k1399.198': 'بازبینی کلید با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: ارزش ویژهٔ رابطه (Lemon, Rust & Zeithaml, 2001)',
  'q.k1394.182': 'بازبینی کلید با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: قیمت‌گذاری تصویری/روان‌شناختی (Monash, Shopify)',
  'q.k1404.26': 'بازبینی کلید با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: konkurstudy و answers-by-year',
  'q.k1404.215': 'بازبینی کلید با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: konkurstudy و answers-by-year',
  'q.k1400.288': 'کلید از پاسخ مستند سؤال ۲۸۸ (konkurstudy و answers-by-year) و تصمیم مالک ۲۰۲۶-۱۲-۲۴',
  'q.phd2169.1400.332A.2': 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: تعریف چولگی پیرسون؛ برچسب رسمی ندارد',
  'q.phd2169.1401.132F.39': 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: جدول کلید phdtalent سؤال ۳۹؛ برچسب رسمی ندارد',
  'q.phd2169.1401.132F.73': 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: پورتر؛ تعارض با جدول phdtalent سؤال ۷۳ (گزینهٔ ۴) ثبت شد؛ برچسب رسمی ندارد',
  'q.phd2162.1404.950A.5': 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: متن و تحلیل گیلبرت؛ تعارض با پاسخ‌نامهٔ میزبانی‌شده (گزینهٔ ۴) ثبت شد؛ برچسب رسمی ندارد',
  'q.phd2162.1404.950A.6': 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: متن و تحلیل گیلبرت؛ تعارض با پاسخ‌نامهٔ میزبانی‌شده (گزینهٔ ۳) ثبت شد؛ برچسب رسمی ندارد',
  'q.phd2162.1404.950A.10': 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: پاسخ‌نامهٔ NOGAM و Konkurin؛ نمودار در بانک موجود نیست؛ برچسب رسمی ندارد',
  'q.phd2162.1404.950A.17': 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: پاسخ‌نامهٔ NOGAM و Konkurin؛ نمودار در بانک موجود نیست؛ برچسب رسمی ندارد',
  'q.phd2162.1404.950A.20': 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: پاسخ‌نامهٔ NOGAM و Konkurin؛ نمودار در بانک موجود نیست؛ برچسب رسمی ندارد',
};

for (const level of ['arshad', 'phd'] as const) {
  const rel = bankFiles[level];
  const before = readFileSync(join(root, rel), 'utf8');
  const doc = JSON.parse(before) as BankDoc;
  let changed = 0;
  for (const row of doc.questions) {
    if (!ownerIds.has(row.id)) continue;
    const item = ledgerById.get(row.id)!;
    if (row.preservationNote?.includes('preserve_exact_word_options_no_auto_edit')) {
      notes.push(`SKIP protected row ${row.id}`);
      continue;
    }
    const target = item.target_correct_option;
    if (!Number.isInteger(target) || !row.options || target < 0 || target >= row.options.length) {
      throw new Error(`Invalid target option for ${row.id}: ${String(target)}`);
    }
    const original = JSON.stringify(row);
    row.correctOption = target;
    if (item.verification_status_after === 'derived_verified') {
      row.verificationStatus = 'derived_verified';
      row.reviewStatus = 'needs_review';
    } else if (level === 'arshad') {
      row.verificationStatus = item.verification_status_after;
      row.reviewStatus = item.review_status_after;
    }
    const suffix = sourceSuffix[row.id];
    if (!suffix) {
      // ردیف‌های تأییدشدهٔ بدون تغییر کلید، منبع اصلی خود را نگه می‌دارند.
      row.sourceReference = (row.sourceReference ?? '')
        .replace(/\s*—\s*تصمیم مالک ۲۰۲۶-۱۲-۲۴\s*$/u, '')
        .trim();
    } else {
      const baseRef = (row.sourceReference ?? '')
        .replace(/\s*—\s*(?:بازبینی کلید با تصمیم مالک|کلید مشتق‌شده با تصمیم مالک|کلید از پاسخ مستند سؤال ۲۸۸|تصمیم مالک ۲۰۲۶-۱۲-۲۴).*$/u, '')
        .trim();
      const baseFixed =
        level === 'arshad' && row.id === 'q.k1400.288'
          ? baseRef.replace('کلید رسمی در دو منبع در دسترس نیست', 'کلید در منبع مستند و تصمیم مالک ثبت شده است')
          : baseRef;
      row.sourceReference = `${baseFixed} — ${suffix}`;
    }
    if (JSON.stringify(row) !== original) changed += 1;
  }
  queueJson(rel, doc, before);
  notes.push(`${rel}: ${changed} rows updated`);
}

/* --------------------------------------------------- لایه‌های کلید سمت سرور */
interface SidecarEntry {
  correctOption: number;
  examYear?: number;
  bookletQuestionNumber?: number;
  source?: string;
  bank?: string;
  explanation?: string;
}

interface SidecarDoc {
  note?: string;
  keys: Record<string, SidecarEntry>;
}

function updateSidecar(
  rel: string,
  updates: Record<string, Partial<SidecarEntry>>,
): void {
  const before = readFileSync(join(root, rel), 'utf8');
  const doc = JSON.parse(before) as SidecarDoc;
  for (const [id, patch] of Object.entries(updates)) {
    const current = doc.keys[id];
    if (!current) {
      throw new Error(`Missing sidecar key ${id} in ${rel}`);
    }
    doc.keys[id] = { ...current, ...patch };
  }
  queueJson(rel, doc, before);
}

updateSidecar('apps/worker/src/data/exam-docx-keys.json', {
  'q.k1399.198': {
    correctOption: 0,
    source: 'owner-approved-research-20261224:S_REL_EQ+S_REL_EQ_ELGAR',
  },
  'q.k1394.182': {
    correctOption: 2,
    source: 'owner-approved-research-20261224:S_PRESTIGE_MONASH+S_PRESTIGE_SHOPIFY',
  },
  'q.k1404.26': {
    correctOption: 0,
    source: 'owner-approved-research-20261224:S_KONKURSTUDY_1404_MANAGEMENT+S_ANSWERS_BY_YEAR_LOCAL',
  },
  'q.k1404.215': {
    correctOption: 1,
    source: 'owner-approved-research-20261224:S_KONKURSTUDY_1404_MANAGEMENT+S_ANSWERS_BY_YEAR_LOCAL',
  },
});

updateSidecar('apps/worker/src/data/exam-phd-docx-keys.json', {
  'q.phd2169.1400.332A.2': {
    correctOption: 1,
    source: 'owner-approved-research-20261224:S_PEARSON_MATHWORLD+S_PEARSON_WIKIPEDIA',
    explanation: 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: تعریف چولگی پیرسون؛ این کلید برچسب رسمی ندارد.',
  },
  'q.phd2169.1401.132F.39': {
    correctOption: 2,
    source: 'owner-approved-research-20261224:S_PHDTALENT_1401_KEY',
    explanation: 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: جدول کلید phdtalent سؤال ۳۹ که گزینهٔ ۳ (فرامبناگرا) را ثبت کرده است؛ برچسب رسمی ندارد.',
  },
  'q.phd2169.1401.132F.73': {
    correctOption: 2,
    source: 'owner-approved-research-20261224:S_PORTER_KU+S_PORTER_NICKOLS+S_PORTER_JORGENSEN+S_PHDTALENT_1401_KEY',
    explanation: 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: الزام هماهنگی تحقیق و توسعه، بازاریابی و عملیات در استراتژی تمایز پورتر. جدول phdtalent سؤال ۷۳ گزینهٔ ۴ را نشان می‌دهد و تعارض ثبت شد؛ برچسب رسمی ندارد.',
  },
  'q.phd2162.1404.950A.5': {
    correctOption: 1,
    source: 'owner-approved-research-20261224:S_GILBERT_OUP+S_GILBERT_WEATHERALL',
    explanation: 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: متن و تحلیل گیلبرت دربارهٔ سوژهٔ متکثر و تعهد مشترک. پاسخ‌نامهٔ میزبانی‌شده گزینهٔ ۴ را نشان می‌دهد و تعارض ثبت شد؛ برچسب رسمی ندارد.',
  },
  'q.phd2162.1404.950A.6': {
    correctOption: 3,
    source: 'owner-approved-research-20261224:S_GILBERT_OUP+S_GILBERT_WEATHERALL',
    explanation: 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: متن و تحلیل گیلبرت دربارهٔ تعهد مشترک. پاسخ‌نامهٔ میزبانی‌شده گزینهٔ ۳ را نشان می‌دهد و تعارض ثبت شد؛ برچسب رسمی ندارد.',
  },
  'q.phd2162.1404.950A.10': {
    correctOption: 1,
    source: 'owner-approved-research-20261224:S_NOGAM_1404_950A_KEY+S_KONKURIN_1404_950A_KEY',
    explanation: 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: پاسخ‌نامهٔ استعداد تحصیلی ۱۴۰۴ (NOGAM و Konkurin) که گزینهٔ ۲ را ثبت کرده است. نمودار در بانک موجود نیست و این محدودیت ثبت شد؛ برچسب رسمی ندارد.',
  },
  'q.phd2162.1404.950A.17': {
    correctOption: 3,
    source: 'owner-approved-research-20261224:S_NOGAM_1404_950A_KEY+S_KONKURIN_1404_950A_KEY',
    explanation: 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: پاسخ‌نامهٔ استعداد تحصیلی ۱۴۰۴ (NOGAM و Konkurin) که گزینهٔ ۴ را ثبت کرده است. نمودار در بانک موجود نیست و این محدودیت ثبت شد؛ برچسب رسمی ندارد.',
  },
  'q.phd2162.1404.950A.20': {
    correctOption: 1,
    source: 'owner-approved-research-20261224:S_NOGAM_1404_950A_KEY+S_KONKURIN_1404_950A_KEY',
    explanation: 'کلید مشتق‌شده با تصمیم مالک ۲۰۲۶-۱۲-۲۴؛ شاهد: پاسخ‌نامهٔ استعداد تحصیلی ۱۴۰۴ (NOGAM و Konkurin) که گزینهٔ ۲ را ثبت کرده است. نمودار در بانک موجود نیست و این محدودیت ثبت شد؛ برچسب رسمی ندارد.',
  },
});

updateSidecar('apps/worker/src/data/exam-source-verified-keys.json', {
  'q.k1400.288': {
    correctOption: 1,
    source: 'owner-approved-research-20261224:konkurstudy-1400-q288',
    explanation:
      'کلید سؤال ۲۸۸ ارشد مدیریت ۱۴۰۰ با تصمیم مالک ۲۰۲۶-۱۲-۲۴ تثبیت شد؛ گزینهٔ ۲ (ارتباط شفاهی). شاهد: صفحهٔ اختصاصی سؤال در konkurstudy و رکورد answers-by-year.',
  },
});

/* ------------------------------------------------------- تعارض‌های شناخته‌شده */
const conflictUpdates: Record<
  string,
  { bankKey: number; officialKey: number; verdict: string; reason: string; officialKeyStatus: string; evidenceNote: string }
> = {
  'q.k1396.38': {
    bankKey: 4,
    officialKey: 4,
    verdict: 'bank_correct',
    reason:
      'پاسخ‌نامهٔ منتشرشدهٔ آزمون ارشد مدیریت ۱۳۹۶ (کد ۱۱۴۲) در منبع SAEDNEWS سؤال ۳۸ را گزینهٔ ۴ ثبت کرده و مدخل ۱۳۹۶ سؤال ۳۸ در جدول answers-by-year نیز ۴ است؛ کلید بانک با هر دو شاهد هم‌خوان است و مالک در ۲۰۲۶-۱۲-۲۴ آن را تأیید کرد.',
    officialKeyStatus: 'final',
    evidenceNote:
      'شاهد وب SAEDNEWS و جدول محلی answers-by-year هر دو گزینهٔ ۴ را ثبت کرده‌اند؛ ردیف از داوری کتابچه به توافق شاهدها به‌روزرسانی شد.',
  },
  'q.k1399.198': {
    bankKey: 1,
    officialKey: 1,
    verdict: 'bank_correct',
    reason:
      'منبع اصلی ارزش ویژهٔ مشتری، ارزش ویژهٔ رابطه را تمایل مشتری به ماندن با برند فراتر از ارزیابی‌های عینی و ذهنی تعریف می‌کند و گزینهٔ ۱ با متن پرسش هم‌خوان است. کلید بانک با تصمیم مالک در ۲۰۲۶-۱۲-۲۴ به گزینهٔ ۱ اصلاح شد.',
    officialKeyStatus: 'preliminary',
    evidenceNote:
      'جدول کلید Word و منبع اصلی پژوهش هر دو گزینهٔ ۱ را پشتیبانی می‌کنند؛ تصویر کلید رسمی در دسترس نیست و وضعیت اولیه برای شفافیت حفظ شد.',
  },
  'q.k1394.182': {
    bankKey: 3,
    officialKey: 3,
    verdict: 'bank_correct',
    reason:
      'برای محصول لوکس، قیمت‌گذاری تصویری یا روان‌شناختی قیمت بالا را نشانهٔ کیفیت برتر و انحصار قرار می‌دهد. فرهنگ بازاریابی موناش و منبع Shopify این شیوه را معرفی می‌کنند و گزینهٔ ۳ با تصمیم مالک در ۲۰۲۶-۱۲-۲۴ کلید بانک شد.',
    officialKeyStatus: 'unknown',
    evidenceNote:
      'اختلاف پیشین جدول کلید docx با answers-by-year با تصمیم مالک و شاهد Monash و Shopify حل شد؛ هر دو لایهٔ کلید به گزینهٔ ۳ هم‌گام شدند.',
  },
  'q.k1404.26': {
    bankKey: 1,
    officialKey: 1,
    verdict: 'bank_correct',
    reason:
      'صفحهٔ پاسخ تشریحی ارشد مدیریت ۱۴۰۴ در konkurstudy و جدول answers-by-year سؤال ۲۶ را گزینهٔ ۱ یعنی «مأمور و معذور» ثبت کرده‌اند و مالک در ۲۰۲۶-۱۲-۲۴ این کلید را پذیرفت.',
    officialKeyStatus: 'unknown',
    evidenceNote:
      'شاهد وب konkurstudy و جدول محلی answers-by-year گزینهٔ ۱ را تأیید می‌کنند؛ کلید بانک و لایه‌های docx و فارسی هم‌گام شدند.',
  },
  'q.k1404.215': {
    bankKey: 2,
    officialKey: 2,
    verdict: 'bank_correct',
    reason:
      'صفحهٔ پاسخ تشریحی ارشد مدیریت ۱۴۰۴ در konkurstudy و جدول answers-by-year سؤال ۲۱۵ را گزینهٔ ۲ یعنی «بهره‌برداری» ثبت کرده‌اند و مالک در ۲۰۲۶-۱۲-۲۴ این کلید را پذیرفت.',
    officialKeyStatus: 'unknown',
    evidenceNote:
      'شاهد وب konkurstudy و جدول محلی answers-by-year گزینهٔ ۲ را تأیید می‌کنند؛ کلید بانک و لایهٔ docx هم‌گام شدند.',
  },
};

const conflictsBefore = readFileSync(join(root, conflictsRel), 'utf8');
const conflictsDoc = JSON.parse(conflictsBefore) as {
  note?: string;
  conflicts: Array<Record<string, unknown> & { id: string }>;
};
for (const conflict of conflictsDoc.conflicts) {
  const patch = conflictUpdates[conflict.id];
  if (!patch) continue;
  Object.assign(conflict, patch);
}
queueJson(conflictsRel, conflictsDoc, conflictsBefore);

/* ------------------------------------------------ پروندهٔ پژوهش و بستهٔ تصمیم */
const researchBefore = readFileSync(join(root, researchRel), 'utf8');
const research = JSON.parse(researchBefore) as {
  status: string;
  applied: boolean;
  summary: Record<string, unknown>;
  sources: Array<Record<string, unknown> & { source_id: string }>;
  items: Array<
    Record<string, unknown> & {
      question_id: string;
      recommended_option: number | null;
      recommended_option_number: number | null;
      recommended_option_text_fa: string | null;
      confidence: string;
      status: string;
      applied: boolean;
      source_ids: string[];
      reasoning_fa: string;
      notes_fa: string;
    }
  >;
};
const existingSourceIds = new Set(research.sources.map((source) => source.source_id));
for (const source of ledger.sources) {
  if (existingSourceIds.has(source.source_id)) continue;
  research.sources.push({
    source_id: source.source_id,
    title: source.title,
    url: source.url,
    accessed_at: source.accessed_at,
    claim_fa: source.claim_fa,
  });
  existingSourceIds.add(source.source_id);
}
for (const item of research.items) {
  const owner = ledgerById.get(item.question_id);
  if (!owner) continue;
  item.recommended_option = owner.target_correct_option;
  item.recommended_option_number = owner.target_option_number;
  item.recommended_option_text_fa = owner.target_option_text_fa;
  item.confidence = owner.confidence;
  item.status = 'owner_accepted_applied';
  item.applied = true;
  item.owner_decision = owner.decision;
  item.owner_disposition = owner.disposition;
  item.decision_date = decisionDate;
  item.applied_option = owner.target_correct_option;
  item.applied_option_number = owner.target_option_number;
  item.reasoning_fa = owner.rationale;
  item.notes_fa = owner.notes_fa + (owner.conflict_note_fa ? ` ${owner.conflict_note_fa}` : '');
  item.source_ids = [...new Set([...item.source_ids, ...owner.source_ids])];
}
research.status = 'owner_accepted_applied';
research.applied = true;
research.summary = {
  ...research.summary,
  owner_decisions_accepted: ledger.items.length,
  owner_accepted_changed: ledger.items.filter((item) => item.decision === 'accepted_key_changed').length,
  owner_accepted_added: ledger.items.filter((item) => item.decision === 'accepted_key_added').length,
  owner_confirmed_current_bank: ledger.items.filter((item) => item.decision === 'confirmed_current_bank').length,
  web_resolved: ledger.items.filter((item) => (item.web_evidence ?? []).length > 0 || item.source_ids.some((id) => id.startsWith('S_PHDTALENT') || id.startsWith('S_SAEDNEWS') || id.startsWith('S_NOGAM') || id.startsWith('S_KONKURIN') || id.startsWith('S_KONKURSTUDY') || id === 'S_ANSWERS_BY_YEAR_LOCAL')).length,
  sources_cited: research.sources.length,
};
queueJson(researchRel, research, researchBefore);

const packetBefore = readFileSync(join(root, packetRel), 'utf8');
const packet = JSON.parse(packetBefore) as {
  status: string;
  applied?: boolean;
  applied_at?: string;
  summary: Record<string, unknown>;
  groups: Record<string, Record<string, unknown>>;
  decision_register: Array<Record<string, unknown> & { decision_id: string; question_id?: string }>;
  english_research: Record<string, unknown>;
};
packet.status = 'owner_decided_and_applied';
packet.applied = true;
packet.applied_at = `${decisionDate}T00:00:00.000Z`;
packet.summary = {
  ...packet.summary,
  owner_decisions_applied: ledger.items.length,
  owner_accepted_changed: ledger.items.filter((item) => item.decision === 'accepted_key_changed').length,
  owner_accepted_added: ledger.items.filter((item) => item.decision === 'accepted_key_added').length,
  owner_confirmed_current_bank: ledger.items.filter((item) => item.decision === 'confirmed_current_bank').length,
  web_resolved: 8,
  group_a_status: 'owner_decided_applied',
  group_b_status: 'owner_decided_applied',
  group_p_status: 'pending_owner_decision',
  group_t_status: 'pending_owner_decision',
  group_rights_status: 'pending_owner_decision',
  group_phase4_audio_status: 'deferred_by_owner',
};
for (const [groupId, group] of Object.entries(packet.groups)) {
  if (groupId === 'group_a' || groupId === 'group_b') {
    group.status = 'owner_decided_applied';
    group.applied = true;
    group.decision_maker = 'owner';
    group.decision_date = decisionDate;
    group.note_fa =
      groupId === 'group_a'
        ? 'همهٔ یازده مورد گروه الف در ۲۰۲۶-۱۲-۲۴ تصمیم‌گیری و اعمال شد؛ هفت مورد با شاهد وب حل شد.'
        : 'همهٔ ۲۴ مورد گروه ب در ۲۰۲۶-۱۲-۲۴ تأیید و اعمال شد؛ کلیدهای پذیرفته‌شده با provenance صادقانه هم‌گام شدند.';
  } else if (groupId === 'group_phase4_audio') {
    group.status = 'deferred_by_owner';
    group.applied = false;
    group.decision_maker = 'owner';
    group.decision_date = decisionDate;
    group.note_fa = 'فاز چهارم صوت با تصمیم مالک در ۲۰۲۶-۱۲-۲۴ به‌علت مجوزگذاری deferred_by_owner ماند؛ هیچ فرادادهٔ صوتی یا وضعیت stage4 ساخته نشد.';
  } else {
    group.status = 'pending_owner_decision';
    group.applied = false;
    group.note_fa = 'این گروه در بستهٔ ۲۰۲۶-۱۲-۲۴ به تصمیم مالک نیاز دارد و هنوز اعمال نشده است.';
  }
}
for (const entry of packet.decision_register) {
  if (!entry.question_id) {
    if (entry.decision_id === 'group_a' || entry.decision_id === 'group_b') {
      entry.status = 'owner_decided_applied';
      entry.applied = true;
      entry.decision_maker = 'owner';
      entry.decision_date = decisionDate;
    } else if (entry.decision_id === 'group_phase4_audio') {
      entry.status = 'deferred_by_owner';
      entry.applied = false;
      entry.decision_maker = 'owner';
      entry.decision_date = decisionDate;
    }
    continue;
  }
  const owner = ledgerById.get(entry.question_id);
  if (!owner) continue;
  entry.decision_maker = 'owner';
  entry.decision_date = decisionDate;
  entry.status = 'owner_decided_applied';
  entry.applied = true;
  entry.owner_decision = owner.decision;
  entry.owner_disposition = owner.disposition;
  entry.target_correct_option = owner.target_correct_option;
  entry.target_option_number = owner.target_option_number;
  entry.target_option_text_fa = owner.target_option_text_fa;
  entry.recommended_option = owner.target_correct_option;
  entry.recommended_option_number = owner.target_option_number;
  entry.recommended_option_text_fa = owner.target_option_text_fa;
  entry.confidence = owner.confidence;
  entry.owner_decision_required = false;
  entry.source_ids = [...new Set([...(Array.isArray(entry.source_ids) ? (entry.source_ids as string[]) : []), ...owner.source_ids])];
  entry.reasoning_fa = owner.rationale;
  entry.notes_fa = owner.notes_fa + (owner.conflict_note_fa ? ` ${owner.conflict_note_fa}` : '');
}
packet.english_research = {
  ...packet.english_research,
  status: 'owner_accepted_applied',
  applied: true,
  decision_maker: 'owner',
  decision_date: decisionDate,
  summary: research.summary,
  note_fa:
    'پژوهش انگلیسی در ۲۰۲۶-۱۲-۲۴ توسط مالک پذیرفته و اعمال شد؛ هفت مورد حل‌نشده نیز با شاهد وب حل شد و هیچ ردیف دکتری برچسب رسمی نگرفت.',
};
queueJson(packetRel, packet, packetBefore);

/* ------------------------------------------------------------------ اجرا */
if (drift.length === 0) {
  console.log('owner approved research: already applied (no drift)');
} else if (checkOnly) {
  console.error(`DRIFT: ${drift.length} files need owner-research apply:`);
  for (const rel of drift) console.error(`  ${rel}`);
  process.exitCode = 1;
} else {
  for (const write of pendingWrites) {
    writeFileSync(join(root, write.rel), write.text, 'utf8');
    console.log(`updated ${write.rel}`);
  }
  console.log(`owner approved research applied: ${ledger.items.length} decisions, ${pendingWrites.length} files`);
}
for (const note of notes) console.log(note);
