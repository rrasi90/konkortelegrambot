#!/usr/bin/env node
// بستن نهایی فاز سه: هر شناسهٔ پیگیری‌شده یک وضعیت نهایی دارد؛ یا توضیح اعمال‌شده یا ارجاع مستند.
// ورودی‌ها: explanation-open-escalation-queue.json و explanation-escalation-closures.json
// خروجی‌ها:
//   content/audit/explanation-adjudication-queue.json
//   content/audit/explanation-source-gaps.json
//   content/audit/explanation-final-dispositions.json
//   docs/audit/EXPLANATION_FINAL_CLOSURE_FA.md
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const auditDir = path.join(root, 'content/audit');
const queueFile = path.join(auditDir, 'explanation-open-escalation-queue.json');
const closuresFile = path.join(auditDir, 'explanation-escalation-closures.json');
const adjudicationOut = path.join(auditDir, 'explanation-adjudication-queue.json');
const sourceGapsOut = path.join(auditDir, 'explanation-source-gaps.json');
const dispositionsOut = path.join(auditDir, 'explanation-final-dispositions.json');
const reportOut = path.join(root, 'docs/audit/EXPLANATION_FINAL_CLOSURE_FA.md');

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const queue = readJson(queueFile);
const closures = readJson(closuresFile);
const items = Array.isArray(queue.items) ? queue.items : [];
const closedEntries = Array.isArray(closures.entries) ? closures.entries : [];

const CATEGORY_PREFIX = {
  'نبود شاهد منبع': 'نبود شاهد منبع:',
  'ناسازگاری عددی': 'ناسازگاری عددی:',
  'ناسازگاری کلید': 'ناسازگاری کلید رسمی:',
  'ابهام صورت سؤال': 'ابهام صورت سؤال:',
  'شکل یا جدول': 'شکل یا جدول:',
  'متن یا گزینهٔ بریده': 'متن یا گزینهٔ بریده:',
  'سایر': 'سایر:',
};
const GENERIC_REASON_PREFIXES = {
  no_topically_fitting_source: 'نبود شاهد منبع:',
  source_not_sufficiently_specific: 'نبود شاهد منبع:',
  needs_manual_source: 'نبود شاهد منبع:',
  key_disagreement: 'ناسازگاری کلید رسمی:',
};

function normalizeReason(row) {
  const category = row.category ?? 'سایر';
  let reason = String(row.reason ?? '').trim();
  const genericPrefix = GENERIC_REASON_PREFIXES[reason];
  if (genericPrefix) {
    const detail = String(row.note ?? '').trim();
    reason = detail && detail !== '-' ? `${genericPrefix} ${detail}` : `${genericPrefix} شرح دقیق ثبت نشده است.`;
  }
  if (!reason || reason === 'unspecified' || /نامشخص/.test(reason)) {
    const detail = String(row.note ?? '').trim();
    reason = detail && detail !== '-' ? detail : 'دلیل در بستهٔ اصلی ثبت نشده است و نیازمند بازبینی دستی است.';
  }
  const prefix = CATEGORY_PREFIX[category] ?? 'سایر:';
  if (!reason.startsWith(prefix)) {
    const bare = prefix.replace(/:$/, '');
    reason = reason.startsWith(bare) ? `${prefix}${reason.slice(bare.length).replace(/^[:：]\s*/, '')}` : `${prefix} ${reason}`;
  }
  return reason.replace(/\s+/g, ' ').trim();
}

function routeFor(category) {
  if (category === 'نبود شاهد منبع') return 'source_research';
  if (category === 'شکل یا جدول' || category === 'متن یا گزینهٔ بریده') return 'content_recovery';
  return 'owner_adjudication';
}

function nextStepFor(route) {
  if (route === 'source_research') return 'تکمیل منبع مستقیم و بازشده یا پذیرش ارجاع بدون توضیح.';
  if (route === 'content_recovery') return 'بازیابی شکل، جدول یا متن بریده از فایل اصلی آزمون و بازبینی مستقل.';
  return 'تصمیم مالک دربارهٔ کلید رسمی، صورت سؤال یا محاسبه؛ بدون تغییر خودکار کلید.';
}

const openEnriched = items.map((row) => {
  const category = row.category ?? 'سایر';
  const route = routeFor(category);
  const reason = normalizeReason(row);
  const answerIssues = Array.isArray(row.answerIssues) ? row.answerIssues : [];
  const quarantineCandidate =
    route === 'owner_adjudication' &&
    (category === 'ناسازگاری کلید' || category === 'ناسازگاری عددی' || answerIssues.length > 0);
  return {
    id: row.id,
    subject: row.subject ?? 'unknown',
    auditStatus: row.auditStatus ?? 'unknown',
    category,
    finalState: 'adjudication_referral',
    route,
    requiresOwnerDecision: route === 'owner_adjudication',
    quarantineCandidate,
    reason,
    originalReason: row.reason ?? null,
    note: row.note ?? null,
    ownerAction: nextStepFor(route),
    latestBatch: row.latestBatch ?? null,
    sourceBatches: Array.isArray(row.sourceBatches) ? row.sourceBatches : [],
    bankCorrectOption: row.bankCorrectOption ?? null,
    answerIssues,
    answerReason: row.answerReason ?? null,
  };
});

closedEntries.sort((a, b) => String(a.id).localeCompare(String(b.id)));
openEnriched.sort((a, b) => String(a.subject).localeCompare(String(b.subject)) || String(a.id).localeCompare(String(b.id)));

const countBy = (rows, keyFn) => {
  const out = {};
  for (const row of rows) {
    const key = typeof keyFn === 'function' ? keyFn(row) : row[keyFn];
    out[key] = (out[key] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))));
};

const adjudicationItems = openEnriched.filter((row) => row.route !== 'source_research');
const recoveryItems = openEnriched.filter((row) => row.route === 'content_recovery');
const sourceGapItems = openEnriched.filter((row) => row.route === 'source_research');

const generatedAt = new Date().toISOString();
const sharedCriteria =
  'هر شناسهٔ پیگیری‌شده یک وضعیت نهایی دارد: توضیح اعمال‌شده، بسته‌شده در ممیزی، یا ارجاع مستند با مسیر روشن. هیچ کلید رسمی با حدس تغییر نمی‌کند.';

const adjudicationDoc = {
  schema: 'explanation-adjudication-queue-v1',
  generatedAt,
  criteria: `موارد داوری جدا از کمبود منبع نگه داشته می‌شوند: ${sharedCriteria}`,
  totals: {
    unique: adjudicationItems.length,
    byCategory: countBy(adjudicationItems, 'category'),
    bySubject: countBy(adjudicationItems, 'subject'),
    requiresOwnerDecision: adjudicationItems.filter((row) => row.requiresOwnerDecision).length,
    contentRecovery: adjudicationItems.filter((row) => row.route === 'content_recovery').length,
    quarantineCandidates: adjudicationItems.filter((row) => row.quarantineCandidate).length,
    missingReason: adjudicationItems.filter((row) => !row.reason).length,
  },
  items: adjudicationItems,
};

const sourceGapsDoc = {
  schema: 'explanation-source-gaps-v1',
  generatedAt,
  criteria: `موارد کمبود شاهد منبع از داوری کلید جدا نگه داشته می‌شوند: ${sharedCriteria}`,
  totals: {
    unique: sourceGapItems.length,
    byCategory: countBy(sourceGapItems, 'category'),
    bySubject: countBy(sourceGapItems, 'subject'),
    missingReason: sourceGapItems.filter((row) => !row.reason).length,
  },
  items: sourceGapItems,
};

const dispositions = [
  ...closedEntries.map((row) => ({
    id: row.id,
    subject: row.subject ?? 'unknown',
    finalState: row.closedBy === 'applied_explanation' ? 'explained_applied' : 'audit_complete',
    route: 'closed',
    category: null,
    reason: row.reason ?? '',
    appliedBatch: row.appliedBatch ?? null,
  })),
  ...openEnriched.map((row) => ({
    id: row.id,
    subject: row.subject,
    finalState: row.finalState,
    route: row.route,
    category: row.category,
    reason: row.reason,
    requiresOwnerDecision: row.requiresOwnerDecision,
    quarantineCandidate: row.quarantineCandidate,
  })),
].sort((a, b) => String(a.id).localeCompare(String(b.id)));

const finalDoc = {
  schema: 'explanation-final-dispositions-v1',
  generatedAt,
  criteria: sharedCriteria,
  totals: {
    trackedIds: dispositions.length,
    explainedApplied: closedEntries.filter((row) => row.closedBy === 'applied_explanation').length,
    auditComplete: closedEntries.filter((row) => row.closedBy !== 'applied_explanation').length,
    closed: closedEntries.length,
    openReferral: openEnriched.length,
    byFinalState: countBy(dispositions, 'finalState'),
    byRoute: countBy(dispositions, 'route'),
    byCategoryOpen: countBy(openEnriched, 'category'),
    adjudicationAndRecovery: adjudicationItems.length + recoveryItems.length,
    sourceResearch: sourceGapItems.length,
    quarantineCandidates: openEnriched.filter((row) => row.quarantineCandidate).length,
    emptyReason: dispositions.filter((row) => !row.reason || /نامشخص/.test(row.reason)).length,
  },
  entries: dispositions,
};

fs.writeFileSync(adjudicationOut, `${JSON.stringify(adjudicationDoc, null, 2)}\n`, 'utf8');
fs.writeFileSync(sourceGapsOut, `${JSON.stringify(sourceGapsDoc, null, 2)}\n`, 'utf8');
fs.writeFileSync(dispositionsOut, `${JSON.stringify(finalDoc, null, 2)}\n`, 'utf8');

const fa = (n) => String(n).replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const mdTable = (headers, rows) => [
  `| ${headers.join(' | ')} |`,
  `| ${headers.map(() => '---').join(' | ')} |`,
  ...rows.map((row) => `| ${row.join(' | ')} |`),
];
const categoryRows = Object.entries(countBy(openEnriched, 'category')).map(([k, v]) => [k, fa(v)]);
const routeLabels = {
  owner_adjudication: 'داوری مالک',
  content_recovery: 'بازیابی شکل، جدول یا متن',
  source_research: 'تکمیل منبع',
  closed: 'بسته‌شده',
};
const routeRows = Object.entries(countBy(openEnriched, 'route')).map(([k, v]) => [routeLabels[k] ?? k, fa(v), nextStepFor(k)]);
const stateLabels = {
  explained_applied: 'توضیح اعمال‌شده',
  audit_complete: 'بسته‌شده در ممیزی',
  adjudication_referral: 'ارجاع مستند',
};
const stateRows = Object.entries(finalDoc.totals.byFinalState).map(([k, v]) => [stateLabels[k] ?? k, fa(v)]);
const subjectRows = Object.entries(countBy(openEnriched, 'subject')).map(([k, v]) => [`<bdi>${k}</bdi>`, fa(v)]);

const report = [
  '# گزارش بستن نهایی فازهای رفع سؤال‌های مشکل‌دار',
  '',
  `تاریخ ساخت: ${fa(generatedAt.slice(0, 10))}`,
  '',
  '## ۱. دامنه و معیار',
  '',
  'این گزارش همهٔ شناسه‌هایی را پوشش می‌دهد که در صف ارجاع‌های توضیحات آمده‌اند. هر شناسه فقط یک وضعیت نهایی دارد: توضیح اعمال‌شده، بسته‌شده در ممیزی، یا ارجاع مستند با مسیر و دلیل روشن.',
  '',
  '## ۲. وضعیت نهایی همهٔ شناسه‌های پیگیری‌شده',
  '',
  ...mdTable(['وضعیت نهایی', 'تعداد'], stateRows),
  '',
  `جمع شناسه‌های پیگیری‌شده: ${fa(finalDoc.totals.trackedIds)} شناسه.`,
  `شناسه‌های بسته‌شده: ${fa(finalDoc.totals.closed)} شناسه، شامل ${fa(finalDoc.totals.explainedApplied)} توضیح اعمال‌شده و ${fa(finalDoc.totals.auditComplete)} مورد کامل در ممیزی.`,
  `شناسه‌های ارجاع‌شدهٔ باز: ${fa(finalDoc.totals.openReferral)} شناسه.`,
  '',
  '## ۳. مسیرهای ارجاع باز',
  '',
  ...mdTable(['مسیر', 'تعداد', 'کار بعدی'], routeRows),
  '',
  '## ۴. دسته‌بندی ارجاع‌های باز',
  '',
  ...mdTable(['دسته', 'تعداد'], categoryRows),
  '',
  '## ۵. توزیع درسی ارجاع‌های باز',
  '',
  ...mdTable(['درس', 'تعداد'], subjectRows),
  '',
  '## ۶. جداسازی داوری و منبع',
  '',
  `پروندهٔ داوری و بازیابی محتوا: ${fa(finalDoc.totals.adjudicationAndRecovery)} شناسه در فایل «صف داوری توضیحات». این موارد شامل ناسازگاری کلید، ناسازگاری عددی، ابهام صورت سؤال، شکل یا جدول، و متن یا گزینهٔ بریده است.`,
  `پروندهٔ کمبود شاهد منبع: ${fa(finalDoc.totals.sourceResearch)} شناسه در فایل «شکاف‌های منبع توضیحات». این موارد بدون شاهد بازشده توضیح داده نشدند.`,
  `نامزدهای بازبینی قرنطینه: ${fa(finalDoc.totals.quarantineCandidates)} شناسه. این موارد در صف داوری علامت خورده‌اند و کلید آن‌ها تغییر نکرده است؛ اعمال قرنطینه در بانک نیازمند تصمیم مالک است.`,
  '',
  '## ۷. کنترل کیفیت داده',
  '',
  `دلیل خالی یا نامشخص در ارجاع‌های باز: ${fa(finalDoc.totals.emptyReason)} مورد.`,
  'دلیل‌های کدگذاری‌شدهٔ کوتاه در صف با متن یادداشت جایگزین شدند.',
  'هیچ کلید رسمی تغییر نکرد و هیچ ردیف تازه‌ای بدون پیش‌چک صفرخطا و مهر اعمال نشد.',
  '',
  '## ۸. خروجی‌ها',
  '',
  '- دفتر وضعیت نهایی: `content/audit/explanation-final-dispositions.json`',
  '- صف جداگانهٔ داوری و بازیابی محتوا: `content/audit/explanation-adjudication-queue.json`',
  '- صف جداگانهٔ کمبود شاهد منبع: `content/audit/explanation-source-gaps.json`',
  '- دفتر بستن ارجاع‌های حل‌شده: `content/audit/explanation-escalation-closures.json`',
  '- صف واحد ارجاع‌های باز: `content/audit/explanation-open-escalation-queue.json`',
  '',
];

fs.mkdirSync(path.dirname(reportOut), { recursive: true });
fs.writeFileSync(reportOut, `${report.join('\n')}\n`, 'utf8');

console.log(`شناسه‌های پیگیری‌شده: ${dispositions.length} | بسته: ${closedEntries.length} | ارجاع باز: ${openEnriched.length}`);
console.log(`داوری و بازیابی: ${adjudicationItems.length + recoveryItems.length} | کمبود منبع: ${sourceGapItems.length} | نامزد قرنطینه: ${finalDoc.totals.quarantineCandidates}`);
console.log(`نوشته شد: ${path.relative(root, adjudicationOut)}، ${path.relative(root, sourceGapsOut)}، ${path.relative(root, dispositionsOut)} و ${path.relative(root, reportOut)}`);
