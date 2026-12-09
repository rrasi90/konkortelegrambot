#!/usr/bin/env node
/**
 * SCRIPT: reconcile-owner-attestation.mjs
 *
 * هدف: اعمال وضعیت حقوقی owner_attested_permission روی بانک سؤال مشمول
 * تأیید مالک پروژه، بدون تغییر محتوای علمی و بدون آزاد کردن منابع مستقل.
 *
 * مبنا: owner_attestation — مالک پروژه اعلام کرده است مجوز استفاده از
 * محتوای بانک سؤال را دارد و مسئولیت انتشار آن را می‌پذیرد.
 * document_review_status: not_independently_reviewed
 *
 * قواعد:
 * 1. فقط دو بانک official_traced_arshad و official_traced_phd تغییر می‌کنند.
 * 2. بانک quarantine به دلیل مشکل علمی/فنی در pending_review می‌ماند.
 * 3. هیچ منبع مستقل (سنجش، وزارت علوم، کتابخانه ملی، کتاب‌ها) تغییر نمی‌کند.
 * 4. اجرای دوباره تغییری ایجاد نمی‌کند (idempotent).
 *
 * استفاده:
 *   node scripts/content/reconcile-owner-attestation.mjs
 *   node scripts/content/reconcile-owner-attestation.mjs --check
 */

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const QUESTIONS_DIR = join(ROOT, 'content', 'questions');
const CHECK = process.argv.includes('--check');

const ATTESTED_TIERS = new Set(['official_traced_arshad', 'official_traced_phd']);
const QUARANTINE_TIER = 'quarantine';
const OLD_STATUS = 'pending_review';
const NEW_STATUS = 'owner_attested_permission';

const files = readdirSync(QUESTIONS_DIR).filter((name) => name.endsWith('.json'));
if (files.length === 0) throw new Error('هیچ فایل بانکی در content/questions پیدا نشد.');

let changed = 0;
let alreadyAttested = 0;
let quarantineKept = 0;
let unexpected = 0;
const pendingWrites = [];

for (const file of files) {
  const path = join(QUESTIONS_DIR, file);
  const doc = JSON.parse(readFileSync(path, 'utf8'));
  const tier = doc.tier ?? file.replace(/\.json$/, '');
  let dirty = false;

  for (const question of doc.questions ?? []) {
    const status = question.copyrightStatus;

    if (ATTESTED_TIERS.has(tier)) {
      // محتوای تألیفی داخل بانک، مالکیت خود پروژه است و نباید با تأیید مالک
      // روی محتوای آزمون یکی شود.
      const authored =
        question.contentOrigin === 'authored' ||
        (typeof question.sourceReference === 'string' && question.sourceReference.includes('تألیف'));
      if (authored) {
        if (status !== 'original_ael') {
          question.copyrightStatus = 'original_ael';
          changed += 1;
          dirty = true;
        }
        continue;
      }
      if (status === OLD_STATUS) {
        question.copyrightStatus = NEW_STATUS;
        changed += 1;
        dirty = true;
      } else if (status === NEW_STATUS) {
        alreadyAttested += 1;
      } else {
        unexpected += 1;
        console.warn(`وضعیت غیرمنتظره: ${question.id} = ${status ?? 'غایب'} در ${file}`);
      }
      continue;
    }

    if (tier === QUARANTINE_TIER) {
      if (status === OLD_STATUS) quarantineKept += 1;
      else {
        unexpected += 1;
        console.warn(`وضعیت غیرمنتظره در قرنطینه: ${question.id} = ${status ?? 'غایب'}`);
      }
    }
  }

  if (dirty) pendingWrites.push({ path, doc });
}

console.log(`بانک‌های بررسی‌شده: ${files.length}`);
console.log(`تغییر یافته: ${changed}`);
console.log(`از قبل تأییدشده: ${alreadyAttested}`);
console.log(`قرنطینهٔ علمی حفظ‌شده: ${quarantineKept}`);
console.log(`وضعیت غیرمنتظره: ${unexpected}`);

if (CHECK) {
  if (changed > 0) {
    console.error('drift: reconcile اجرا نشده است.');
    process.exit(1);
  }
  console.log('بدون drift.');
  process.exit(0);
}

for (const { path, doc } of pendingWrites) {
  writeFileSync(path, JSON.stringify(doc, null, 2) + '\n', 'utf8');
}

console.log(`نوشته شد: ${pendingWrites.length} فایل.`);
