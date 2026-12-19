#!/usr/bin/env node
// موج ۰: خوشه‌بندی تشابه و نقشهٔ بازاستفاده برای ۷۴۸ سؤال مشکل‌دار.
// خروجی در .ael-work/fastfix-wave/ نوشته می‌شود (gitignored): similarity-map.json
// اجرا: node scripts/content/plan-wave-fastfix.mjs
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readJson = (p, fb = null) => { try { return JSON.parse(readFileSync(join(root, p), 'utf8')); } catch { return fb; } };

const audit = readJson('content/audit/question-readiness.json');
const ORDER = ['answer_incorrect_or_invalid', 'answer_conflict', 'answer_unverified', 'explanation_incorrect_or_conflicting', 'explanation_missing', 'explanation_insufficient'];
const rows = audit.rows ?? [];
const rowById = new Map(rows.map((r) => [r.questionId, r]));
const probs = rows.filter((r) => ORDER.includes(r.primaryStatus));
const probIds = new Set(probs.map((r) => r.questionId));
const healthy = rows.filter((r) => r.primaryStatus === 'complete');

const bankById = new Map();
for (const rel of ['content/questions/bank-official_traced_arshad.json', 'content/questions/bank-official_traced_phd.json']) {
  const doc = readJson(rel, { questions: [] });
  for (const row of doc.questions ?? []) bankById.set(row.id, { file: rel, row });
}

const norm = (s) =>
  String(s ?? '')
    .normalize('NFKC')
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه').replace(/[أإآ]/g, 'ا')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\u200c\u200f\u200e\u0640\u064b-\u065f]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim().toLowerCase();
const tokens = (s) => new Set(norm(s).split(/\s+/).filter((w) => w.length > 2));
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

const applied = readJson('content/explanations/applied.json', { batches: {} });
const appliedSet = new Set();
for (const b of Object.values(applied.batches ?? {})) for (const id of b.ids ?? []) appliedSet.add(id);

// --- exact groups within problems & with healthy (normalized questionText) ---
function exactGroups(list) {
  const m = new Map();
  for (const r of list) {
    const q = bankById.get(r.questionId)?.row;
    if (!q) continue;
    const k = norm(q.questionText);
    if (k.length < 15) continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(r.questionId);
  }
  return [...m.values()].filter((g) => g.length > 1);
}
const probExactGroups = exactGroups(probs);
const probExactDupes = probExactGroups.reduce((s, g) => s + g.length - 1, 0);

// --- near-match with healthy (same subject) ---
const healthyTokens = [];
const healthyExact = new Map();
for (const r of healthy) {
  const q = bankById.get(r.questionId)?.row;
  if (!q) continue;
  const ns = norm(q.questionText);
  if (ns.length >= 15) {
    if (!healthyExact.has(ns)) healthyExact.set(ns, []);
    healthyExact.get(ns).push(r.questionId);
  }
  const tk = tokens(q.questionText);
  if (tk.size >= 4) healthyTokens.push({ id: r.questionId, subject: r.subject, tk });
}
const healthyBySubject = new Map();
for (const h of healthyTokens) {
  if (!healthyBySubject.has(h.subject)) healthyBySubject.set(h.subject, []);
  healthyBySubject.get(h.subject).push(h);
}

/** نرمال‌سازی شل برای مقایسهٔ گزینه‌ها (سازگار با build-reuse-batch). */
const normOpt = (v) =>
  String(v ?? '')
    .replace(/[\s\u200c\u200f\u200e\u202a-\u202e]/g, '')
    .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .toLowerCase();

const reuseCandidates = [];
for (const r of probs) {
  const q = bankById.get(r.questionId)?.row;
  if (!q) continue;
  const stem = q.questionText ?? '';
  const ns = norm(stem);
  const exactTwins = healthyExact.get(ns) ?? [];
  const tk = tokens(stem);
  let best = 0, bestId = null;
  if (tk.size >= 4) {
    for (const h of healthyBySubject.get(r.subject) ?? []) {
      const j = jaccard(tk, h.tk);
      if (j > best) { best = j; bestId = h.id; }
    }
  }
  const targetOpts = (q.options ?? []).map(normOpt);
  const targetCorrect = typeof q.correctOption === 'number' ? targetOpts[q.correctOption] : undefined;
  let tier = null;
  let twinId = null;
  let score = null;
  let optionsSameSet = false;
  let correctSameText = false;
  let orderIdentical = false;
  const candidatesToCheck = [];
  for (const t of exactTwins) candidatesToCheck.push({ id: t, score: 1 });
  if (bestId && !exactTwins.includes(bestId)) candidatesToCheck.push({ id: bestId, score: best });
  for (const cand of candidatesToCheck) {
    const twinQ = bankById.get(cand.id)?.row;
    if (!twinQ) continue;
    const twinOpts = (twinQ.options ?? []).map(normOpt);
    const sameSet = [...targetOpts].sort().join('|') === [...twinOpts].sort().join('|');
    const sameCorrect = typeof twinQ.correctOption === 'number' && targetCorrect !== undefined && twinOpts[twinQ.correctOption] === targetCorrect;
    const sameOrder = targetOpts.join('|') === twinOpts.join('|');
    if (cand.score === 1 && sameSet && sameCorrect) {
      tier = sameOrder ? 'A_exact_same_order' : 'A_exact_reordered';
      twinId = cand.id; score = 1;
      optionsSameSet = sameSet; correctSameText = sameCorrect; orderIdentical = sameOrder;
      break;
    }
    if (cand.score >= 0.8 && sameSet && sameCorrect) {
      tier = sameOrder ? 'B_near80_same_order' : 'B_near80_reordered';
      twinId = cand.id; score = cand.score;
      optionsSameSet = sameSet; correctSameText = sameCorrect; orderIdentical = sameOrder;
      break;
    }
    // حتی اگر مجموعه گزینه‌ها یکی نباشد، سیگنال شباهت را نگه دار (برای بررسی نویسنده)
    if (!tier && cand.score >= 0.65) {
      tier = cand.score >= 0.8 ? 'B_near80_options_diff' : 'C_near65_review';
      twinId = cand.id; score = cand.score;
      optionsSameSet = sameSet; correctSameText = sameCorrect; orderIdentical = sameOrder;
    }
  }
  if (tier) {
    reuseCandidates.push({
      id: r.questionId, subject: r.subject, status: r.primaryStatus,
      tier, twinId, score: score !== null ? Number(score.toFixed(3)) : null,
      optionsSameSet, correctSameText, orderIdentical,
      twinExplanationKind: bankById.get(twinId)?.row?.explanation ? undefined : undefined,
      alreadyApplied: appliedSet.has(r.questionId),
    });
  }
}

// --- clusters within problems (>=0.65, same subject) ---
const probTokens = probs.map((r) => {
  const q = bankById.get(r.questionId)?.row;
  return { id: r.questionId, subject: r.subject, tk: tokens(q?.questionText ?? '') };
}).filter((x) => x.tk.size >= 4);
const parent = new Map(probTokens.map((x) => [x.id, x.id]));
function find(x) { return parent.get(x) === x ? x : (parent.set(x, find(parent.get(x))), parent.get(x)); }
function union(a, b) { parent.set(find(a), find(b)); }
for (let i = 0; i < probTokens.length; i++) {
  for (let j = i + 1; j < probTokens.length; j++) {
    if (probTokens[i].subject !== probTokens[j].subject) continue;
    if (jaccard(probTokens[i].tk, probTokens[j].tk) >= 0.65) union(probTokens[i].id, probTokens[j].id);
  }
}
const clustersMap = new Map();
for (const x of probTokens) {
  const rt = find(x.id);
  if (!clustersMap.has(rt)) clustersMap.set(rt, []);
  clustersMap.get(rt).push(x.id);
}
const clusters = [...clustersMap.values()]
  .filter((c) => c.length > 1)
  .map((ids) => ({
    ids: [...ids].sort(),
    subject: rowById.get(ids[0])?.subject ?? null,
    representative: [...ids].sort()[0],
    sizes: ids.length,
  }))
  .sort((a, b) => b.ids.length - a.ids.length);

// --- escalation categories + owner dossiers ---
const openEsc = readJson('content/audit/explanation-open-escalation-queue.json', { rows: [] });
const escById = new Map((openEsc.rows ?? []).map((e) => [e.id, e]));
const ownerDossierIds = new Set();
const dossierDir = join(root, 'docs/audit/owner-dossiers');
if (existsSync(dossierDir)) {
  // پرونده‌ها شناسه‌ها را داخل متن دارند؛ از نمایه درخت بگیر
  try {
    const idx = readFileSync(join(root, 'docs/audit/OWNER_DOSSIERS_INDEX_FA.md'), 'utf8');
    for (const m of idx.matchAll(/q\.[A-Za-z0-9.\-]+/g)) ownerDossierIds.add(m[0].replace(/\.$/, ''));
  } catch { /* index optional */ }
}

const byCategory = {};
const byStatus = {};
const detailed = probs.map((r) => {
  byStatus[r.primaryStatus] = (byStatus[r.primaryStatus] || 0) + 1;
  const esc = escById.get(r.questionId);
  const cat = esc?.category ?? null;
  if (cat) byCategory[cat] = (byCategory[cat] || 0) + 1;
  return {
    id: r.questionId,
    subject: r.subject,
    status: r.primaryStatus,
    answerReason: r.answer?.reason ?? null,
    correctOption: r.answer?.correctOption ?? null,
    explanationKind: r.explanation?.kind ?? null,
    escalationCategory: cat,
    inOpenEscalation: Boolean(esc),
    inOwnerDossiers: ownerDossierIds.has(r.questionId),
    alreadyApplied: appliedSet.has(r.questionId),
  };
});

const outDir = join(root, '.ael-work', 'fastfix-wave');
mkdirSync(outDir, { recursive: true });
const out = {
  generatedAt: new Date().toISOString().slice(0, 10),
  source: 'plan-wave-fastfix.mjs',
  totals: {
    problems: probs.length,
    byStatus,
    byEscalationCategory: byCategory,
    probExactGroups: probExactGroups.length,
    probExactExtraDupes: probExactDupes,
    clusters65: clusters.length,
    itemsInClusters: clusters.reduce((s, c) => s + c.ids.length, 0),
    reuseCandidates: reuseCandidates.length,
    reuseByTier: Object.fromEntries(
      [...reuseCandidates.reduce((m, c) => m.set(c.tier, (m.get(c.tier) || 0) + 1), new Map())].entries(),
    ),
    ownerDossierIdsKnown: ownerDossierIds.size,
  },
  reuseCandidates,
  probExactGroups,
  clusters,
  items: detailed,
};
writeFileSync(join(outDir, 'similarity-map.json'), `${JSON.stringify(out, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(out.totals, null, 2));
console.log(`Wrote ${join(outDir, 'similarity-map.json')}`);
