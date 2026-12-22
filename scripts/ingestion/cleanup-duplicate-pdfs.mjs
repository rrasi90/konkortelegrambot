#!/usr/bin/env node
/**
 * مرحلهٔ ۲ — پشتیبان‌گیری و حذف PDFهای تکراری دارای قالب جایگزین،
 * و انتقال PDFهای یکتا به data/source-archive/unique-pdfs.
 * پیش‌فرض: dry-run. برای اجرای واقعی: --apply
 */
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  abs, BACKUP_DIR, CLEANUP_REPORT_PATH, MANIFEST_PATH, readJson, rel, sha256File,
  UNIQUE_PDF_DIR, stableStringify, toLatinDigits,
} from './exam-consolidation-common.mjs';

const apply = process.argv.includes('--apply');

function safeBackupPath(relPath) {
  return path.join(BACKUP_DIR, relPath.split('/').map((part) => part.replace(/[<>:"|?*]/g, '_')).join('/'));
}

async function main() {
  const manifest = await readJson(MANIFEST_PATH);
  const report = {
    schemaVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    mode: apply ? 'apply' : 'dry_run',
    sourceManifest: MANIFEST_PATH,
    backupDir: BACKUP_DIR,
    uniquePdfDir: UNIQUE_PDF_DIR,
    summary: {
      duplicatePdfsArchived: 0,
      uniquePdfsMoved: 0,
      bytesArchived: 0,
      bytesMoved: 0,
      verifiedHashMatches: 0,
      failed: 0,
    },
    actions: [],
    failures: [],
  };

  for (const entry of manifest.files ?? []) {
    if (entry.trueType !== 'pdf') continue;
    if (entry.pdfDisposition !== 'archive_duplicate' && entry.pdfDisposition !== 'keep_unique_pdf') continue;
    const src = abs(entry.path);
    const action = {
      path: entry.path,
      sha256: entry.sha256,
      size: entry.size,
      disposition: entry.pdfDisposition,
      logicalSourceId: entry.logicalSourceId,
      reason: entry.pdfReason,
      backupPath: null,
      archivePath: null,
      status: 'planned',
    };
    try {
      const currentSha = await sha256File(src);
      if (currentSha !== entry.sha256) {
        // فایل در manifest اولیه با وضعیت فعلی فرق دارد: متوقف شو، حذف نکن.
        action.status = 'failed_hash_mismatch';
        report.failures.push({ path: entry.path, expected: entry.sha256, actual: currentSha });
        report.summary.failed += 1;
        report.actions.push(action);
        continue;
      }
      if (entry.pdfDisposition === 'archive_duplicate') {
        const backupAbs = abs(safeBackupPath(entry.path));
        action.backupPath = rel(backupAbs);
        if (apply) {
          await mkdir(path.dirname(backupAbs), { recursive: true });
          // فقط اگر پشتیبان وجود ندارد کپی کن؛ اگر هست هش آن باید یکسان باشد.
          let backupOk = false;
          try {
            const existing = await sha256File(backupAbs);
            backupOk = existing === entry.sha256;
          } catch { /* not exists */ }
          if (!backupOk) await copyFile(src, backupAbs);
          const copiedSha = await sha256File(backupAbs);
          if (copiedSha !== entry.sha256) throw new Error(`backup hash mismatch for ${entry.path}`);
          report.summary.verifiedHashMatches += 1;
          await rm(src);
          action.status = 'archived_and_removed';
          entry.archivedPath = action.backupPath;
          entry.removedFromRepo = true;
          entry.ingestStatus = 'archived_duplicate';
          report.summary.duplicatePdfsArchived += 1;
          report.summary.bytesArchived += entry.size ?? 0;
        } else {
          action.status = 'would_archive_and_remove';
        }
      } else if (entry.pdfDisposition === 'keep_unique_pdf') {
        const safeName = toLatinDigits(entry.name).replace(/[^\w.\-()\u0600-\u06FF]+/g, '_');
        const destRel = `${UNIQUE_PDF_DIR}/${entry.sha256.slice(0, 12)}-${safeName}`;
        const destAbs = abs(destRel);
        action.archivePath = destRel;
        if (apply) {
          await mkdir(abs(UNIQUE_PDF_DIR), { recursive: true });
          let destOk = false;
          try {
            destOk = (await sha256File(destAbs)) === entry.sha256;
          } catch { /* not exists */ }
          if (!destOk) await copyFile(src, destAbs);
          const movedSha = await sha256File(destAbs);
          if (movedSha !== entry.sha256) throw new Error(`unique pdf archive hash mismatch for ${entry.path}`);
          report.summary.verifiedHashMatches += 1;
          await rm(src);
          action.status = 'moved_to_unique_pdf_folder';
          entry.archivedPath = destRel;
          entry.currentPath = destRel;
          entry.removedFromRepo = true;
          entry.ingestStatus = 'archived_unique_pdf';
          report.summary.uniquePdfsMoved += 1;
          report.summary.bytesMoved += entry.size ?? 0;
        } else {
          action.status = 'would_move_to_unique_pdf_folder';
        }
      }
    } catch (error) {
      action.status = 'failed';
      report.failures.push({ path: entry.path, error: String(error?.message ?? error) });
      report.summary.failed += 1;
    }
    report.actions.push(action);
  }

  if (apply) {
    manifest.cleanup = {
      reportPath: CLEANUP_REPORT_PATH,
      duplicatePdfsArchived: report.summary.duplicatePdfsArchived,
      uniquePdfsMoved: report.summary.uniquePdfsMoved,
      failed: report.summary.failed,
    };
    manifest.summary.pdfCount = (manifest.files ?? []).filter((e) => e.trueType === 'pdf' && !e.removedFromRepo).length;
    manifest.summary.duplicatePdfCandidates = report.summary.duplicatePdfsArchived;
    manifest.summary.uniquePdfCandidates = report.summary.uniquePdfsMoved;
    await writeFile(abs(MANIFEST_PATH), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    await mkdir(abs('data/manifests'), { recursive: true });
    await writeFile(abs(CLEANUP_REPORT_PATH), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  }
  console.log(stableStringify({ mode: report.mode, summary: report.summary, failures: report.failures }));
  if (report.summary.failed > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
