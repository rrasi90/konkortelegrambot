import type { YearlyKonkorQuestion } from './yearlyKonkorExams';

/**
 * Supplemental question recovered from a published answer page because the owner Word import
 * omitted booklet question 286 for master's management 1401. It is not represented as a raw
 * owner-DOCX transcription; the provenance is explicit for later primary-PDF verification.
 */
export const EXAM_ARCHIVE_RESEARCH_SUPPLEMENT: YearlyKonkorQuestion[] = [
  {
    id: 'q.k1401.286',
    nodeId: 'ind.pom_eoq_mrp',
    examYear: 1401,
    examLevel: 'ارشد',
    bookletQuestionNumber: 286,
    courseSectionId: 'production',
    courseSectionTitle: 'مدیریت تولید',
    designedFromTextbook: 'Supplement from published 1401 management question page; verify against original Sanjesh PDF before treating as owner-source transcription',
    sourceReference: 'کنکور ارشد مدیریت ۱۴۰۱ (کد ۱۱۴۲) — سؤال ۲۸۶ — متن و پاسخ از صفحه سؤال ثالث؛ فایل Word مالک این شماره را نداشت؛ صفحه مدعی تطبیق پاسخ با کلید رسمی است',
    text: 'کدام مورد درست است؟',
    options: [
      'فن پرت و سی‌پی‌ام در مدل‌های تصمیم‌گیری کاربرد دارند.',
      'فن سی‌پی‌ام تغییرات زمانی همراه با زمان مورد انتظار را تخمین می‌زند.',
      'فن پرت به‌طور مشخص زمان مورد انتظار یک پروژه را تعیین می‌کند.',
      'فن پرت با مسئله عدم اطمینان زمانی، مستقیم‌تر از فن سی‌پی‌ام برخورد می‌کند.',
    ],
    expectedTimeMs: 80000,
  },
];
