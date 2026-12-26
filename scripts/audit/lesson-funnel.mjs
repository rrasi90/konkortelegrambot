#!/usr/bin/env node
// Lesson readiness funnel for the all-courses staging output.
// Read-only audit: writes a per-lesson funnel report and never mutates staging data.
// Usage: node scripts/audit/lesson-funnel.mjs [--staging dir] [--out path] [--expert-ledger path]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    staging: { type: 'string', default: 'content/exam-import-staging/all-courses-20261224' },
    out: { type: 'string', default: 'content/audit/lesson-funnel-status.json' },
    'expert-ledger': { type: 'string', default: 'content/exam-key-evidence/expert-review-ledger.json' },
    help: { type: 'boolean', default: false },
  },
});
if (values.help) {
  console.log('Usage: node scripts/audit/lesson-funnel.mjs [--staging dir] [--out path] [--expert-ledger path]');
  process.exit(0);
}

const stageDir = values.staging;
const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// قیف نسخهٔ ۲: پاسخ استنتاجی تأییدشده فقط با ثبت بازبینی متخصص در دفتر بازبینی
// برای دروازهٔ کلید قابل قبول است. دفتر خالی یعنی هیچ تأیید انسانی ثبت نشده است.
const expertConfirmedIds = new Set();
const expertLedgerArg = values['expert-ledger'];
const expertLedgerPath = path.isAbsolute(expertLedgerArg)
  ? expertLedgerArg
  : path.join(REPO_ROOT, expertLedgerArg);
if (fs.existsSync(expertLedgerPath)) {
  const ledger = JSON.parse(fs.readFileSync(expertLedgerPath, 'utf8'));
  for (const item of ledger.items ?? []) {
    if (
      item?.question_id &&
      item.decision === 'confirmed' &&
      typeof item.reviewer === 'string' &&
      item.reviewer.trim().length > 0 &&
      typeof item.reviewed_at === 'string' &&
      item.reviewed_at.trim().length > 0
    ) {
      expertConfirmedIds.add(item.question_id);
    }
  }
}
const jsonl = (file) => fs.readFileSync(path.join(stageDir, file), 'utf8').split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
const countBy = (arr, fn) => arr.reduce((acc, item) => {
  const key = String(fn(item));
  acc[key] = (acc[key] || 0) + 1;
  return acc;
}, {});
const pct = (part, total) => (total ? +(part / total * 100).toFixed(1) : 0);

const taxonomy = JSON.parse(fs.readFileSync(path.join(stageDir, 'stage1/taxonomy.json'), 'utf8'));
const occurrences = jsonl('stage1/occurrences.jsonl');
const qTopics = jsonl('stage1/question-topics.jsonl');
const flashcards = jsonl('stage1/flashcards.jsonl');
const explanations = jsonl('stage2/explanations.jsonl');
const stories = jsonl('stage3/stories.jsonl');
const sourceGaps = JSON.parse(fs.readFileSync(path.join(stageDir, 'stage2/explanation-source-gaps.json'), 'utf8')).items;
const gapIds = new Set(sourceGaps.map((g) => g.question_id));
const exByQ = new Map(explanations.map((e) => [e.question_id, e]));

const TEMPLATE_MARKER = 'متن استدلال هفت‌بخشی کامل برای این سؤال در دسترس نیست';
const CONTENT_CAVEAT = /در ترجمه|ترجمه باید|ترجمهٔ گزینه|مبهم|ابهام|چندپهلو|دو تفسیر/;
const narrativeOf = (e) => JSON.stringify({
  steps: e.reasoning_steps,
  rationales: e.option_rationales,
  takeaway: e.exam_takeaway,
  short: e.short_rationale,
});

const THRESHOLDS = {
  source_identity_missing_share_fail: 0.2,
  low_confidence_share_fail: 0.15,
  low_confidence_threshold: 0.7,
  max_topic_share_fail: 0.4,
  small_topic_min_questions_warn: 10,
  auto_generated_cards_share_fail: 0.5,
};

const NEXT_ACTION = {
  G0_source_identity: {
    code: 'FIX_SOURCE_IDENTITY',
    owner: 'source_editor',
    instruction: 'کد رشته، کد دفترچه و شمارهٔ چاپی سؤال را از دفترچهٔ رسمی کامل کن؛ ردیف ناقص نباید وارد قیف درس شود.',
  },
  G1_answer_key: {
    code: 'COLLECT_KEY_EVIDENCE',
    owner: 'subject_expert',
    instruction: 'شاهد کلید رسمی را جمع کن یا پاسخ را با استنتاج کور دوپاس بساز و بازبینی متخصص را در expert-review-ledger.json ثبت کن؛ تا آن زمان توضیح و کارت جدید برای این درس نساز.',
  },
  G2_topic_mapping: {
    code: 'REVIEW_TOPIC_MAPPING',
    owner: 'taxonomy_editor',
    instruction: 'نگاشت‌های کم‌اعتماد و fallback را با متخصص بازبینی کن؛ مبحث عمومی را به‌عنوان سطل زباله نگه ندار.',
  },
  G3_explanation_quality: {
    code: 'REWRITE_OR_REVIEW_EXPLANATION',
    owner: 'content_editor',
    instruction: 'توضیح قالبی، دارای ابهام ترجمه‌ای یا بدون استدلال مستقل را بازنویسی یا به صف بازبینی انسانی بفرست.',
  },
  G4_flashcards: {
    code: 'BUILD_AND_VERIFY_CARDS',
    owner: 'content_editor',
    instruction: 'کارت‌های خودکار قالبی را با کارت‌های اتمیک و مبتنی بر منبع جایگزین کن؛ تأیید انسانی، سطح درس و دشواری را ثبت کن.',
  },
  G5_stories: {
    code: 'WRITE_AND_REVIEW_STORY',
    owner: 'story_editor',
    instruction: 'داستان قالبی و بدون شخصیت را با روایت هدفمند و ادعاهای ارجاع‌دار بازنویسی کن؛ بازبینی و حقوق را قبل از انتشار نهایی کن.',
  },
  G6_release_rights: {
    code: 'CLEAR_RIGHTS_AND_RELEASE_GATE',
    owner: 'rights_reviewer',
    instruction: 'وضعیت حقوق همهٔ رکوردها و بازبینی انسانی را روشن کن؛ فقط نسخهٔ تأییدشده وارد runtime شود.',
  },
};

function statusFromFindings({ fail = false, warn = false }) {
  if (fail) return 'fail';
  if (warn) return 'warn';
  return 'pass';
}

const courses = taxonomy.courses.map((course) => {
  const occ = occurrences.filter((o) => o.course_id === course.course_id);
  const qt = qTopics.filter((r) => r.course_id === course.course_id);
  const cards = flashcards.filter((c) => c.course_id === course.course_id);
  const courseStories = stories.filter((s) => s.course_id === course.course_id);
  const ex = qt.map((r) => exByQ.get(r.question_id)).filter(Boolean);

  // G0: source identity
  const missingField = occ.filter((o) => o.field_code === 'MISSING_DATA').length;
  const missingBooklet = occ.filter((o) => !o.booklet_code || o.booklet_code === 'MISSING_DATA').length;
  const missingQNum = occ.filter((o) => o.printed_question_number == null).length;
  const missingIdentity = missingField + missingBooklet + missingQNum;
  const identityShare = occ.length ? missingIdentity / occ.length : 1;
  const g0 = {
    status: statusFromFindings({
      fail: occ.length === 0 || identityShare > THRESHOLDS.source_identity_missing_share_fail,
      warn: missingIdentity > 0,
    }),
    metrics: {
      occurrences: occ.length,
      missing_field_code: missingField,
      missing_booklet_code: missingBooklet,
      missing_question_number: missingQNum,
      missing_identity_share_pct: pct(missingIdentity, occ.length),
    },
  };

  // G1 (v2): trusted answer key = matched official key OR derived_verified with
  // a recorded expert review. Provisional, needs-review, and unanswered rows
  // keep the gate red; documented defective rows leave the measurement.
  const DOCUMENTED_DEFECTIVE = new Set(['no_correct_option', 'multi_answer', 'question_defective']);
  const officialMatched = ex.filter((e) => e.adjudication_status === 'official' && e.final_answer?.official_key_status === 'matched').length;
  const derivedVerified = ex.filter((e) => e.adjudication_status === 'derived_verified').length;
  const derivedConfirmed = ex.filter(
    (e) => e.adjudication_status === 'derived_verified' && expertConfirmedIds.has(e.question_id),
  ).length;
  const derivedNeedsReview = ex.filter((e) => e.adjudication_status === 'derived_needs_review').length;
  const documentedDefective = ex.filter((e) => DOCUMENTED_DEFECTIVE.has(e.adjudication_status)).length;
  const unresolved = ex.filter((e) => e.adjudication_status === 'unresolved_after_research').length;
  const missingAnswer = ex.filter(
    (e) => e.final_answer?.option_id == null && !DOCUMENTED_DEFECTIVE.has(e.adjudication_status),
  ).length;
  const provisional = ex.filter((e) => e.adjudication_status === 'provisional').length;
  const answerable = ex.length - documentedDefective;
  const trustedCovered = officialMatched + derivedConfirmed;
  const g1 = {
    status: statusFromFindings({
      fail:
        ex.length === 0 ||
        missingAnswer > 0 ||
        provisional > 0 ||
        derivedNeedsReview > 0 ||
        unresolved > 0 ||
        trustedCovered < answerable,
    }),
    metrics: {
      questions: ex.length,
      official_matched: officialMatched,
      official_matched_share_pct: pct(officialMatched, ex.length),
      derived_verified: derivedVerified,
      derived_verified_expert_confirmed: derivedConfirmed,
      derived_needs_review: derivedNeedsReview,
      documented_defective: documentedDefective,
      unresolved,
      provisional,
      missing_answer: missingAnswer,
      trusted_answerable_coverage_pct: pct(trustedCovered, answerable),
    },
  };

  // G2: topic mapping
  const lowConfidence = qt.filter((r) => r.assignment_confidence < THRESHOLDS.low_confidence_threshold).length;
  const fallback = qt.filter((r) => r.assignment_method === 'course_default_fallback').length;
  const lowConfidenceShare = qt.length ? lowConfidence / qt.length : 1;
  const maxTopicShare = Math.max(...course.topics.map((t) => (qt.length ? t.question_count / qt.length : 0)), 0);
  const smallTopics = course.topics.filter((t) => t.question_count < THRESHOLDS.small_topic_min_questions_warn).length;
  const g2 = {
    status: statusFromFindings({
      fail: qt.length === 0 || lowConfidenceShare > THRESHOLDS.low_confidence_share_fail || fallback > 0 || maxTopicShare > THRESHOLDS.max_topic_share_fail,
      warn: smallTopics > 0,
    }),
    metrics: {
      topics: course.topics.length,
      low_confidence: lowConfidence,
      low_confidence_share_pct: pct(lowConfidence, qt.length),
      fallback_rows: fallback,
      max_topic_share_pct: +(maxTopicShare * 100).toFixed(1),
      small_topics: smallTopics,
    },
  };

  // G3: explanation quality
  const template = ex.filter((e) => gapIds.has(e.question_id) || narrativeOf(e).includes(TEMPLATE_MARKER)).length;
  const contentCaveat = ex.filter((e) => CONTENT_CAVEAT.test(narrativeOf(e))).length;
  const badRationaleShape = ex.filter((e) => !Array.isArray(e.option_rationales) || e.option_rationales.length !== 4
    || e.option_rationales.filter((r) => r.classification === 'supported').length !== 1).length;
  const g3 = {
    status: statusFromFindings({
      fail: ex.length === 0 || template > 0 || contentCaveat > 0 || badRationaleShape > 0 || missingAnswer > 0,
      warn: provisional > 0,
    }),
    metrics: {
      explanations: ex.length,
      template_or_source_gap: template,
      content_ambiguity_caveat: contentCaveat,
      bad_rationale_shape: badRationaleShape,
      official_matched: officialMatched,
    },
  };

  // G4: flashcards
  const verifiedCards = cards.filter((c) => c.verified === true).length;
  const autoCards = cards.filter((c) => c.origin === 'topic_metadata_auto_generated').length;
  const missingDifficulty = cards.filter((c) => !('difficulty' in c)).length;
  const missingLessonLevel = cards.filter((c) => !('lesson_level' in c)).length;
  const autoShare = cards.length ? autoCards / cards.length : 0;
  const g4 = {
    status: statusFromFindings({
      fail: cards.length === 0 || verifiedCards < cards.length || missingDifficulty > 0 || missingLessonLevel > 0 || autoShare > THRESHOLDS.auto_generated_cards_share_fail,
      warn: cards.length < course.topics.length * 3,
    }),
    metrics: {
      cards: cards.length,
      verified: verifiedCards,
      auto_generated: autoCards,
      auto_generated_share_pct: pct(autoCards, cards.length),
      missing_difficulty: missingDifficulty,
      missing_lesson_level: missingLessonLevel,
    },
  };

  // G5: stories
  const draftStories = courseStories.filter((s) => s.review_status !== 'APPROVED').length;
  const rightsPendingStories = courseStories.filter((s) => s.rights_status === 'pending_review').length;
  const emptyCharacterStories = courseStories.filter((s) => s.scenes?.every((sc) => !sc.characters || sc.characters.length === 0)).length;
  const g5 = {
    status: statusFromFindings({
      fail: courseStories.length === 0 || draftStories > 0 || rightsPendingStories > 0 || emptyCharacterStories > 0,
      warn: false,
    }),
    metrics: {
      stories: courseStories.length,
      draft_or_not_approved: draftStories,
      rights_pending: rightsPendingStories,
      all_scenes_without_characters: emptyCharacterStories,
    },
  };

  // G6: release rights and human review
  const allRecords = [...occ, ...ex, ...cards, ...courseStories];
  const rightsPending = allRecords.filter((r) => r.rights_status === 'pending_review').length;
  const reviewRequired = allRecords.filter((r) => r.review_required === true || r.review?.status === 'pending').length;
  const g6 = {
    status: statusFromFindings({ fail: rightsPending > 0 || reviewRequired > 0 }),
    metrics: {
      records_checked: allRecords.length,
      rights_pending: rightsPending,
      review_required_or_pending: reviewRequired,
    },
  };

  const gates = {
    G0_source_identity: g0,
    G1_answer_key: g1,
    G2_topic_mapping: g2,
    G3_explanation_quality: g3,
    G4_flashcards: g4,
    G5_stories: g5,
    G6_release_rights: g6,
  };
  const failedGates = Object.entries(gates).filter(([, g]) => g.status === 'fail').map(([id]) => id);
  const firstFail = failedGates[0] ?? null;
  return {
    course_id: course.course_id,
    section_id: course.section_id,
    title: course.title,
    funnel_status: firstFail ? 'blocked' : 'ready',
    first_blocking_gate: firstFail,
    failed_gates: failedGates,
    next_action: firstFail ? NEXT_ACTION[firstFail] : { code: 'READY_FOR_RELEASE', owner: 'owner', instruction: 'همهٔ دروازه‌ها سبز است؛ فقط انتشار نسخهٔ تأییدشده انجام شود.' },
    gates,
  };
});

const byStage = countBy(courses.filter((c) => c.first_blocking_gate), (c) => c.first_blocking_gate);
const gateFailCounts = {};
for (const gateId of Object.keys(NEXT_ACTION)) {
  gateFailCounts[gateId] = courses.filter((c) => c.gates[gateId].status === 'fail').length;
}
const report = {
  schema_version: 1,
  generated_by: 'scripts/audit/lesson-funnel.mjs',
  staging: stageDir,
  policy: 'پیش‌فرض‌ها آستانه‌های آغازین و قابل تنظیم‌اند؛ این ابزار فقط تشخیص می‌دهد و هیچ داده‌ای را تغییر نمی‌دهد یا تأیید نمی‌کند.',
  thresholds: THRESHOLDS,
  gate_order: Object.keys(NEXT_ACTION),
  summary: {
    courses: courses.length,
    ready_courses: courses.filter((c) => c.funnel_status === 'ready').length,
    blocked_courses: courses.filter((c) => c.funnel_status === 'blocked').length,
    first_blocking_gate_counts: byStage,
    gate_fail_counts: gateFailCounts,
    sample_course: 'course.marketing',
  },
  courses,
};
fs.mkdirSync(path.dirname(values.out), { recursive: true });
fs.writeFileSync(values.out, `${JSON.stringify(report, null, 2)}\n`);
console.log(`Wrote ${values.out}`);
console.log(JSON.stringify(report.summary, null, 2));
for (const c of courses) {
  console.log(`${c.section_id.padEnd(24)} ${c.funnel_status.padEnd(8)} ${String(c.first_blocking_gate ?? 'READY').padEnd(22)} failed=${c.failed_gates.length}`);
}
