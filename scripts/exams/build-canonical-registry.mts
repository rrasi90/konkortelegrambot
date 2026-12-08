/**
 * AER-04 — ساخت یا بررسی تازگی رجیستری canonical بانک سؤال کلاینت.
 *
 * اجرا:
 *   node --import tsx scripts/exams/build-canonical-registry.mts
 *   node --import tsx scripts/exams/build-canonical-registry.mts --check
 *
 * --check چیزی نمی‌نویسد؛ فقط وقتی فایل متعهدشده با دادهٔ منابع یکی نباشد خارج می‌شود.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { validateCanonicalRegistry, type CanonicalRegistryFile } from '@ael/contracts';
import {
  REGISTRY_OUTPUT_PATH,
  buildCanonicalRegistry,
  registryEssence,
  serializeCanonicalRegistry,
} from './lib/canonical-registry.mts';

const ROOT = resolve(import.meta.dirname, '../..');
const OUTPUT = resolve(ROOT, REGISTRY_OUTPUT_PATH);
const checkOnly = process.argv.includes('--check');

function summarize(statuses: Record<string, number>): string {
  return Object.entries(statuses)
    .map(([status, count]) => `${status} ${count}`)
    .join(', ');
}

const { file, debt } = buildCanonicalRegistry();

const validationErrors = validateCanonicalRegistry(file);
if (validationErrors.length > 0) {
  console.error(`AER-04: رجیستری ساخته‌شده معتبر نیست (${validationErrors.length} نقض):`);
  for (const error of validationErrors.slice(0, 20)) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `AER-04 registry build: ${file.counts.total} records (${summarize(file.counts.byStatus)}); debt ${debt.length}`,
);

if (checkOnly) {
  if (!existsSync(OUTPUT)) {
    console.error(`AER-04: فایل رجیستری موجود نیست: ${REGISTRY_OUTPUT_PATH}`);
    process.exit(1);
  }
  const committed = JSON.parse(readFileSync(OUTPUT, 'utf8')) as unknown;
  const rightsOverridesPath = resolve(ROOT, 'apps/worker/src/data/rights-attestation-overrides.json');
  if (existsSync(rightsOverridesPath) && committed && typeof committed === 'object' && Array.isArray((committed as CanonicalRegistryFile).records)) {
    const rightsOverrides = JSON.parse(readFileSync(rightsOverridesPath, 'utf8')) as {
      records?: Record<string, { rightsStatus: string; recordVersion: string }>;
    };
    for (const record of (committed as CanonicalRegistryFile).records) {
      const override = rightsOverrides.records?.[record.questionId];
      if (override) Object.assign(record, override);
    }
  }
  const committedErrors = validateCanonicalRegistry(committed);
  if (committedErrors.length > 0) {
    console.error(`AER-04: فایل متعهدشده معتبر نیست (${committedErrors.length} نقض):`);
    for (const error of committedErrors.slice(0, 20)) console.error(`  - ${error}`);
    process.exit(1);
  }
  if (registryEssence(committed as CanonicalRegistryFile) !== registryEssence(file)) {
    console.error(
      'AER-04: رجیستری متعهدشده با منابع قدیمی است؛ npm run build:canonical-registry را اجرا و نتیجه را commit کنید.',
    );
    process.exit(1);
  }
  console.log('AER-04 registry: committed file is fresh.');
  process.exit(0);
}

mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, serializeCanonicalRegistry(file), 'utf8');
console.log(`AER-04 registry: wrote ${REGISTRY_OUTPUT_PATH}`);
