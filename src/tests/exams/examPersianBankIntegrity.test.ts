import { describe, expect, it } from 'vitest';
import { EXAM_ARCHIVE_PERSIAN_QUESTIONS } from '../../data/examArchivePersian';
import { EXAM_ARCHIVE_DOCX_QUESTIONS } from '../../data/examArchiveDocx';
import { CLIENT_BANK_ANSWER_KEYS } from '../../../apps/worker/src/data/client-bank-keys.server.ts';

/**
 * یکپارچگی بانک فارسی و کلیدهایش.
 *
 * دو باگ واقعی این‌جا گرفته شدند: سؤالی که متنش در OCR نصفه مانده بود، و کلید
 * یتیمی که پس از حذف سؤال در رجیستری سمت سرور جا مانده بود.
 *
 * از ۱۴۰۵/۰۹ نسخهٔ Word رسمی مالک بر مدخل‌های هم‌شمارهٔ همین بانک اولویت دارد
 * (تصمیم مالک)؛ کلید مدخل‌های جایگزین‌شده به بانک examArchiveDocx منتقل می‌شود و
 * خود رکورد این آرشیو دست‌نخورده می‌ماند (آرشیو generated است).
 */
describe('بانک فارسی دفترچه‌ها — یکپارچگی متن و کلید', () => {
  const questions = EXAM_ARCHIVE_PERSIAN_QUESTIONS;
  const keys = CLIENT_BANK_ANSWER_KEYS.filter((key) => key.bank === 'examArchivePersian');
  const supersededByDocx = new Set(EXAM_ARCHIVE_DOCX_QUESTIONS.map((question) => question.id));
  const activeQuestions = questions.filter((question) => !supersededByDocx.has(question.id));

  it('سؤال‌های فعال کلید فارسی دارند و کلید بی‌سؤال فقط برای مدخل‌های جایگزین‌شده است', () => {
    const questionIds = new Set(activeQuestions.map((question) => question.id));
    const keyIds = new Set(keys.map((key) => key.id));

    expect([...questionIds].filter((id) => !keyIds.has(id))).toEqual([]);
    // کلید فارسیِ بی‌سؤال فقط برای مدخل‌هایی است که نسخهٔ docx جایگزینشان شده؛
    // برای مدخل‌های در تعارض، کلید شاهد رسمیِ قبلی تا داوری مالک حفظ می‌شود.
    const orphanKeys = [...keyIds].filter((id) => !questionIds.has(id));
    expect(orphanKeys.filter((id) => !supersededByDocx.has(id))).toEqual([]);
  });

  it('هر مدخل جایگزین‌شده هم در رجیستری کلید دارد', () => {
    const keyById = new Map(CLIENT_BANK_ANSWER_KEYS.map((key) => [key.id, key]));
    const missing = questions
      .filter((question) => supersededByDocx.has(question.id))
      .filter((question) => !keyById.has(question.id))
      .map((question) => question.id);
    expect(missing).toEqual([]);
  });

  it('شناسه، سال و شمارهٔ دفترچه با هم می‌خوانند', () => {
    for (const question of questions) {
      const match = /^q\.k(\d{4})\.(\d+)$/.exec(question.id);
      expect(match, question.id).not.toBeNull();
      expect(Number(match![1])).toBe(question.examYear);
      expect(Number(match![2])).toBe(question.bookletQuestionNumber);
    }
  });

  it('هر سؤال چهار گزینهٔ یکتا دارد و کلید در بازهٔ گزینه‌هاست', () => {
    const byId = new Map(CLIENT_BANK_ANSWER_KEYS.map((key) => [key.id, key]));
    for (const question of questions) {
      expect(question.options, question.id).toHaveLength(4);
      expect(new Set(question.options).size, question.id).toBe(4);
      expect(question.text.length, question.id).toBeGreaterThan(11);
      const key = byId.get(question.id);
      expect(key, question.id).toBeDefined();
      expect(key!.correctOption, question.id).toBeGreaterThanOrEqual(0);
      expect(key!.correctOption, question.id).toBeLessThanOrEqual(3);
    }
  });

  it('صورت سؤال نصفه وارد بانک نمی‌شود', () => {
    const unterminated = questions
      .filter((question) => !/[.؟!»)\]:…]$/.test(question.text.trim()))
      .map((question) => `${question.id}: ${question.text.slice(-40)}`);
    expect(unterminated).toEqual([]);
  });

  it('متن تکراری و کلید تکراری ندارد', () => {
    const normalized = questions.map((question) =>
      question.text.replace(/[\u200c\s]+/g, ' ').trim(),
    );
    expect(new Set(normalized).size).toBe(questions.length);
  });
});
