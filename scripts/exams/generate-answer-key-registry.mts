/**
 * R-036 Remediation — مولد رجیستری کلید پاسخ سمت سرور.
 *
 * بانک‌های سؤال React (src/data/*) حاوی correctOption/explanation/trapNote هستند
 * و از طریق import استاتیک وارد Bundle کلاینت می‌شوند (R-036). این اسکریپت
 * همان بانک‌ها را می‌خواند و «فقط فیلدهای کلیدی» را در یک ماژول سمت سرور
 * (apps/worker/src/data/client-bank-keys.server.ts) تولید می‌کند که هرگز به
 * کلاینت import نمی‌شود — پایهٔ تحویل server-only (R-025 گام ۱).
 *
 * خروجی شامل مقادیر Canary است که در تست SEC-010 برای اثبات عدم‌ورود به Bundle
 * به‌کار می‌روند. اجرا: node --import tsx scripts/exams/generate-answer-key-registry.mts
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

interface ExtractedKey {
  id: string;
  bank: string;
  /** سؤال چهارگزینه‌ای: اندیس گزینه صحیح. conceptCheck: اندیس گزینه صحیح (۰ یا ۱). */
  correctOption: number;
  explanation: string;
  trapNote: string;
}

async function importBank(relPath: string) {
  const abs = path.resolve(relPath);
  return import(`${'file://'}${abs.split(path.sep).join('/')}`);
}

/** استخراج بازگشتی هر شیء شبیه QuestionItem از خروجی‌های صادرشدهٔ ماژول.
 * سه شکل شناخته‌شده: QuestionItem (text/explanation/trapNote)، RefBook
 * (questionText/detailedAnswer/konkorTrap) و conceptCheck درس‌ها
 * (prompt/correctIndex/explanation با کلید ترکیبی `${lessonId}#conceptCheck`). */
function collectFromValue(
  value: unknown,
  bank: string,
  out: Map<string, ExtractedKey>,
  seen: Set<unknown>,
  containerId: string | null = null,
): void {
  if (!value || typeof value !== 'object' || seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) collectFromValue(item, bank, out, seen, containerId);
    return;
  }
  const record = value as Record<string, unknown>;
  const ownId = typeof record.id === 'string' && record.id.length > 0 ? record.id : containerId;
  const hasKey = typeof record.correctOption === 'number';
  const identityText = typeof record.text === 'string' ? record.text : typeof record.questionText === 'string' ? record.questionText : null;
  const hasIdentity = typeof record.id === 'string' && record.id.length > 0 && identityText !== null;
  if (hasKey && hasIdentity) {
    const id = record.id as string;
    const explanation = typeof record.explanation === 'string'
      ? record.explanation
      : typeof record.detailedAnswer === 'string' ? record.detailedAnswer : '';
    const trapNote = typeof record.trapNote === 'string'
      ? record.trapNote
      : typeof record.konkorTrap === 'string' ? record.konkorTrap : '';
    if (out.has(id)) {
      const prev = out.get(id)!;
      if (prev.correctOption !== record.correctOption) {
        throw new Error(`تضاد کلید برای شناسهٔ تکراری ${id} بین ${prev.bank} و ${bank}`);
      }
    } else {
      out.set(id, {
        id,
        bank,
        correctOption: record.correctOption as number,
        explanation,
        trapNote,
      });
    }
  }
  // conceptCheck درس‌ها: correctIndex + prompt — کلید ترکیبی از شناسهٔ درس والد
  if (typeof record.correctIndex === 'number' && typeof record.prompt === 'string' && ownId) {
    const ccId = `${ownId}#conceptCheck`;
    if (!out.has(ccId)) {
      out.set(ccId, {
        id: ccId,
        bank,
        correctOption: record.correctIndex as number,
        explanation: typeof record.explanation === 'string' ? record.explanation : '',
        trapNote: '',
      });
    }
  }
  for (const [childKey, v] of Object.entries(record)) {
    // Record<string, T> مثل INITIAL_INTERACTIVE_LESSONS: کلید رکورد، شناسهٔ والد است
    const childContainer = ownId ?? (typeof childKey === 'string' && childKey.length > 0 && v && typeof v === 'object' && !Array.isArray(v) && typeof (v as Record<string, unknown>).id !== 'string' ? childKey : null);
    collectFromValue(v, bank, out, seen, childContainer);
  }
}

async function main(): Promise<void> {
  const banks: Array<[string, string]> = [
    ['konkorData', 'src/data/konkorData.ts'],
    ['yearlyKonkorExams', 'src/data/yearlyKonkorExams.ts'],
    ['examArchiveSourceVerified', 'src/data/phdResearchAdjudicatedKeys.ts'],
    ['phdExpansionContent', 'src/data/phdExpansionContent.ts'],
    ['referenceBooksRepo', 'src/data/referenceBooksRepo.ts'],
    ['comprehensiveCourseEncyclopedia', 'src/data/comprehensiveCourseEncyclopedia.ts'],
    ['bookChaptersRepo', 'src/data/bookChaptersRepo.ts'],
  ];

  const keys = new Map<string, ExtractedKey>();
  /** ترتیب رجیستری موجود حفظ می‌شود تا خروجی تازه فقط کلیدهای نو را اضافه کند. */
  const existingOrder = new Map<string, number>();

  // رجیستری موجود پایهٔ کار است: بانک‌های src/data پس از R-036 دیگر correctOption
  // ندارند، پس بازتولید بدون این پایه، کلیدهای تاریخی را پاک می‌کرد.
  const existingRegistryPath = path.resolve('apps/worker/src/data/client-bank-keys.server.ts');
  if (fs.existsSync(existingRegistryPath)) {
    for (const rawLine of fs.readFileSync(existingRegistryPath, 'utf8').split('\n')) {
      const line = rawLine.trim();
      if (!line.startsWith('{ id: ') || !line.endsWith('},')) continue;
      // ساختار رجیستری تک‌خطی و ثابت است؛ کلیدهای فیلد را به JSON استاندارد تبدیل می‌کنیم.
      const asJson = line
        .slice(0, -1)
        .replace(/([,\{]\s*)(id|bank|correctOption|explanation|trapNote): /g, '$1"$2": ');
      const entry = JSON.parse(asJson) as {
        id: string;
        bank: string;
        correctOption: number;
        explanation?: string;
        trapNote?: string;
      };
      if (!existingOrder.has(entry.id)) existingOrder.set(entry.id, existingOrder.size);
      keys.set(entry.id, {
        id: entry.id,
        bank: entry.bank,
        correctOption: entry.correctOption,
        explanation: entry.explanation ?? '',
        trapNote: entry.trapNote ?? '',
      });
    }
    console.log(`existing registry: ${keys.size} keys`);
  }

  // کلیدهای استخراج‌شده از بانک فقط وقتی اضافه می‌شوند که در رجیستری نباشند؛
  // رجیستری موجود مرجع تاریخی است و نباید با مشتق‌گیری دوباره بازنویسی شود.
  const fresh = new Map<string, ExtractedKey>();
  for (const [bank, rel] of banks) {
    const mod = await importBank(rel);
    const seen = new Set<unknown>();
    for (const exported of Object.values(mod)) collectFromValue(exported, bank, fresh, seen);
  }
  for (const [id, entry] of fresh) {
    if (!keys.has(id)) keys.set(id, entry);
  }

  // Canaryهای ماندگار برای SEC-010: رشته‌هایی که فقط در همین رجیستری سرور وجود
  // دارند و هیچ ارتباطی به سؤال واقعی ندارند؛ حضورشان در Bundle = نقض.
  const canaries = [
    {
      id: 'sec.canary.correct.0001',
      bank: 'security-canary',
      correctOption: 2,
      explanation: 'CANARY-EXPLANATION-R036-9f4c1a2b7d8e3f60',
      trapNote: 'CANARY-TRAPNOTE-R036-4e8d90a1c2b35f67',
    },
    {
      id: 'sec.canary.option.0002',
      bank: 'security-canary',
      correctOption: 0,
      explanation: 'CANARY-EXPLANATION-R036-a1b2c3d4e5f60718',
      trapNote: 'CANARY-TRAPNOTE-R036-b2c3d4e5f6071829',
    },
  ];
  for (const c of canaries) keys.set(c.id, c);

  // کلید سؤال‌های واردشده از متن دفترچه‌ها. این‌ها از شاهد کلید رسمی
  // (`content/exam-key-evidence`) ساخته می‌شوند و متن سؤال در src/data کلید ندارد (R-036).
  const archiveKeysPath = path.resolve('apps/worker/src/data/exam-archive-keys.json');
  if (fs.existsSync(archiveKeysPath)) {
    const archive = JSON.parse(fs.readFileSync(archiveKeysPath, 'utf8')) as {
      keys: Record<string, { correctOption: number; examYear: number; bookletQuestionNumber: number; source: string }>;
    };
    for (const [id, entry] of Object.entries(archive.keys)) {
      const existing = keys.get(id);
      if (existing) {
        // The registry already carries this key (historical or newly extracted).
        // Identical answers are a no-op; a conflicting answer is a real defect.
        if (existing.correctOption !== entry.correctOption) {
          throw new Error(
            `کلید متناقض برای ${id}: رجیستری=${existing.correctOption} آرشیو=${entry.correctOption}`,
          );
        }
        continue;
      }
      keys.set(id, {
        id,
        bank: 'examArchiveImported',
        correctOption: entry.correctOption,
        explanation: `کلید رسمی بازیابی‌شدهٔ آزمون ارشد ${entry.examYear}، سؤال ${entry.bookletQuestionNumber} (${entry.source}).`,
        trapNote: '',
      });
    }
  }

  // Independently reviewed answer-key adjudications override source-key conflicts.
  // Report options are one-based; runtime registry keys are zero-based.
  const adjudicationPath = path.resolve('content/exam-key-evidence/adjudicated-docx-conflicts-2026-12-01.json');
  if (fs.existsSync(adjudicationPath)) {
    const adjudication = JSON.parse(fs.readFileSync(adjudicationPath, 'utf8')) as {
      items: Array<{ id: string; disposition: string; reviewedCorrectOption: number | null; rationale?: string }>;
    };
    for (const item of adjudication.items) {
      if (item.disposition !== 'adjudicated' || typeof item.reviewedCorrectOption !== 'number') continue;
      const current = keys.get(item.id);
      if (!current) throw new Error(`Adjudicated key missing from registry: ${item.id}`);
      keys.set(item.id, { ...current, correctOption: item.reviewedCorrectOption - 1,
        explanation: `Independent adjudication 2026-12-01: option ${item.reviewedCorrectOption}. ${item.rationale ?? ''}` });
    }
  }

  // Owner-approved research (2026-12-24) overrides keys after old adjudication
  // and before bank explanation sync. Keys only; explanations stay with batches.
  const ownerLedgerPath = path.resolve('content/exam-key-evidence/owner-approved-research-decisions-20261224.json');
  if (fs.existsSync(ownerLedgerPath)) {
    const ownerLedger = JSON.parse(fs.readFileSync(ownerLedgerPath, 'utf8')) as {
      items: Array<{ id: string; target_correct_option: number }>;
    };
    for (const item of ownerLedger.items) {
      const current = keys.get(item.id);
      if (!current) {
        keys.set(item.id, {
          id: item.id,
          bank: 'ownerApprovedResearch',
          correctOption: item.target_correct_option,
          explanation: '',
          trapNote: '',
        });
      } else {
        keys.set(item.id, { ...current, correctOption: item.target_correct_option });
      }
    }
  }

  // همگام‌سازی توضیحات تشریحی از بانک‌های رسمی محتوا (content/questions/bank-official_traced_*.json).
  // بدون این گام، apply-explanation-batches.mts فقط JSON بانک را به‌روز می‌کرد اما
  // client-bank-keys.server.ts همچنان توضیح کوتاه/قدیمی src/data را برمی‌گرداند.
  // کلید پاسخ (correctOption) در این مرحله هرگز تغییر نمی‌کند و متن‌های خراب (????) رد می‌شوند.
  const officialBanks = [
    'content/questions/bank-official_traced_arshad.json',
    'content/questions/bank-official_traced_phd.json',
  ];
  let syncedExplanations = 0;
  let skippedCorruptExplanations = 0;
  let skippedKeyConflictExplanations = 0;
  for (const rel of officialBanks) {
    const abs = path.resolve(rel);
    if (!fs.existsSync(abs)) continue;
    const bankDoc = JSON.parse(fs.readFileSync(abs, 'utf8')) as {
      questions?: Array<{
        id: string;
        correctOption?: number;
        explanation?: string;
        trapNote?: string;
      }>;
    };
    for (const q of bankDoc.questions ?? []) {
      const current = keys.get(q.id);
      if (!current || current.bank === 'security-canary') continue;
      if (typeof q.correctOption === 'number' && Number.isInteger(q.correctOption) && q.correctOption !== current.correctOption) {
        skippedKeyConflictExplanations++;
        continue;
      }
      const nextExp = typeof q.explanation === 'string' ? q.explanation.trim() : '';
      if (!nextExp) continue;
      if (/\?{4,}/.test(nextExp)) {
        skippedCorruptExplanations++;
        continue;
      }
      // فقط وقتی توضیح بانک با توضیح فعلی متفاوت است و حداقل یکی از شروط
      // «طولانی‌تر بودن» یا «دارای ساختار هفت‌بخشی رسمی» را دارد، جایگزین می‌شود.
      const isStructuredSevenPart = nextExp.includes('پاسخ:') && nextExp.includes('مفهوم:') && nextExp.includes('تحلیل گزینه‌ها:');
      if (nextExp !== current.explanation.trim() && (isStructuredSevenPart || nextExp.length >= current.explanation.trim().length)) {
        keys.set(q.id, {
          ...current,
          explanation: nextExp,
          trapNote: typeof q.trapNote === 'string' && q.trapNote.trim().length > 0 ? q.trapNote.trim() : current.trapNote,
        });
        syncedExplanations++;
      }
    }
  }
  console.log(`official bank explanations synced: ${syncedExplanations} (corrupt skipped: ${skippedCorruptExplanations}, key conflict skipped: ${skippedKeyConflictExplanations})`);

  const orderOf = (id: string) => existingOrder.get(id) ?? Number.MAX_SAFE_INTEGER;
  const sorted = [...keys.values()].sort((a, b) => {
    const delta = orderOf(a.id) - orderOf(b.id);
    if (delta !== 0) return delta;
    return a.id < b.id ? -1 : 1;
  });
  const byBank = new Map<string, number>();
  for (const k of sorted) byBank.set(k.bank, (byBank.get(k.bank) ?? 0) + 1);

  const body = `/**
 * SERVER-ONLY — این فایل هرگز نباید به Bundle کلاینت import شود (R-036/R-025).
 *
 * تولیدشده توسط scripts/generate-answer-key-registry.mts در ${new Date().toISOString()}
 * منبع حقیقت کلیدها همان بانک‌های src/data است؛ این فایل فقط کلید را نگه می‌دارد.
 * Canaryها برای تست SEC-010 (اسکن Bundle) به‌صورت ثابت تولید می‌شوند.
 *
 * DO NOT EDIT BY HAND — regenerate.
 */

export interface ClientBankAnswerKey {
  id: string;
  bank: string;
  correctOption: number;
  explanation: string;
  trapNote: string;
}

/** شناسه‌های Canary برای اسکن Bundle (SEC-010). */
export const SECURITY_CANARY_IDS = ${JSON.stringify(canaries.map((c) => c.id))} as const;

export const CLIENT_BANK_ANSWER_KEYS: readonly ClientBankAnswerKey[] = [
${sorted.map((k) => `  { id: ${JSON.stringify(k.id)}, bank: ${JSON.stringify(k.bank)}, correctOption: ${k.correctOption}, explanation: ${JSON.stringify(k.explanation)}, trapNote: ${JSON.stringify(k.trapNote)} },`).join('\n')}
];

export const CLIENT_BANK_ANSWER_KEY_BY_ID: ReadonlyMap<string, ClientBankAnswerKey> =
  new Map(CLIENT_BANK_ANSWER_KEYS.map((k) => [k.id, k]));
`;

  const outDir = path.resolve('apps/worker/src/data');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'client-bank-keys.server.ts');
  fs.writeFileSync(outPath, body, 'utf8');
  const sha = createHash('sha256').update(body).digest('hex');

  const manifest = {
    generatedAt: new Date().toISOString(),
    registryPath: 'apps/worker/src/data/client-bank-keys.server.ts',
    registrySha256: sha,
    totalKeys: sorted.length,
    perBank: Object.fromEntries(byBank),
    canaryIds: canaries.map((c) => c.id),
    banks: banks.map(([bank, rel]) => ({ bank, sourcePath: rel })),
  };
  fs.writeFileSync(
    path.resolve('apps/worker/src/data/client-bank-keys.manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n',
    'utf8',
  );

  console.log(`registry generated: ${sorted.length} keys (${[...byBank].map(([b, n]) => `${b}=${n}`).join(', ')})`);
  console.log(`sha256: ${sha}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
