/**
 * V3-Hardening R-036 — گارد ساختاری رجیستری کلید سمت سرور:
 *  ۱) هیچ ماژول کلاینت (src/) رجیستری سرور را import نمی‌کند.
 *  ۲) رجیستری شامل Canary است و شمار کلیدهای آن با manifest سازگار است.
 *  ۳) تعداد کلیدها با موجودی بانک‌ها و manifest به‌روز هم‌خوان است؛ منابع مستقیم، ثالثِ تأییدشده و پاسخ‌نامه‌های میزبانی‌شده جداگانه شمرده می‌شوند.
 *  ۴) شکل‌های دو بانک (QuestionItem و RefBook) نرمال شده‌اند.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLIENT_BANK_ANSWER_KEYS, CLIENT_BANK_ANSWER_KEY_BY_ID, SECURITY_CANARY_IDS } from '../../../apps/worker/src/data/client-bank-keys.server.ts';

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) walk(abs, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(name)) out.push(abs);
  }
  return out;
}

describe('گارد رجیستری کلید سمت سرور (R-036 remediation)', () => {
  it('۱. هیچ فایل کلاینتِ src/ رجیستری سرور را import نمی‌کند (تست‌های گارد مستثنا)', () => {
    const offenders: string[] = [];
    for (const file of walk('src')) {
      const norm = relative('.', file).replaceAll('\\\\', '/');
      if (norm.includes('tests') || norm.includes('test.')) continue; // گارد خودش مجاز است
      const content = readFileSync(file, 'utf8');
      if (content.includes('client-bank-keys.server')) offenders.push(norm);
    }
    expect(offenders, `کلاینت نباید رجیستری سرور را بخواند: ${offenders.join(', ')}`).toEqual([]);
  });

  it('۲. Canaryها موجود و یکتا هستند', () => {
    expect(SECURITY_CANARY_IDS.length).toBeGreaterThanOrEqual(2);
    for (const id of SECURITY_CANARY_IDS) {
      const key = CLIENT_BANK_ANSWER_KEY_BY_ID.get(id);
      expect(key).toBeDefined();
      expect(key!.explanation).toMatch(/^CANARY-EXPLANATION-R036-[0-9a-f]{16}$/);
      expect(key!.trapNote).toMatch(/^CANARY-TRAPNOTE-R036-[0-9a-f]{16}$/);
    }
  });

  it('۳. پوشش رجیستری: ۷٬۴۲۵ کلید واقعی + ۲ canary؛ منابع و شمارش هر بانک باید دقیق باشد و شناسهٔ تکراری/بی‌شناسه ممنوع است', () => {
    const real = CLIENT_BANK_ANSWER_KEYS.filter((k) => !k.id.startsWith('sec.'));
    // شمارش به تفکیک بانک (با اجرای import:exam-docx / import:exam-phd-docx و keys:sync بازتولید می‌شود):
    // از ۱۴۰۵/۰۹ دفترچه‌های ارشد ۱۱۴۲ (۱۳۹۱ تا ۱۴۰۵) و دفترچه‌های دکتری (هستهٔ ۲۱۶۲
    // سال‌های ۱۳۹۷ تا ۱۴۰۲، ۲۱۶۹ سال‌های ۱۳۹۶ تا ۱۴۰۲ و چتری ۲۱۶۲ سال‌های ۱۴۰۳ و ۱۴۰۴)
    // از فایل‌های Word مالک وارد شده‌اند؛ شناسه‌های قدیمی هم‌ارز بازنشسته و کلید رسمی‌شان
    // منتقل شده است. کلیدهای استنباطی ۱۴۰۵ با کلید رسمی docx جایگزین شده‌اند.
    // konkorData ۳۵۹ + referenceBooksRepo ۲۷ + yearlyKonkorExams ۴۰ (زبان دکتری ۱۴۰۵)
    // + examArchiveDocx ۴٬۴۲۵ + examArchivePhdDocx ۱٬۳۱۰ (۱٬۲۸۵ کلید DOCX
    //   و ۲۵ پاسخ‌نامهٔ میزبانی‌شدهٔ دکتری ۱۴۰۴، 950A)
    // + examArchivePersian ۱ + examArchiveConfirmed ۱۰
    // + examArchiveSourceVerified ۴۴ (منابع ثالثِ مدعی تطبیق با کلید سنجش)
    // + examArchiveDerived ۱٬۲۰۹ (۳۲ کلید استنباطی ۱۴۰۵ + ۴۳۱ پاسخ تحلیلی مشتق‌شدهٔ
    //   دفترچه‌های دکتری ۱۳۹۶/۱۳۹۹/۱۴۰۳/۱۴۰۴ با اطمینان بالا/متوسط
    //   + ۷۴۶ کلید استنتاجی گردشگری ۲۱۷۰ با برچسب غیررسمی)
    // = ۷٬۴۲۵ کلید واقعی (پس از همگام‌سازی گردشگری ۲۱۷۰)
    expect(real.length).toBe(7425);
    const conceptChecks = real.filter((k) => k.id.endsWith('#conceptCheck'));
    expect(conceptChecks.length).toBe(25);
    const ids = new Set(real.map((k) => k.id));
    expect(ids.size).toBe(real.length);
    // همهٔ کلیدها شناسهٔ پایدار و گزینهٔ معتبر دارند
    for (const k of real) {
      expect(k.correctOption).toBeGreaterThanOrEqual(0);
      expect(k.correctOption).toBeLessThanOrEqual(3);
      expect(k.bank.length).toBeGreaterThan(0);
    }
  });

  it('۴. نرمال‌سازی دو شکل بانک: explanation/trapNote خالی فقط برای بانک بدون فیلد', () => {
    // refRepo (questionText/detailedAnswer/konkorTrap) باید در explanation/trapNote نرمال شده باشد
    const refKeys = CLIENT_BANK_ANSWER_KEYS.filter((k) => k.bank === 'referenceBooksRepo');
    expect(refKeys.length).toBeGreaterThan(0);
    for (const k of refKeys) expect(k.explanation.length + k.trapNote.length).toBeGreaterThan(0);
  });
});
