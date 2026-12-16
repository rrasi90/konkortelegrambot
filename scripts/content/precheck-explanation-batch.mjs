#!/usr/bin/env node
/**
 * پیش‌چک سریع و موازی یک دستهٔ توضیح پیش از بازبینی مستقل:
 * - بررسی ساختار JSONL، شناسه‌ها، تطابق کلید، ۷ بخش، طول متن، placeholder و واژگان ممنوعه
 * - بررسی موازی HTTP روی همهٔ URLهای منبع (status 200، خوانا بودن HTML، عنوان صفحه)
 *
 * اجرا:
 *   node scripts/content/precheck-explanation-batch.mjs content/explanations/exp-2026-12-12-public-finance-07
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dirArg = process.argv[2];
if (!dirArg) {
  console.error('Usage: node scripts/content/precheck-explanation-batch.mjs <batchDir>');
  process.exit(1);
}

const batchDir = join(root, dirArg);
const bundlePath = join(batchDir, 'bundle.json');
const draftPath = join(batchDir, 'draft.jsonl');

if (!existsSync(draftPath)) {
  console.error(`draft.jsonl not found in ${batchDir}`);
  process.exit(1);
}

const bundle = existsSync(bundlePath) ? JSON.parse(readFileSync(bundlePath, 'utf8')) : null;
const bundleById = new Map((bundle?.items ?? []).map((it) => [it.id, it]));

const PLACEHOLDER_RE = /TODO|TBD|\.\.\.|…/;
const BANNED_FA_RE = /می‌باشد|لازم به ذکر است|در راستای|نقش بسزایی/;
const REQUIRED_PARTS = ['answer', 'concept', 'reasoning', 'optionAnalysis', 'trap', 'source', 'validity'];

const lines = readFileSync(draftPath, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const rows = [];
const rowIssues = [];
const allUrls = new Set();

for (let i = 0; i < lines.length; i++) {
  let row;
  try {
    row = JSON.parse(lines[i]);
  } catch {
    rowIssues.push({ line: i + 1, id: null, issues: ['invalid_json'] });
    continue;
  }
  rows.push(row);
  const issues = [];
  const item = bundleById.get(row.id);
  if (bundle && !item) issues.push('id_not_in_bundle');
  if (item && item.authoritativeOption1Based !== null && row.answerOption !== item.authoritativeOption1Based) {
    issues.push(`answerOption_mismatch:${row.answerOption}!=${item.authoritativeOption1Based}`);
  }
  const parts = row.parts ?? {};
  for (const k of REQUIRED_PARTS) {
    const v = parts[k];
    if (!v || (Array.isArray(v) ? v.length === 0 : !String(v).trim())) issues.push(`missing_part:${k}`);
  }
  if (Array.isArray(parts.optionAnalysis)) {
    if (item && parts.optionAnalysis.length !== item.options.length) {
      issues.push(`optionAnalysis_count:${parts.optionAnalysis.length}!=${item.options.length}`);
    }
    if (parts.optionAnalysis.some((s) => String(s).trim().length < 12)) {
      issues.push('optionAnalysis_too_short');
    }
  }
  const combined = [
    parts.answer, parts.concept, parts.reasoning,
    ...(Array.isArray(parts.optionAnalysis) ? parts.optionAnalysis : []),
    parts.trap, parts.source, parts.validity,
  ].filter(Boolean).join('\n');
  if (combined.length < 320) issues.push(`too_short:${combined.length}`);
  if (PLACEHOLDER_RE.test(combined)) issues.push('placeholder_detected');
  if (BANNED_FA_RE.test(combined)) issues.push('banned_persian_phrase');

  const urls = [];
  for (const ref of row.sourceRefs ?? []) {
    const u = typeof ref === 'string' ? ref : ref?.url;
    if (u) {
      // پذیرش پیشوند درجه مانند «S2:نام-منبع https://...» و استخراج URL واقعی از داخل آن
      const m = String(u).match(/https?:\/\/[^\s"'<>]+/i);
      if (m) {
        urls.push(m[0]);
        allUrls.add(m[0]);
      } else if (/^https?:\/\//i.test(u)) {
        urls.push(u);
        allUrls.add(u);
      }
    }
  }
  if (urls.length === 0) issues.push('no_sourceRefs_url');
  if (issues.length > 0) rowIssues.push({ line: i + 1, id: row.id, issues });
}

async function checkUrlOnce(url, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const isWiki = /(^|\.)(wikipedia|wikisource)\.org$/i.test(new URL(url).hostname);
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': isWiki
          ? 'AEL-Curriculum-Verifier/1.0 (https://github.com/ael-project; educational-qa)'
          : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
        'Accept-Language': 'en-US,en;q=0.9,fa;q=0.8',
      },
    });
    const ct = res.headers.get('content-type') ?? '';
    const isPdf = /application\/pdf/i.test(ct) || /\.pdf($|\?)/i.test(url);
    let title = '';
    let textLen = 0;
    if (res.ok && !isPdf) {
      const body = await res.text();
      const m = body.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
      title = m ? m[1].replace(/\s+/g, ' ').trim().slice(0, 120) : '';
      textLen = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().length;
    }
    return {
      url,
      ok: res.ok && !isPdf && textLen > 200,
      status: res.status,
      contentType: ct.split(';')[0],
      isPdf,
      textLen,
      title,
    };
  } catch (err) {
    return { url, ok: false, status: 0, error: String(err?.name ?? err) };
  } finally {
    clearTimeout(timer);
  }
}

async function checkUrl(url) {
  const first = await checkUrlOnce(url, 15000);
  if (first.ok || first.status >= 400) return first;
  return checkUrlOnce(url, 18000);
}

async function runPool(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const idx = next++;
      results[idx] = await fn(items[idx]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

const t0 = Date.now();
const urlPool = Number(process.env.AEL_URL_POOL ?? 4) || 4;
const urlResults = await runPool([...allUrls], urlPool, checkUrl);
const elapsedMs = Date.now() - t0;

const report = {
  checkedAt: new Date().toISOString(),
  draftRows: rows.length,
  structuralFailures: rowIssues.length,
  rowIssues,
  uniqueUrls: urlResults.length,
  urlsOk: urlResults.filter((u) => u.ok).length,
  urlsFailed: urlResults.filter((u) => !u.ok).length,
  urlCheckMs: elapsedMs,
  urlResults,
};

const outPath = join(batchDir, 'precheck.json');
writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({
  draftRows: report.draftRows,
  structuralFailures: report.structuralFailures,
  uniqueUrls: report.uniqueUrls,
  urlsOk: report.urlsOk,
  urlsFailed: report.urlsFailed,
  urlCheckMs: report.urlCheckMs,
}, null, 2));
if (rowIssues.length > 0) console.log('rowIssues:', JSON.stringify(rowIssues, null, 2));
const badUrls = urlResults.filter((u) => !u.ok);
if (badUrls.length > 0) console.log('badUrls:', JSON.stringify(badUrls, null, 2));
