#!/usr/bin/env node
/**
 * Reproducible data-quality / reconciliation audit.
 *
 *   node scripts/audit/reconcile.mjs            # print + write docs/audit/data-quality-report.json
 *   node scripts/audit/reconcile.mjs --print    # print only
 *   node scripts/audit/reconcile.mjs --check    # exit 1 when a hard invariant is violated
 *
 * Every number below is computed from files in the repository. Nothing is typed by
 * hand. The script never writes to a data file — only the machine-readable report.
 *
 * Grain conventions used here:
 *   - canonical question  : one row of canonical-question-registry.json (by questionId)
 *   - question->chapter   : one row of QUESTION-CHAPTER-MAP.json (by questionId)
 *   - answer key          : one entry in a server-side exam-*.json `keys` map (by id)
 *   - bank question       : one question of content/questions/*.json
 */
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const mode = process.argv.includes('--print')
  ? 'print'
  : process.argv.includes('--check')
    ? 'check'
    : 'write';

const problems = [];
const warn = (id, message) => problems.push({ id, message });

async function readJson(rel, fallback = null) {
  const path = join(root, rel);
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return fallback;
  }
}

function countBy(rows, pick) {
  const out = {};
  for (const row of rows) {
    const key = String(pick(row));
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

function duplicateValues(values) {
  const seen = new Map();
  for (const v of values) seen.set(v, (seen.get(v) ?? 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([v]) => v);
}

/* ------------------------------------------------------------------ registry */
const registryFile = await readJson('apps/worker/src/data/canonical-question-registry.json', { records: [] });
const registry = registryFile.records ?? [];
const registryIds = new Set(registry.map((r) => r.questionId));

/* --------------------------------------------------- question -> chapter map */
const mapFile = await readJson('docs/content-coverage/QUESTION-CHAPTER-MAP.json', { records: [] });
const mapRows = mapFile.records ?? [];
const mapIds = new Set(mapRows.map((r) => r.questionId));

const decisionsFile = await readJson('docs/content-coverage/question-review-decisions.json', { decisions: [] });
const decisions = decisionsFile.decisions ?? [];

/* --------------------------------------------------------------- key sources */
const dataDir = join(root, 'apps', 'worker', 'src', 'data');
const keyFileNames = (await readdir(dataDir))
  .filter((f) => /^exam-.*\.json$/.test(f))
  .sort();

const keySources = [];
const anyKey = new Set();
const officialKey = new Set();
const derivedKey = new Set();
const duplicateKeyIds = [];
const SPEC_FILES = new Set(['exam-derived-keys.json']);
for (const name of keyFileNames) {
  const json = await readJson(`apps/worker/src/data/${name}`, {});
  const keys = json.keys ?? json.answers ?? null;
  const ids = keys ? Object.keys(keys) : Object.keys(json.ids ?? {});
  if (!keys && json.ids) {
    // retired ids: recorded for history, never counted as an available key
    keySources.push({ file: name, count: ids.length, kind: 'retired' });
    continue;
  }
  const isDerived = SPEC_FILES.has(name);
  keySources.push({ file: name, count: ids.length, kind: isDerived ? 'derived' : 'official' });
  const dupes = duplicateValues(ids);
  if (dupes.length) duplicateKeyIds.push({ file: name, count: dupes.length, sample: dupes.slice(0, 5) });
  for (const id of ids) {
    anyKey.add(id);
    if (isDerived) derivedKey.add(id);
    else officialKey.add(id);
  }
}

/* ------------------------------------------------------------- key debt base */
const debtBaseline = await readJson('content/exam-key-evidence/key-debt-baseline.json', { missingServerKeys: {} });
const debtIds = Object.values(debtBaseline.missingServerKeys ?? {}).flat();
const debtOpen = debtIds.filter((id) => !anyKey.has(id));
const debtOpenOfficial = debtIds.filter((id) => !officialKey.has(id));
const debtOrphan = debtIds.filter((id) => !registryIds.has(id));

const keyStatus = await readJson('apps/worker/src/data/question-key-status.json', {});

/* ------------------------------------------- content/questions bank inventory */const bankDir = join(root, 'content', 'questions');
const bankFiles = existsSync(bankDir) ? (await readdir(bankDir)).filter((f) => f.endsWith('.json')) : [];
const banks = [];
const bankQuestions = [];
for (const name of bankFiles) {
  const json = await readJson(`content/questions/${name}`, null);
  if (!json) continue;
  const rows = Array.isArray(json) ? json : json.questions ?? json.records ?? json.bank ?? [];
  banks.push({ file: name, count: rows.length });
  for (const row of rows) bankQuestions.push({ ...row, __file: name });
}
const bankById = new Map(bankQuestions.filter((q) => q.id).map((q) => [q.id, q]));

/* ------------------------------------------- served client key registry */
// The registry that /api/practice/answer actually reads is generated TS, not a JSON
// file. The manifest next to it is written by the same generator, but it has drifted
// before (the registry gained keys without a manifest refresh), so both are measured
// here instead of trusting totalKeys.
const clientRegistryRel = 'apps/worker/src/data/client-bank-keys.server.ts';
const clientRegistrySource = await readFile(join(root, clientRegistryRel), 'utf8').catch(() => '');
const clientRegistryEntries = [...clientRegistrySource.matchAll(
  /\{ id: "([^"]+)", bank: "([^"]+)", correctOption: (\d+)/g,
)].map((m) => ({ id: m[1], bank: m[2], correctOption: Number(m[3]) }));
const clientRegistryIds = new Set(clientRegistryEntries.map((e) => e.id));
const clientRegistryByBank = countBy(clientRegistryEntries, (e) => e.bank);
const clientManifest = await readJson('apps/worker/src/data/client-bank-keys.manifest.json', {});
const manifestPerBank = clientManifest.perBank ?? {};
const manifestPerBankDelta = Object.fromEntries(
  [...new Set([...Object.keys(clientRegistryByBank), ...Object.keys(manifestPerBank)])]
    .map((bank) => [bank, (clientRegistryByBank[bank] ?? 0) - (manifestPerBank[bank] ?? 0)])
    .filter(([, delta]) => delta !== 0),
);
const manifestTotalKeys = typeof clientManifest.totalKeys === 'number' ? clientManifest.totalKeys : null;
const bankWithServedKey = bankQuestions.filter((q) => q.id && clientRegistryIds.has(q.id)).length;

/* key index contract: correctOption must index an existing option */
let keyOutOfRange = 0;
const keyOutOfRangeSample = [];
let keyWithoutQuestion = 0;
for (const id of officialKey) {
  if (!bankById.has(id)) keyWithoutQuestion += 1;
}
for (const name of keyFileNames) {
  const json = await readJson(`apps/worker/src/data/${name}`, {});
  if (!json.keys) continue;
  for (const [id, value] of Object.entries(json.keys)) {
    const question = bankById.get(id);
    if (!question) continue;
    const options = question.options ?? [];
    if (typeof value !== 'number') continue;
    if (value < 0 || value >= options.length) {
      keyOutOfRange += 1;
      if (keyOutOfRangeSample.length < 10) keyOutOfRangeSample.push({ file: name, id, value, options: options.length });
    }
  }
}

/* ------------------------------------------------------------------ taxonomy */
const taxonomy = await readJson('docs/content-coverage/COURSE-TAXONOMY.json', {});
const taxonomyNodes = taxonomy.nodes ?? taxonomy.records ?? taxonomy.graph?.nodes ?? [];
const taxonomyById = new Map(taxonomyNodes.filter((n) => n.id).map((n) => [n.id, n]));
const taxonomyDuplicateIds = duplicateValues(taxonomyNodes.map((n) => n.id).filter(Boolean));

const booksCoverage = await readJson('docs/content-coverage/BOOKS-COVERAGE.json', {});
const bookRoots = Array.isArray(booksCoverage)
  ? booksCoverage
  : Object.values(booksCoverage ?? {}).filter((b) => b && typeof b === 'object' && Array.isArray(b.chapters));
const bookChapters = bookRoots.flatMap((book) =>
  book.chapters.map((chapter) => ({ bookId: book.bookId ?? null, ...chapter })),
);
const chaptersWithoutFlashcards = bookChapters.filter((c) => !Number(c.flashcards));
const chaptersWithoutQuestions = bookChapters.filter((c) => !Number(c.questions));

/* -------------------------------------------------------------- review queue */
const reviewQueue = await readJson('docs/content-coverage/QUESTION-REVIEW-QUEUE.json', null);
const reviewQueueRows = Array.isArray(reviewQueue)
  ? reviewQueue
  : reviewQueue?.rows ?? reviewQueue?.records ?? reviewQueue?.queue ?? [];

/* --------------------------------------------------------------- assembled */
const registryOnly = registry.filter((r) => !mapIds.has(r.questionId));
const mapOnly = mapRows.filter((r) => !registryIds.has(r.questionId));

const report = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  source: 'scripts/audit/reconcile.mjs',
  registry: {
    total: registry.length,
    uniqueIds: registryIds.size,
    duplicateIds: duplicateValues(registry.map((r) => r.questionId)),
    byStatus: countBy(registry, (r) => r.status),
    byLevel: countBy(registry, (r) => r.examLevel ?? 'null'),
    byUsagePolicy: countBy(registry, (r) => r.usagePolicy),
    byLifecycle: countBy(registry, (r) => r.lifecycleStatus),
    byRights: countBy(registry, (r) => r.rightsStatus),
    byMetadata: countBy(registry, (r) => r.metadataStatus),
    byReview: countBy(registry, (r) => r.reviewStatus),
    bySourceKind: countBy(registry, (r) => r.source?.kind ?? 'none'),
    locatorEmpty: registry.filter((r) => !r.source?.locator).length,
    nodeIdEmpty: registry.filter((r) => !r.nodeId).length,
  },
  questionChapterMap: {
    total: mapRows.length,
    uniqueIds: mapIds.size,
    duplicateIds: duplicateValues(mapRows.map((r) => r.questionId)),
    statusCounts: mapFile.statusCounts ?? countBy(mapRows, (r) => r.mappingStatus),
    attachCounts: mapFile.attachCounts ?? countBy(mapRows, (r) => r.attachKind),
    unmappedReasons: mapFile.unmappedReasons ?? {},
    metadataQuality: mapFile.metadataQuality ?? {},
  },
  decisions: {
    total: decisions.length,
    withReviewer: decisions.filter((d) => d.reviewer).length,
    withReviewedAt: decisions.filter((d) => d.reviewedAt).length,
  },
  reconciliation: {
    registryOnlyCount: registryOnly.length,
    mapOnlyCount: mapOnly.length,
    registryOnlyClasses: countBy(registryOnly, (r) => `${r.status}|${r.usagePolicy}|${r.contentOrigin}`),
    registryOnlyConceptCheck: registryOnly.filter((r) => String(r.questionId).includes('conceptCheck')).length,
    registryOnlySample: registryOnly.slice(0, 20).map((r) => r.questionId),
    mapOnlySample: mapOnly.slice(0, 20).map((r) => r.questionId),
  },
  answerKeys: {
    sources: keySources,
    unionIds: anyKey.size,
    officialIds: officialKey.size,
    derivedOnlyIds: [...derivedKey].filter((id) => !officialKey.has(id)).length,
    duplicateWithinFile: duplicateKeyIds,
    keyWithoutBankQuestion: keyWithoutQuestion,
    bankQuestionsWithServedKey: bankWithServedKey,
    bankQuestionsWithoutServedKey: bankQuestions.length - bankWithServedKey,
    keyOutOfRange,
    keyOutOfRangeSample,
    keyStatusCounts: keyStatus.counts ?? null,
    debt: {
      baselineTotal: debtIds.length,
      open: debtOpen.length,
      openOfficial: debtOpenOfficial.length,
      resolved: debtIds.length - debtOpen.length,
      orphanNotInRegistry: debtOrphan.length,
      orphanSample: debtOrphan.slice(0, 10),
    },
  },
  clientKeyRegistry: {
    path: clientRegistryRel,
    entries: clientRegistryEntries.length,
    uniqueIds: clientRegistryIds.size,
    byBank: clientRegistryByBank,
    manifest: {
      totalKeys: manifestTotalKeys,
      totalDelta: manifestTotalKeys === null ? null : clientRegistryEntries.length - manifestTotalKeys,
      perBankDelta: manifestPerBankDelta,
    },
    bankQuestionsWithServedKey: bankWithServedKey,
    bankQuestionsWithoutServedKey: bankQuestions.length - bankWithServedKey,
  },
  banks: {
    files: banks,
    totalQuestions: bankQuestions.length,
    uniqueIds: bankById.size,
    duplicateIds: duplicateValues(bankQuestions.map((q) => q.id).filter(Boolean)).slice(0, 20),
    byLevel: countBy(bankQuestions, (q) => q.examLevel ?? 'null'),
    withKey: bankQuestions.filter((q) => q.id && anyKey.has(q.id)).length,
    withOfficialKey: bankQuestions.filter((q) => q.id && officialKey.has(q.id)).length,
  },
  taxonomy: {
    nodeCount: taxonomyNodes.length,
    duplicateIds: taxonomyDuplicateIds,
    byType: countBy(taxonomyNodes, (n) => n.type ?? n.kind ?? 'unknown'),
    byStatus: countBy(taxonomyNodes, (n) => n.status ?? 'unknown'),
    parentMissing: taxonomyNodes.filter((n) => n.parentId && !taxonomyById.has(n.parentId)).length,
  },
  booksCoverage: {
    books: bookRoots.length,
    chapters: bookChapters.length,
    chaptersWithoutFlashcards: chaptersWithoutFlashcards.length,
    chaptersWithoutFlashcardsIds: chaptersWithoutFlashcards.map((c) => c.id).filter(Boolean),
    chaptersWithoutQuestions: chaptersWithoutQuestions.length,
    chaptersWithoutQuestionsIds: chaptersWithoutQuestions.map((c) => c.id).filter(Boolean),
    flashcardsTotal: bookChapters.reduce((sum, c) => sum + Number(c.flashcards ?? 0), 0),
    questionsTotal: bookChapters.reduce((sum, c) => sum + Number(c.questions ?? 0), 0),
  },
  reviewQueue: {
    total: reviewQueueRows.length,
  },
  invariants: {
    registryDuplicateIds: duplicateValues(registry.map((r) => r.questionId)).length,
    mapDuplicateIds: duplicateValues(mapRows.map((r) => r.questionId)).length,
    taxonomyDuplicateIds: taxonomyDuplicateIds.length,
    keyOutOfRange,
    humanReviewWithoutReviewer: decisions.filter((d) => !d.reviewer || !d.reviewedAt).length,
    verifiedMappingWithoutEvidence: mapRows.filter(
      (r) => r.mappingStatus === 'verified' && r.reviewer && !r.evidence,
    ).length,
  },
};

/* hard invariants: a non-zero value is a data defect, not a warning */
const hardFailures = [];
if (report.invariants.registryDuplicateIds > 0) hardFailures.push(`registry duplicate ids: ${report.invariants.registryDuplicateIds}`);
if (report.invariants.mapDuplicateIds > 0) hardFailures.push(`map duplicate ids: ${report.invariants.mapDuplicateIds}`);
if (report.invariants.taxonomyDuplicateIds > 0) hardFailures.push(`taxonomy duplicate ids: ${report.invariants.taxonomyDuplicateIds}`);
if (report.invariants.keyOutOfRange > 0) hardFailures.push(`answer keys out of option range: ${report.invariants.keyOutOfRange}`);
if (report.invariants.humanReviewWithoutReviewer > 0) hardFailures.push(`review decisions without reviewer/date: ${report.invariants.humanReviewWithoutReviewer}`);

/* soft observations printed for the human report */
if (report.reconciliation.registryOnlyCount > 0)
  warn('DQ-01', `registry→map has ${report.reconciliation.registryOnlyCount} rows missing from the map`);
if (manifestTotalKeys !== null && manifestTotalKeys !== report.clientKeyRegistry.entries)
  warn(
    'KEY-04',
    `client key manifest says ${manifestTotalKeys} keys but the registry has ${report.clientKeyRegistry.entries} ` +
      `(delta ${JSON.stringify(report.clientKeyRegistry.manifest.perBankDelta)}); regenerate the manifest before trusting it`,
  );
if (report.answerKeys.debt.open > 0)
  warn('KEY-01', `key-debt baseline still has ${report.answerKeys.debt.open} open ids`);
if (report.answerKeys.debt.orphanNotInRegistry > 0)
  warn('KEY-02', `key-debt baseline has ${report.answerKeys.debt.orphanNotInRegistry} ids absent from the canonical registry (id-scheme drift)`);
if (report.answerKeys.keyWithoutBankQuestion > 0)
  warn('KEY-03', `${report.answerKeys.keyWithoutBankQuestion} official keys have no matching question in content/questions`);
if (report.registry.byRights.pending_review > 0)
  warn('RIGHTS-01', `${report.registry.byRights.pending_review} registry rows have rightsStatus=pending_review`);

if (mode === 'print') {
  console.log(JSON.stringify(report, null, 2));
} else {
  const outDir = join(root, 'docs', 'audit');
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, 'data-quality-report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('wrote docs/audit/data-quality-report.json');
  console.log('summary', JSON.stringify({
    registry: report.registry.total,
    map: report.questionChapterMap.total,
    registryOnly: report.reconciliation.registryOnlyCount,
    mapOnly: report.reconciliation.mapOnlyCount,
    keyUnion: report.answerKeys.unionIds,
    keyDebtOpen: report.answerKeys.debt.open,
    keyDebtResolved: report.answerKeys.debt.resolved,
    bankQuestions: report.banks.totalQuestions,
    taxonomyNodes: report.taxonomy.nodeCount,
    decisions: report.decisions.total,
    reviewQueue: report.reviewQueue.total,
    invariants: report.invariants,
  }, null, 2));
}

for (const w of problems) console.error(`WARN ${w.id}: ${w.message}`);
for (const f of hardFailures) console.error(`FAIL ${f}`);

if (mode === 'check' && hardFailures.length > 0) process.exit(1);
