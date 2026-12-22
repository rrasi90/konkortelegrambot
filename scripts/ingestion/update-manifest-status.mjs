#!/usr/bin/env node
/**
 * به‌روزرسانی وضعیت ingest/validation در manifest بر اساس خروجی واقعی پایپ‌لاین.
 * اجرا: node scripts/ingestion/update-manifest-status.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import {
  abs, MANIFEST_PATH, readJson, stableStringify,
} from './exam-consolidation-common.mjs';

const DOCX_STATUS = {
  canonical: ['ingested_verified', 'validated_source_manifest', 'سند Word رسمی/تأییدشده در docx-manifest و مبنای ردیابی سؤال‌ها'],
  variant: ['ingested_unverified', 'needs_review', 'نسخهٔ variant؛ تفاوت با نسخهٔ canonical باید بازبینی شود'],
  incomplete: ['ingested_unverified', 'needs_human_review', 'سند ناقص است؛ داده ناقص به‌عنوان کامل ثبت نشد'],
  identity_conflict: ['ingested_unverified', 'needs_human_review', 'تعارض هویت سند در docx-manifest ثبت شده است'],
};

const EXACT_INPUTS = new Set([
  'content/questions/bank-official_traced_arshad.json',
  'content/questions/bank-official_traced_phd.json',
  'content/questions/bank-quarantine.json',
  'apps/worker/src/data/canonical-question-registry.json',
  'content/exam-map/catalog/authorities.json',
  'content/exam-map/taxonomy/lessons.json',
  'content/exam-map/taxonomy/question-placement.json',
  'content/exam-map/taxonomy/exam-editions.json',
  'content/exam-sources/docx-manifest.json',
  'src/data/flashcards.ts',
  'src/data/flashcards-expansion.ts',
]);

async function main() {
  const manifest = await readJson(MANIFEST_PATH);
  const docxManifest = await readJson('content/exam-sources/docx-manifest.json');
  const docxByPath = new Map((docxManifest.documents ?? []).map((d) => [(d.sourcePath ?? '').replace(/\\/g, '/'), d]));
  const validation = await readJson('data/manifests/validation-report.json').catch(() => null);
  const pipelineValidated = Boolean(validation?.passed);

  for (const entry of manifest.files ?? []) {
    if (entry.excludedFromMigration || entry.scope === 'generated_artifact') {
      entry.ingestStatus = 'excluded_generated_artifact';
      entry.validationStatus = 'not_applicable';
      entry.ingestNote = 'فایل تولیدی/گزارش است و منبع اصلی داده نیست.';
      continue;
    }
    if (entry.removedFromRepo && entry.pdfDisposition === 'archive_duplicate') {
      entry.ingestStatus = 'archived_duplicate';
      entry.validationStatus = 'validated_hash_and_backup';
      entry.ingestNote = 'PDF تکراری پس از پشتیبان‌گیری با تطبیق SHA-256 از مسیر مخزن خارج شد؛ قالب جایگزین در همان Logical Source موجود است.';
      continue;
    }
    if (entry.removedFromRepo && entry.pdfDisposition === 'keep_unique_pdf') {
      entry.ingestStatus = 'archived_unique_pdf';
      entry.validationStatus = 'validated_hash_and_archive';
      entry.ingestNote = 'PDF یکتا بدون قالب جایگزین به پوشهٔ data/source-archive/unique-pdfs منتقل شد.';
      continue;
    }
    if (entry.path.endsWith('/exam.json') || entry.path === 'exam.json') {
      entry.ingestStatus = 'ingested_verified';
      entry.validationStatus = pipelineValidated ? 'validated' : 'needs_review';
      entry.ingestNote = 'پیکربندی آزمون (مواد، ضرایب، رشته‌ها، بسته‌ها، ترکیب‌ها) در جدول‌های exam_collection_* بارگذاری شد.';
      continue;
    }
    if (EXACT_INPUTS.has(entry.path)) {
      entry.ingestStatus = 'ingested_verified';
      entry.validationStatus = pipelineValidated ? 'validated' : 'needs_review';
      entry.ingestNote = 'ورودی مستقیم پایپ‌لاین canonical؛ در دیتابیس بارگذاری و تطبیق شد.';
      continue;
    }
    if (entry.path === 'pdf/_CONVERSION_REPORT.json' || entry.path === 'content/exam-map/taxonomy/app-catalog.json') {
      entry.ingestStatus = entry.path.includes('app-catalog') ? 'excluded_generated_artifact' : 'source_evidence_registered';
      entry.validationStatus = entry.path.includes('app-catalog') ? 'not_applicable' : 'source_evidence';
      entry.ingestNote = 'شاهد تبدیل/گزارش است؛ رکورد canonical مستقل از آن ساخته نمی‌شود.';
      continue;
    }
    const docx = docxByPath.get(entry.path);
    if (docx) {
      const [status, validationStatus, note] = DOCX_STATUS[docx.documentStatus] ?? ['ingested_unverified', 'needs_review', 'وضعیت سند در docx-manifest نامشخص است'];
      entry.ingestStatus = status;
      entry.validationStatus = validationStatus;
      entry.ingestNote = `${note} (documentId=${docx.documentId})`;
      continue;
    }
    if (entry.logicalSource?.kind === 'booklet' || entry.logicalSource?.kind === 'answer_key') {
      if (entry.trueType === 'docx' || entry.trueType === 'txt') {
        entry.ingestStatus = 'ingested_unverified';
        entry.validationStatus = 'needs_review';
        entry.ingestNote = 'در تاکسونومی/نسخه‌های آزمون ارجاع دارد؛ استخراج مستقیم سؤال از این فایل در این مرحله انجام نشد و از بانک ردیابی‌شده استفاده شد.';
      } else if (entry.trueType === 'md') {
        entry.ingestStatus = 'source_evidence_registered';
        entry.validationStatus = 'source_evidence';
        entry.ingestNote = 'تبدیل Markdown به‌عنوان شاهد منبع ثبت شد؛ محتوای ساختاریافته از بانک canonical بارگذاری می‌شود.';
      } else {
        entry.ingestStatus = 'ingested_unverified';
        entry.validationStatus = 'needs_review';
        entry.ingestNote = 'شاهد منبع آزمون؛ محتوای ساختاریافته آن مستقیماً در canonical_questions بارگذاری نشد.';
      }
      continue;
    }
    if (entry.trueType === 'pdf') {
      entry.ingestStatus = 'needs_archive_decision';
      entry.validationStatus = 'needs_review';
      entry.ingestNote = 'PDF بدون تصمیم آرشیو/جایگزین؛ نیازمند بازبینی.';
      continue;
    }
    entry.ingestStatus = 'not_ingested_auxiliary_content';
    entry.validationStatus = 'out_of_exam_model_scope';
    entry.ingestNote = 'جزو ورودی‌های مستقیم مدل آزمون نیست؛ به‌عنوان محتوای کمکی/تاریخی در manifest ثبت شد و نیازمند تصمیم مالک برای نگهداشت یا آرشیو است.';
  }

  const ingestCounts = {};
  const validationCounts = {};
  for (const e of manifest.files ?? []) {
    ingestCounts[e.ingestStatus] = (ingestCounts[e.ingestStatus] ?? 0) + 1;
    validationCounts[e.validationStatus] = (validationCounts[e.validationStatus] ?? 0) + 1;
  }
  manifest.generatedAt = new Date().toISOString();
  manifest.summary.ingestStatusCounts = ingestCounts;
  manifest.summary.validationStatusCounts = validationCounts;
  manifest.summary.pipelineValidationPassed = pipelineValidated;
  manifest.files = manifest.files ?? [];
  await writeFile(abs(MANIFEST_PATH), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  await mkdir(abs('data/manifests'), { recursive: true });
  await writeFile(abs('data/manifests/ingest-status-summary.json'), `${JSON.stringify({
    schemaVersion: '1.0.0', generatedAt: manifest.generatedAt,
    ingestStatusCounts: ingestCounts, validationStatusCounts: validationCounts,
    notes: {
      processedOrExplicitlyClassified: (manifest.files ?? []).length,
      ingestedVerified: ingestCounts.ingested_verified ?? 0,
      archivedPdfs: (ingestCounts.archived_duplicate ?? 0) + (ingestCounts.archived_unique_pdf ?? 0),
      pendingOwnerAuxiliaryDecision: ingestCounts.not_ingested_auxiliary_content ?? 0,
    },
  }, null, 2)}\n`, 'utf8');
  console.log(stableStringify({ ingestCounts, validationCounts }));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
