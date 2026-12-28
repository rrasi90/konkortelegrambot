#!/usr/bin/env node
/**
 * build-lesson-id-cards.mjs
 *
 * تولید «شناسنامه درس» (Lesson Profile / ID Card) از خروجی‌های واقعی پایپ‌لاین
 * در `content/exam-import-staging/all-courses-20261224/` و
 * `content/audit/lesson-funnel-status.json`.
 *
 * هدف: به‌جای اینکه ایجنت در هر نوبت همهٔ فایل‌های چندمگابایتی یک درس را بخواند،
 * ابتدا شناسنامهٔ فشردهٔ آن درس (`content/lesson-profiles/cards/<section_id>.md`)
 * و نمایهٔ کلی (`content/lesson-profiles/INDEX_FA.md`) را بخواند.
 *
 * یادداشت‌های دستی/تاریخی و مشکلات شناخته‌شدهٔ هر درس در
 * `content/lesson-profiles/notes/<section_id>.json` نگهداری می‌شوند و در
 * بازتولید شناسنامه حفظ می‌شوند.
 *
 * هیچ فایل قفل‌شدهٔ AEL Pack، دادهٔ گردشگری ۲۱۷۰ یا کلید رسمی دست‌کاری نمی‌شود.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CHECK_MODE = process.argv.includes('--check');

const STAGING_ROOT = path.join(ROOT, 'content', 'exam-import-staging', 'all-courses-20261224');
const TOURISM_ROOT = path.join(ROOT, 'content', 'exam-import-staging', 'phd-tourism-2170-20261220');
const FUNNEL_PATH = path.join(ROOT, 'content', 'audit', 'lesson-funnel-status.json');

// قرارداد ثابت پروفایل‌ها برای فاز ۱ اتصال پروفایل درس به پایپ‌لاین.
// دادهٔ staging را تغییر نمی‌دهد و فقط رجیستری را برای ممیزی پوشش کامل می‌کند.
const PROFILE_CONTRACT = {
  english: { program_scope: 'master', catalog_subject_ids: ['english'] },
  islamic: { program_scope: 'master', catalog_subject_ids: ['islamic'] },
  math_stats: { program_scope: 'master', catalog_subject_ids: ['math_stats'] },
  management_theories: { program_scope: 'master', catalog_subject_ids: ['management_theories'] },
  economics: { program_scope: 'master', catalog_subject_ids: ['economics'] },
  public_finance: { program_scope: 'master', catalog_subject_ids: ['financial_management'] },
  human_resources: { program_scope: 'master', catalog_subject_ids: ['management_theories'] },
  operations_research: { program_scope: 'master', catalog_subject_ids: ['or_production'] },
  financial_management: { program_scope: 'master', catalog_subject_ids: ['financial_management'] },
  production: { program_scope: 'master', catalog_subject_ids: ['or_production'] },
  marketing: { program_scope: 'master', catalog_subject_ids: ['marketing'] },
  investment_risk: { program_scope: 'master', catalog_subject_ids: ['financial_management'] },
  entrepreneurship: { program_scope: 'master', catalog_subject_ids: [] },
  accounting: { program_scope: 'master', catalog_subject_ids: ['financial_management'] },
  transportation: { program_scope: 'master', catalog_subject_ids: [] },
  business_transportation: { program_scope: 'master', catalog_subject_ids: [] },
  phd_specialized: { program_scope: 'doctorate', catalog_subject_ids: ['research_methodology'] },
  publishing: {
    program_scope: 'master',
    catalog_subject_ids: [],
    status: 'excluded_with_reason',
    exclusion_reason: 'خارج از گرایش اصلی مدیریت ارشد است و تا فعال‌شدن رشتهٔ نشر پروفایل فعال ندارد.',
  },
  governmental_accounting: {
    program_scope: 'master',
    catalog_subject_ids: [],
    status: 'needs_owner_decision',
    exclusion_reason: 'تا تکمیل کلید رسمی و تصمیم مالک دربارهٔ نمایش در بخش حسابداری در انتظار تصمیم است.',
  },
  phd_aptitude: { program_scope: 'doctorate', catalog_subject_ids: [] },
};

const TOURISM_CONTRACT = {
  tourism_research_methods: { catalog_subject_ids: ['math_stats', 'research_methodology'] },
  tourism_policy: { catalog_subject_ids: ['tourism_policy'] },
  tourism_planning_management: { catalog_subject_ids: ['tourism_planning_management'] },
};
const OUT_ROOT = path.join(ROOT, 'content', 'lesson-profiles');
const CARDS_DIR = path.join(OUT_ROOT, 'cards');
const NOTES_DIR = path.join(OUT_ROOT, 'notes');
const REGISTRY_PATH = path.join(OUT_ROOT, 'lesson-profiles.json');
const INDEX_MD_PATH = path.join(OUT_ROOT, 'INDEX_FA.md');

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const toFa = (value) => String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function readJsonl(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8');
  const rows = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    rows.push(JSON.parse(trimmed));
  }
  return rows;
}

function normalizeText(text) {
  return text.replace(/\r\n/g, '\n');
}

function writeOrCheck(filePath, content, diffs) {
  const normalized = normalizeText(content);
  if (CHECK_MODE) {
    if (!fs.existsSync(filePath)) {
      diffs.push(`MISSING: ${path.relative(ROOT, filePath)}`);
      return;
    }
    const existing = normalizeText(fs.readFileSync(filePath, 'utf8'));
    if (existing !== normalized) {
      diffs.push(`DRIFT: ${path.relative(ROOT, filePath)}`);
    }
    return;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, normalized, 'utf8');
}

function courseKey(value) {
  if (!value) return 'unknown';
  return String(value).replace(/^course\./, '');
}

function loadNotes(sectionId) {
  const notePath = path.join(NOTES_DIR, `${sectionId}.json`);
  if (!fs.existsSync(notePath)) {
    return {
      known_issues: [],
      changelog: [],
      owner_notes: '',
    };
  }
  const parsed = readJson(notePath);
  return {
    known_issues: Array.isArray(parsed.known_issues) ? parsed.known_issues : [],
    changelog: Array.isArray(parsed.changelog) ? parsed.changelog : [],
    owner_notes: typeof parsed.owner_notes === 'string' ? parsed.owner_notes : '',
  };
}

function statusFa(status) {
  if (status === 'ready') return 'آماده';
  if (status === 'pass') return 'قبول';
  if (status === 'warn') return 'هشدار';
  if (status === 'fail') return 'مسدود';
  if (status === 'blocked') return 'مسدود';
  return String(status ?? 'نامشخص');
}

function profileStatusFa(status) {
  if (status === 'active') return 'فعال';
  if (status === 'excluded_with_reason') return 'کنارگذاشته با دلیل';
  if (status === 'needs_owner_decision') return 'نیازمند تصمیم مالک';
  return String(status ?? 'نامشخص');
}

function gateLabelFa(gate) {
  const map = {
    G0_source_identity: 'هویت منبع',
    G1_answer_key: 'کلید پاسخ',
    G2_topic_mapping: 'نگاشت مبحث',
    G3_explanation_quality: 'کیفیت توضیح',
    G4_flashcards: 'فلش‌کارت',
    G5_stories: 'داستان علمی',
    G6_release_rights: 'حقوق انتشار',
  };
  return map[gate] ?? String(gate);
}

function buildStats() {
  const pipelineStatus = readJson(path.join(STAGING_ROOT, 'pipeline-status.json'));
  const funnel = readJson(FUNNEL_PATH);
  const taxonomy = readJson(path.join(STAGING_ROOT, 'stage1', 'taxonomy.json'));
  const occurrences = readJsonl(path.join(STAGING_ROOT, 'stage1', 'occurrences.jsonl'));
  const flashcards = readJsonl(path.join(STAGING_ROOT, 'stage1', 'flashcards.jsonl'));
  const questionTopics = readJsonl(path.join(STAGING_ROOT, 'stage1', 'question-topics.jsonl'));
  const explanations = readJsonl(path.join(STAGING_ROOT, 'stage2', 'explanations.jsonl'));
  const stories = readJsonl(path.join(STAGING_ROOT, 'stage3', 'stories.jsonl'));

  const escRaw = readJson(path.join(STAGING_ROOT, 'stage2', 'escalations.json'));
  const escalations = Array.isArray(escRaw) ? escRaw : (escRaw.items ?? escRaw.escalations ?? []);

  const occByCourse = new Map();
  const qToCourse = new Map();
  for (const row of occurrences) {
    const cid = row.course_id || courseKey(row.section_id);
    const key = courseKey(cid);
    occByCourse.set(key, (occByCourse.get(key) || 0) + 1);
    const qid = row.canonical_question_id || row.question_id;
    if (qid) qToCourse.set(qid, key);
  }

  const topicsByCourse = new Map();
  const courseList = Array.isArray(taxonomy.courses) ? taxonomy.courses : [];
  for (const c of courseList) {
    const key = courseKey(c.course_id || c.section_id);
    const count = Array.isArray(c.topics) ? c.topics.length : 0;
    topicsByCourse.set(key, count);
  }

  const lowConfByCourse = new Map();
  for (const qt of questionTopics) {
    const key = courseKey(qt.course_id || qToCourse.get(qt.question_id));
    if (typeof qt.confidence === 'number' && qt.confidence < 0.7) {
      lowConfByCourse.set(key, (lowConfByCourse.get(key) || 0) + 1);
    }
  }

  const cardsByCourse = new Map();
  for (const card of flashcards) {
    const key = courseKey(card.course_id || card.section_id);
    cardsByCourse.set(key, (cardsByCourse.get(key) || 0) + 1);
  }

  const expByCourse = new Map();
  for (const exp of explanations) {
    const key = courseKey(exp.course_id || qToCourse.get(exp.question_id));
    if (!expByCourse.has(key)) {
      expByCourse.set(key, {
        total: 0,
        official: 0,
        provisional: 0,
        derived_verified: 0,
        derived_needs_review: 0,
        no_correct_option: 0,
        multi_answer: 0,
        unresolved: 0,
        other: 0,
      });
    }
    const bucket = expByCourse.get(key);
    bucket.total += 1;
    const rawStatus = exp.adjudication_status || exp.key_status || exp.status || 'other';
    const st = rawStatus === 'unresolved_after_research' ? 'unresolved' : rawStatus;
    if (Object.prototype.hasOwnProperty.call(bucket, st)) bucket[st] += 1;
    else bucket.other += 1;
  }

  const escByCourse = new Map();
  for (const esc of escalations) {
    const key = courseKey(esc.course_id || qToCourse.get(esc.question_id));
    escByCourse.set(key, (escByCourse.get(key) || 0) + 1);
  }

  const storiesByCourse = new Map();
  for (const st of stories) {
    const key = courseKey(st.course_id || st.section_id);
    storiesByCourse.set(key, (storiesByCourse.get(key) || 0) + 1);
  }

  const funnelCourses = Array.isArray(funnel.courses) ? funnel.courses : [];
  const profiles = funnelCourses.map((fc) => {
    const sectionId = fc.section_id || courseKey(fc.course_id);
    const key = courseKey(fc.course_id || sectionId);
    const exp = expByCourse.get(key) || {
      total: 0,
      official: 0,
      provisional: 0,
      derived_verified: 0,
      derived_needs_review: 0,
      no_correct_option: 0,
      multi_answer: 0,
      unresolved: 0,
      other: 0,
    };
    const notes = loadNotes(sectionId);
    const gateSummary = {};
    for (const [gKey, gVal] of Object.entries(fc.gates || {})) {
      gateSummary[gKey] = gVal.status;
    }
    const contract = PROFILE_CONTRACT[sectionId] || { program_scope: 'master', catalog_subject_ids: [] };

    return {
      profile_id: sectionId,
      runtime_section_id: sectionId,
      pipeline_course_ids: [fc.course_id],
      course_id: fc.course_id,
      section_id: sectionId,
      title_fa: fc.title,
      program_scope: contract.program_scope,
      catalog_subject_ids: contract.catalog_subject_ids,
      status: contract.status || 'active',
      exclusion_reason: contract.exclusion_reason || null,
      staging_source: 'all-courses-20261224',
      funnel_status: fc.funnel_status,
      first_blocking_gate: fc.first_blocking_gate,
      failed_gates: fc.failed_gates || [],
      gates: gateSummary,
      next_action: fc.next_action || null,
      counts: {
        occurrences: occByCourse.get(key) || 0,
        topics: topicsByCourse.get(key) || 0,
        low_confidence_mappings: lowConfByCourse.get(key) || 0,
        flashcards: cardsByCourse.get(key) || 0,
        explanations_total: exp.total,
        explanations_official: exp.official,
        explanations_provisional: exp.provisional,
        explanations_derived_verified: exp.derived_verified,
        explanations_derived_needs_review: exp.derived_needs_review,
        explanations_no_correct_option: exp.no_correct_option,
        explanations_multi_answer: exp.multi_answer,
        explanations_unresolved: exp.unresolved,
        explanations_other: exp.other,
        escalations: escByCourse.get(key) || 0,
        stories: storiesByCourse.get(key) || 0,
        audio_metadata: 0,
      },
      known_issues_count: notes.known_issues.length,
      changelog_count: notes.changelog.length,
      notes_path: `content/lesson-profiles/notes/${sectionId}.json`,
      card_path: `content/lesson-profiles/cards/${sectionId}.md`,
    };
  });

  profiles.sort((a, b) => b.counts.occurrences - a.counts.occurrences || a.section_id.localeCompare(b.section_id));

  return {
    staging_version: pipelineStatus.staging_version || 'all-courses-20261224',
    source_generated_at: pipelineStatus.generated_at || '',
    profiles,
  };
}

function buildTourismProfiles() {
  const taxonomy = readJson(path.join(TOURISM_ROOT, 'stage1', 'taxonomy.json'));
  const occurrences = readJsonl(path.join(TOURISM_ROOT, 'stage1', 'occurrences.jsonl'));
  const flashcards = readJsonl(path.join(TOURISM_ROOT, 'stage1', 'flashcards.jsonl'));
  const questionTopics = readJsonl(path.join(TOURISM_ROOT, 'stage1', 'question-topics.jsonl'));
  const explanations = readJsonl(path.join(TOURISM_ROOT, 'stage2', 'explanations.jsonl'));
  const stories = readJsonl(path.join(TOURISM_ROOT, 'stage3', 'stories.jsonl'));
  const escRaw = readJson(path.join(TOURISM_ROOT, 'stage2', 'escalations.json'));
  const escalations = Array.isArray(escRaw) ? escRaw : (escRaw.items ?? escRaw.escalations ?? []);

  const qToCourse = new Map();
  const occByCourse = new Map();
  for (const row of occurrences) {
    const key = courseKey(row.course_id);
    occByCourse.set(key, (occByCourse.get(key) || 0) + 1);
    const qid = row.canonical_question_id || row.question_id;
    if (qid) qToCourse.set(qid, key);
  }
  const cardsByCourse = new Map();
  for (const card of flashcards) {
    const key = courseKey(card.course_id);
    cardsByCourse.set(key, (cardsByCourse.get(key) || 0) + 1);
  }
  const lowConfByCourse = new Map();
  for (const qt of questionTopics) {
    const key = courseKey(qt.course_id || qToCourse.get(qt.question_id));
    if (typeof qt.confidence === 'number' && qt.confidence < 0.7) {
      lowConfByCourse.set(key, (lowConfByCourse.get(key) || 0) + 1);
    }
  }
  const expByCourse = new Map();
  for (const exp of explanations) {
    const key = courseKey(exp.course_id || qToCourse.get(exp.question_id));
    if (!expByCourse.has(key)) {
      expByCourse.set(key, {
        total: 0,
        official: 0,
        provisional: 0,
        derived_verified: 0,
        derived_needs_review: 0,
        no_correct_option: 0,
        multi_answer: 0,
        unresolved: 0,
        other: 0,
      });
    }
    const bucket = expByCourse.get(key);
    bucket.total += 1;
    const rawStatus = exp.adjudication_status || exp.key_status || exp.status || 'other';
    const st = rawStatus === 'unresolved_after_research' ? 'unresolved' : rawStatus;
    if (Object.prototype.hasOwnProperty.call(bucket, st)) bucket[st] += 1;
    else bucket.other += 1;
  }
  const escByCourse = new Map();
  for (const esc of escalations) {
    const key = courseKey(esc.course_id || qToCourse.get(esc.question_id));
    escByCourse.set(key, (escByCourse.get(key) || 0) + 1);
  }
  const storiesByCourse = new Map();
  for (const st of stories) {
    const key = courseKey(st.course_id || st.section_id);
    storiesByCourse.set(key, (storiesByCourse.get(key) || 0) + 1);
  }

  const courses = Array.isArray(taxonomy.courses) ? taxonomy.courses : [];
  return courses.map((course) => {
    const sectionId = course.section_id || courseKey(course.course_id);
    const key = courseKey(course.course_id);
    const exp = expByCourse.get(key) || {
      total: 0,
      official: 0,
      provisional: 0,
      derived_verified: 0,
      derived_needs_review: 0,
      no_correct_option: 0,
      multi_answer: 0,
      unresolved: 0,
      other: 0,
    };
    const contract = TOURISM_CONTRACT[sectionId] || { catalog_subject_ids: [] };
    return {
      profile_id: sectionId,
      runtime_section_id: sectionId,
      pipeline_course_ids: [course.course_id],
      course_id: course.course_id,
      section_id: sectionId,
      title_fa: course.title,
      program_scope: 'tourism',
      catalog_subject_ids: contract.catalog_subject_ids,
      status: 'active',
      exclusion_reason: null,
      staging_source: 'phd-tourism-2170-20261220',
      funnel_status: 'blocked',
      first_blocking_gate: 'G1_answer_key',
      failed_gates: ['G1_answer_key'],
      gates: { G1_answer_key: 'fail' },
      next_action: null,
      counts: {
        occurrences: occByCourse.get(key) || 0,
        topics: Array.isArray(course.topics) ? course.topics.length : 0,
        low_confidence_mappings: lowConfByCourse.get(key) || 0,
        flashcards: cardsByCourse.get(key) || 0,
        explanations_total: exp.total,
        explanations_official: exp.official,
        explanations_provisional: exp.provisional,
        explanations_derived_verified: exp.derived_verified,
        explanations_derived_needs_review: exp.derived_needs_review,
        explanations_no_correct_option: exp.no_correct_option,
        explanations_multi_answer: exp.multi_answer,
        explanations_unresolved: exp.unresolved,
        explanations_other: exp.other,
        escalations: escByCourse.get(key) || 0,
        stories: storiesByCourse.get(key) || 0,
        audio_metadata: 0,
      },
      known_issues_count: 0,
      changelog_count: 0,
      notes_path: `content/lesson-profiles/notes/${sectionId}.json`,
      card_path: `content/lesson-profiles/cards/${sectionId}.md`,
    };
  });
}

function renderCardMarkdown(profile, notes) {
  const c = profile.counts;
  const lines = [
    `# شناسنامه درس: ${profile.title_fa}`,
    '',
    `شناسه درس در پایپ‌لاین: \`${profile.course_id}\` | شناسه بخش: \`${profile.section_id}\``,
    '',
    `وضعیت پروفایل: **${profileStatusFa(profile.status)}** (\`${profile.status}\`) | دامنه برنامه: \`${profile.program_scope}\``,
    ...(profile.exclusion_reason ? ['', `دلیل استثنا: ${profile.exclusion_reason}`] : []),
    '',
    `وضعیت قیف: **${statusFa(profile.funnel_status)}** | نخستین گلوگاه: **${gateLabelFa(profile.first_blocking_gate)}** (\`${profile.first_blocking_gate}\`)`,
    '',
    'این شناسنامه برای مطالعه سریع ایجنت ساخته شده است. پیش از خواندن فایل‌های حجیم مراحل ۱ تا ۴، همین کارت را بخوانید.',
    '',
    '## آمار دقیق پایپ‌لاین',
    '',
    '| شاخص | مقدار |',
    '|---|---:|',
    `| رخداد سؤال (مرحله ۱) | ${toFa(c.occurrences)} |`,
    `| مبحث تاکسونومی (مرحله ۱) | ${toFa(c.topics)} |`,
    `| نگاشت موضوعی با اطمینان کمتر از ۰٫۷۰ | ${toFa(c.low_confidence_mappings)} |`,
    `| فلش‌کارت staging (مرحله ۱) | ${toFa(c.flashcards)} |`,
    `| توضیح علمی کل (مرحله ۲) | ${toFa(c.explanations_total)} |`,
    `| کلید رسمی تطبیق‌یافته | ${toFa(c.explanations_official)} |`,
    `| پاسخ موقت بدون تطبیق رسمی | ${toFa(c.explanations_provisional)} |`,
    `| کلید استنتاجی تأییدشده | ${toFa(c.explanations_derived_verified)} |`,
    `| کلید استنتاجی نیازمند بازبینی | ${toFa(c.explanations_derived_needs_review)} |`,
    `| سؤال بدون گزینهٔ درست | ${toFa(c.explanations_no_correct_option)} |`,
    `| سؤال چندپاسخه | ${toFa(c.explanations_multi_answer)} |`,
    `| سؤال حل‌نشده | ${toFa(c.explanations_unresolved)} |`,
    `| توضیح با وضعیت دیگر | ${toFa(c.explanations_other ?? 0)} |`,
    `| ارجاع باز (مرحله ۲) | ${toFa(c.escalations)} |`,
    `| داستان علمی (مرحله ۳) | ${toFa(c.stories)} |`,
    `| خروجی صوتی تأییدشده (مرحله ۴) | ${toFa(c.audio_metadata)} |`,
    '',
    '## وضعیت دروازه‌های کنترل کیفیت',
    '',
    '| دروازه | وضعیت |',
    '|---|---|',
  ];

  for (const [gKey, gStatus] of Object.entries(profile.gates)) {
    lines.push(`| ${gateLabelFa(gKey)} (\`${gKey}\`) | ${statusFa(gStatus)} |`);
  }

  lines.push('');
  lines.push('## اقدام بعدی');
  lines.push('');
  if (profile.next_action) {
    lines.push(`مسئول پیشنهادی: \`${profile.next_action.owner}\` | کد اقدام: \`${profile.next_action.code}\``);
    lines.push('');
    lines.push(profile.next_action.instruction);
  } else {
    lines.push('اقدام بعدی برای این درس هنوز ثبت نشده است.');
  }

  lines.push('');
  lines.push('## مشکلات شناخته‌شده');
  lines.push('');
  if (notes.known_issues.length === 0) {
    lines.push('هیچ مشکل دستی جداگانه‌ای در فایل یادداشت این درس ثبت نشده است.');
  } else {
    for (const issue of notes.known_issues) {
      lines.push(`- ${issue}`);
    }
  }

  lines.push('');
  lines.push('## تاریخچه کارهای انجام‌شده');
  lines.push('');
  if (notes.changelog.length === 0) {
    lines.push('هنوز یادداشتی برای تغییرات دستی این درس ثبت نشده است.');
  } else {
    for (const entry of notes.changelog) {
      lines.push(`- ${entry}`);
    }
  }

  if (notes.owner_notes) {
    lines.push('');
    lines.push('## یادداشت مالک');
    lines.push('');
    lines.push(notes.owner_notes);
  }

  lines.push('');
  lines.push('## مسیرهای مرجع برای کار روی این درس');
  lines.push('');
  lines.push('- فایل یادداشت و تاریخچه: `' + profile.notes_path + '`');
  if (profile.staging_source === 'phd-tourism-2170-20261220') {
    lines.push('- خروجی staging گردشگری: `content/exam-import-staging/phd-tourism-2170-20261220/`');
  } else {
    lines.push('- خروجی staging همه دوره‌ها: `content/exam-import-staging/all-courses-20261224/`');
  }
  lines.push('- گزارش قیف درس‌ها: `content/audit/lesson-funnel-status.json`');
  lines.push('- دستور بازتولید شناسنامه‌ها: `npm run build:lesson-profiles`');
  lines.push('');
  return lines.join('\n');
}

function renderIndexMarkdown(stats) {
  const totalOcc = stats.profiles.reduce((s, p) => s + p.counts.occurrences, 0);
  const totalCards = stats.profiles.reduce((s, p) => s + p.counts.flashcards, 0);
  const totalStories = stats.profiles.reduce((s, p) => s + p.counts.stories, 0);
  const totalOfficial = stats.profiles.reduce((s, p) => s + p.counts.explanations_official, 0);
  const totalProvisional = stats.profiles.reduce((s, p) => s + p.counts.explanations_provisional, 0);
  const totalEsc = stats.profiles.reduce((s, p) => s + p.counts.escalations, 0);

  const lines = [
    '# نمایه شناسنامه‌های درس',
    '',
    'این پوشه برای هر درس یک شناسنامهٔ کوتاه و قابل اتکا نگه می‌دارد تا ایجنت پیش از خواندن فایل‌های سنگین، وضعیت دقیق درس را در یک نگاه ببیند.',
    '',
    `مجموع درس‌ها: **${toFa(stats.profiles.length)}** | رخداد سؤال: **${toFa(totalOcc)}** | رسمی: **${toFa(totalOfficial)}** | موقت: **${toFa(totalProvisional)}** | فلش‌کارت: **${toFa(totalCards)}** | داستان: **${toFa(totalStories)}** | ارجاع: **${toFa(totalEsc)}**`,
    '',
    'مرتب‌شده بر پایهٔ بیشترین تعداد رخداد سؤال:',
    '',
    '| درس | شناسه | وضعیت پروفایل | رخداد | مبحث | رسمی | موقت | کارت | داستان | ارجاع | گلوگاه | شناسنامه |',
    '|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|---|',
  ];

  for (const p of stats.profiles) {
    const c = p.counts;
    lines.push(
      `| ${p.title_fa} | \`${p.section_id}\` | ${profileStatusFa(p.status)} | ${toFa(c.occurrences)} | ${toFa(c.topics)} | ${toFa(c.explanations_official)} | ${toFa(c.explanations_provisional)} | ${toFa(c.flashcards)} | ${toFa(c.stories)} | ${toFa(c.escalations)} | ${gateLabelFa(p.first_blocking_gate)} | [باز کردن](cards/${p.section_id}.md) |`,
    );
  }

  lines.push('');
  lines.push('## روش به‌روزرسانی پس از هر کار روی یک درس');
  lines.push('');
  lines.push('۱. اگر مشکل تازه یا اقدام انجام‌شده‌ای دارید، آن را در `content/lesson-profiles/notes/<section_id>.json` ثبت کنید.');
  lines.push('۲. دستور `npm run build:lesson-profiles` را اجرا کنید تا نمایه و کارت‌ها از دادهٔ واقعی بازتولید شوند.');
  lines.push('۳. در بررسی‌های خودکار از دستور `npm run check:lesson-profiles` استفاده کنید.');
  lines.push('');
  return lines.join('\n');
}

function round1(value) {
  return Math.round(value * 10) / 10;
}

function pct(part, total) {
  if (!total || total <= 0) return 0;
  return round1((part / total) * 100);
}

function loadLevelEvidenceByCourse() {
  const evidencePath = path.join(ROOT, 'content', 'lesson-profiles', 'lesson-level-evidence.jsonl');
  const rows = readJsonl(evidencePath);
  const byCourse = new Map();
  for (const row of rows) {
    const key = courseKey(row.course_id);
    if (!byCourse.has(key)) {
      byCourse.set(key, { total: 0, approved: 0, pending_review: 0, rejected: 0 });
    }
    const bucket = byCourse.get(key);
    bucket.total += 1;
    if (row.review_status === 'approved') bucket.approved += 1;
    else if (row.review_status === 'pending_review') bucket.pending_review += 1;
    else if (row.review_status === 'rejected') bucket.rejected += 1;
  }
  return byCourse;
}

const UMBRELLA_SECTIONS = new Set(['phd_specialized']);

function enrichProfiles(profiles) {
  const evidenceByCourse = loadLevelEvidenceByCourse();
  return profiles.map((p) => {
    const c = p.counts;
    const key = courseKey(p.course_id || p.section_id);
    const ev = evidenceByCourse.get(key) || { total: 0, approved: 0, pending_review: 0, rejected: 0 };
    return {
      ...p,
      quality_ratios: {
        explanation_coverage_pct: pct(c.explanations_total, c.occurrences),
        official_key_share_pct: pct(c.explanations_official, c.occurrences),
        provisional_key_share_pct: pct(c.explanations_provisional, c.occurrences),
        low_confidence_mapping_pct: pct(c.low_confidence_mappings, c.occurrences),
        flashcards_per_topic: c.topics > 0 ? round1(c.flashcards / c.topics) : 0,
      },
      level_evidence: ev,
      audio_rights: {
        rights_status: c.audio_metadata > 0 ? 'conditional' : 'not_started',
        audio_metadata_count: c.audio_metadata,
        reason_code: c.audio_metadata > 0 ? 'rights_audit_required' : 'no_audio_generated_yet',
      },
      curriculum_meta: {
        is_umbrella_course: UMBRELLA_SECTIONS.has(p.section_id),
      },
      governance: {
        last_audited_at: null,
        content_version: null,
        owner_approval_ref: null,
        sme_reviewer: null,
        lifecycle_stage: p.status,
      },
    };
  });
}

function main() {
  const stats = buildStats();
  stats.profiles.push(...buildTourismProfiles());
  stats.profiles.sort(
    (a, b) => b.counts.occurrences - a.counts.occurrences || a.section_id.localeCompare(b.section_id),
  );
  stats.profiles = enrichProfiles(stats.profiles);
  const diffs = [];

  const registry = {
    schema_version: 'ael.lesson-profiles.v2',
    generated_by: 'scripts/audit/build-lesson-id-cards.mjs',
    staging_version: stats.staging_version,
    source_generated_at: stats.source_generated_at,
    total_profiles: stats.profiles.length,
    profiles: stats.profiles,
  };

  writeOrCheck(REGISTRY_PATH, `${JSON.stringify(registry, null, 2)}\n`, diffs);
  writeOrCheck(INDEX_MD_PATH, renderIndexMarkdown(stats), diffs);

  for (const profile of stats.profiles) {
    const notes = loadNotes(profile.section_id);
    const cardPath = path.join(CARDS_DIR, `${profile.section_id}.md`);
    writeOrCheck(cardPath, renderCardMarkdown(profile, notes), diffs);
  }

  if (CHECK_MODE) {
    if (diffs.length > 0) {
      console.error(`FAIL lesson-profiles check: ${diffs.length} difference(s) found.`);
      for (const d of diffs.slice(0, 20)) console.error('  ' + d);
      process.exitCode = 1;
      return;
    }
    console.log(`OK lesson-profiles check: ${stats.profiles.length} profiles and cards are up to date.`);
    return;
  }

  console.log(`OK build-lesson-profiles: ${stats.profiles.length} profiles written to content/lesson-profiles/`);
}

main();
