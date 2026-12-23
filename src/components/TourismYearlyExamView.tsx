import React, { useEffect, useMemo, useState } from 'react';
import { SectionHeader } from './ui';
import { MathText } from './MathText';
import { toFaDigits } from '../utils/persianDigits';
import { isSectionAllowedBySubjects, getUncoveredSubjectsForSections } from '../lib/subjectFilter';
import {
  PHD_TOURISM_2170_BOOKLETS,
  PHD_TOURISM_2170_DOCX_QUESTIONS,
} from '../data/phdTourism2170Docx';
import PHD_TOURISM_2170_EXPLANATIONS from '../data/phdTourism2170Explanations.json';
import type { KonkorCourseSectionId } from '../data/yearlyKonkorExams';

type TourismExplanationStatus =
  | 'independently_verified'
  | 'derived_verified'
  | 'derived_needs_review'
  | 'unresolved_after_research';

interface TourismExplanationRow {
  id: string;
  s: TourismExplanationStatus;
  a: number | null;
  r: string;
  qi: string;
  ce: string;
  steps: string[];
  opts: Array<{ n: number; c: string; r: string }>;
  takeaway: string;
  limits: string[];
}

const EXPLANATION_BY_ID = new Map<string, TourismExplanationRow>(
  (PHD_TOURISM_2170_EXPLANATIONS as TourismExplanationRow[]).map((row) => [row.id, row]),
);

const EXPLANATION_STATUS_META: Record<
  TourismExplanationStatus,
  { label: string; boxClass: string }
> = {
  independently_verified: {
    label: 'تحلیل مستقل (غیررسمی)',
    boxClass: 'border-[var(--success)] bg-[var(--success-soft)]',
  },
  derived_verified: {
    label: 'پاسخ استنتاجی دوپاس (غیررسمی)',
    boxClass: 'border-[var(--brand-border)] bg-[var(--brand-soft)]',
  },
  derived_needs_review: {
    label: 'استنتاجی، نیازمند بازبینی (غیررسمی)',
    boxClass: 'border-[var(--attention-border)] bg-[var(--paper)]',
  },
  unresolved_after_research: {
    label: 'پاسخ قطعی نشده',
    boxClass: 'border-[var(--card-outline)] bg-[var(--paper)]',
  },
};

const TOURISM_SECTIONS: { id: KonkorCourseSectionId; title: string }[] = [
  { id: 'tourism_research_methods', title: 'روش تحقیق و آمار' },
  { id: 'tourism_policy', title: 'اصول و مبانی خط‌مشی‌گذاری در گردشگری' },
  { id: 'tourism_planning_management', title: 'برنامه‌ریزی توسعه و مدیریت گردشگری' },
];

const TOURISM_YEARS = [
  ...new Set(
    PHD_TOURISM_2170_DOCX_QUESTIONS.map((question) => question.examYear).filter(
      (year): year is number => typeof year === 'number',
    ),
  ),
].sort((a, b) => b - a);

const TOURISM_SECTION_IDS = TOURISM_SECTIONS.map((section) => section.id);
const TOTAL_QUESTIONS = PHD_TOURISM_2170_DOCX_QUESTIONS.length;

interface TourismYearlyExamViewProps {
  selectedSubjectIds?: string[];
  initialYear?: number;
}

/**
 * نمای دفترچه‌های دکتری گردشگری (کد ۲۱۷۰، سال‌های ۱۳۹۶ تا ۱۴۰۵).
 *
 * سؤال‌ها از فایل‌های Word رسمی مالک استخراج شده‌اند و کلید رسمی ندارند؛
 * بنابراین این نما فقط برای مطالعه و تمرین بدون تصحیح است و هیچ درصد یا
 * پاسخ صحیح/غلطی محاسبه نمی‌کند.
 */
export const TourismYearlyExamView: React.FC<TourismYearlyExamViewProps> = ({
  selectedSubjectIds = [],
  initialYear,
}) => {
  const fallbackYear =
    initialYear && TOURISM_YEARS.includes(initialYear)
      ? initialYear
      : (TOURISM_YEARS[0] ?? 1405);
  const [selectedYear, setSelectedYear] = useState<number>(fallbackYear);
  const [selectedSection, setSelectedSection] = useState<KonkorCourseSectionId | 'all'>('all');
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
  const [selections, setSelections] = useState<Record<string, number>>({});
  const [revealedQuestions, setRevealedQuestions] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (initialYear && TOURISM_YEARS.includes(initialYear)) {
      setSelectedYear(initialYear);
      setActiveQuestionIndex(0);
    }
  }, [initialYear]);

  useEffect(() => {
    if (
      selectedSection !== 'all' &&
      !isSectionAllowedBySubjects(selectedSection, selectedSubjectIds)
    ) {
      setSelectedSection('all');
    }
  }, [selectedSubjectIds, selectedSection]);

  const uncoveredSubjects = useMemo(
    () => getUncoveredSubjectsForSections(selectedSubjectIds, TOURISM_SECTION_IDS),
    [selectedSubjectIds],
  );

  const countByYear = useMemo(() => {
    const map: Record<number, number> = {};
    for (const question of PHD_TOURISM_2170_DOCX_QUESTIONS) {
      if (typeof question.examYear !== 'number') continue;
      if (!isSectionAllowedBySubjects(question.courseSectionId, selectedSubjectIds)) continue;
      map[question.examYear] = (map[question.examYear] ?? 0) + 1;
    }
    return map;
  }, [selectedSubjectIds]);

  const sectionCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const question of PHD_TOURISM_2170_DOCX_QUESTIONS) {
      if (question.examYear !== selectedYear) continue;
      if (!isSectionAllowedBySubjects(question.courseSectionId, selectedSubjectIds)) continue;
      map[question.courseSectionId] = (map[question.courseSectionId] ?? 0) + 1;
    }
    return map;
  }, [selectedYear, selectedSubjectIds]);

  const questionsOfYear = useMemo(
    () =>
      PHD_TOURISM_2170_DOCX_QUESTIONS.filter((question) => {
        if (question.examYear !== selectedYear) return false;
        if (!isSectionAllowedBySubjects(question.courseSectionId, selectedSubjectIds)) return false;
        if (selectedSection !== 'all' && question.courseSectionId !== selectedSection) return false;
        return true;
      }).sort(
        (a, b) =>
          (b.examYear ?? 0) - (a.examYear ?? 0) ||
          a.bookletQuestionNumber - b.bookletQuestionNumber,
      ),
    [selectedYear, selectedSection, selectedSubjectIds],
  );

  const booklet = PHD_TOURISM_2170_BOOKLETS.find((item) => item.year === selectedYear);
  const safeIndex = Math.min(activeQuestionIndex, Math.max(0, questionsOfYear.length - 1));
  const currentQuestion = questionsOfYear[safeIndex];
  const chosenOption = currentQuestion ? selections[currentQuestion.id] : undefined;
  const currentExplanation = currentQuestion ? EXPLANATION_BY_ID.get(currentQuestion.id) : undefined;
  const explanationRevealed = currentQuestion
    ? Boolean(revealedQuestions[currentQuestion.id])
    : false;

  const chooseYear = (year: number) => {
    setSelectedYear(year);
    setActiveQuestionIndex(0);
  };

  const chooseSection = (section: KonkorCourseSectionId | 'all') => {
    setSelectedSection(section);
    setActiveQuestionIndex(0);
  };

  return (
    <div className="space-y-4 pb-20">
      <SectionHeader title="کنکور دکتری گردشگری" accent="var(--ael-accent-blue)" />

      <div className="glass space-y-1 p-3.5 text-xs leading-6 text-[var(--text-2)]">
        <p>
          <strong className="text-[var(--text)]">
            {toFaDigits(TOTAL_QUESTIONS)} سؤال
          </strong>{' '}
          از ده دفترچهٔ رسمی دکتری گردشگری (کد ۲۱۷۰، سال‌های ۱۳۹۶ تا ۱۴۰۵) از فایل‌های Word
          مالک ثبت شده است.
        </p>
        <p>
          کلید رسمی این دفترچه‌ها در منابع بررسی‌شده در دسترس نیست. پاسخ‌ها و توضیح‌های این
          بخش با دو مرحله استنتاج مستقل و بازبینی چندایجنتی ساخته شده‌اند، غیررسمی‌اند و
          جایگزین کلید سازمان سنجش نمی‌شوند؛ این بخش برای مطالعه و تمرین بدون تصحیح
          خودکار است و درصد یا پاسخ صحیح محاسبه نمی‌شود.
        </p>
      </div>

      {selectedSubjectIds.length > 0 && uncoveredSubjects.length > 0 && (
        <div className="glass p-3.5 text-xs leading-6 text-[var(--text-2)]">
          برای این درس‌های انتخابی در بانک گردشگری سؤالی ثبت نشده است:{' '}
          <span className="font-bold text-[var(--text)]">{uncoveredSubjects.join('، ')}</span>
        </div>
      )}

      <div className="space-y-2">
        <div className="text-xs font-bold text-[var(--text-2)]">سال دفترچه</div>
        <div className="flex flex-wrap gap-1.5">
          {TOURISM_YEARS.map((year) => {
            const count = countByYear[year] ?? 0;
            const active = selectedYear === year;
            return (
              <button
                key={year}
                type="button"
                onClick={() => chooseYear(year)}
                disabled={count === 0}
                aria-pressed={active}
                className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold tabular-nums cursor-pointer disabled:opacity-40 ${
                  active
                    ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-ink)]'
                    : 'border-[var(--card-outline)] bg-[var(--paper)] text-[var(--text-2)]'
                }`}
              >
                {toFaDigits(year)} · {toFaDigits(count)} سؤال
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="text-xs font-bold text-[var(--text-2)]">بخش درس</div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => chooseSection('all')}
            aria-pressed={selectedSection === 'all'}
            className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold cursor-pointer ${
              selectedSection === 'all'
                ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-ink)]'
                : 'border-[var(--card-outline)] bg-[var(--paper)] text-[var(--text-2)]'
            }`}
          >
            همه بخش‌ها
          </button>
          {TOURISM_SECTIONS.map((section) => {
            const count = sectionCounts[section.id] ?? 0;
            const active = selectedSection === section.id;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => chooseSection(section.id)}
                disabled={count === 0}
                aria-pressed={active}
                className={`min-h-[44px] rounded-xl border px-3 text-right text-xs font-bold leading-5 cursor-pointer disabled:opacity-40 ${
                  active
                    ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-ink)]'
                    : 'border-[var(--card-outline)] bg-[var(--paper)] text-[var(--text-2)]'
                }`}
              >
                {section.title} · {toFaDigits(count)}
              </button>
            );
          })}
        </div>
      </div>

      {booklet && (
        <p className="text-[11px] leading-5 text-[var(--text-3)]">
          دفترچهٔ {toFaDigits(selectedYear)} · کد کنترل{' '}
          <bdi dir="ltr">{booklet.bookletControlCode}</bdi> ·{' '}
          {toFaDigits(booklet.totalQuestionsInBooklet)} سؤال · کلید رسمی:{' '}
          {toFaDigits(booklet.docxKeyCount)}
        </p>
      )}

      {questionsOfYear.length === 0 || !currentQuestion ? (
        <div className="glass p-6 text-center space-y-2">
          <div className="text-sm font-bold text-[var(--text)]">
            برای این سال و بخش سؤالی در دسترس نیست
          </div>
          <p className="text-xs leading-6 text-[var(--text-2)]">
            سال یا بخش دیگری را انتخاب کنید یا از بخش تنظیمات درس‌های گردشگری را انتخاب
            کنید.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="glass space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-3)]">
              <span>
                سؤال {toFaDigits(currentQuestion.bookletQuestionNumber)} ·{' '}
                {currentQuestion.courseSectionTitle}
              </span>
              <span className="rounded-full border border-[var(--attention-border)] px-2 py-0.5 font-bold text-[var(--attention)]">
                بدون کلید رسمی
              </span>
            </div>

            <div className="text-sm leading-7 text-[var(--text)]">
              <MathText text={currentQuestion.text} />
            </div>

            <div className="grid grid-cols-1 gap-2">
              {currentQuestion.options.map((option, optionIndex) => {
                const chosen = chosenOption === optionIndex;
                const isDerivedAnswer =
                  explanationRevealed && currentExplanation?.a === optionIndex + 1;
                return (
                  <button
                    key={`${currentQuestion.id}-${optionIndex}`}
                    type="button"
                    onClick={() =>
                      setSelections((previous) => ({
                        ...previous,
                        [currentQuestion.id]: optionIndex,
                      }))
                    }
                    aria-pressed={chosen}
                    className={`flex min-h-[44px] w-full items-start gap-2 rounded-xl border p-3 text-right text-sm leading-6 transition-colors cursor-pointer ${
                      isDerivedAnswer
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)] font-bold text-[var(--text)]'
                        : chosen
                          ? 'border-[var(--brand)] bg-[var(--paper)] font-bold text-[var(--text)]'
                          : 'border-[var(--card-outline)] bg-[var(--paper)] text-[var(--text-2)]'
                    }`}
                  >
                    <span className="shrink-0 font-bold text-[var(--text-3)]">
                      {toFaDigits(optionIndex + 1)})
                    </span>
                    <span className="min-w-0 flex-1">
                      <MathText text={option} />
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-0.5 text-[11px] font-bold">
                      {chosen && (
                        <span className="text-[var(--brand)]">انتخاب شما</span>
                      )}
                      {isDerivedAnswer && (
                        <span className="text-[var(--brand)]">پاسخ استنتاجی</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {currentExplanation && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() =>
                    setRevealedQuestions((previous) => ({
                      ...previous,
                      [currentQuestion.id]: !previous[currentQuestion.id],
                    }))
                  }
                  aria-expanded={explanationRevealed}
                  className="cta-secondary min-h-[44px] px-4 text-xs font-bold"
                >
                  {explanationRevealed
                    ? 'پنهان کردن پاسخ و توضیح'
                    : 'نمایش پاسخ استنتاجی و توضیح'}
                </button>

                {explanationRevealed && (
                  <div
                    className={`space-y-3 rounded-xl border p-4 text-sm leading-7 text-[var(--text)] ${EXPLANATION_STATUS_META[currentExplanation.s].boxClass}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold">
                        {EXPLANATION_STATUS_META[currentExplanation.s].label}
                      </span>
                      <span className="text-xs font-bold text-[var(--text-2)]">
                        {currentExplanation.a === null
                          ? 'پاسخ قطعی ندارد'
                          : `گزینهٔ ${toFaDigits(currentExplanation.a)}`}
                      </span>
                    </div>

                    {currentExplanation.r && (
                      <p className="text-sm font-bold leading-7">
                        <MathText text={currentExplanation.r} />
                      </p>
                    )}

                    {currentExplanation.qi && (
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-[var(--text-2)]">تفسیر سؤال</div>
                        <p className="text-sm leading-7">
                          <MathText text={currentExplanation.qi} />
                        </p>
                      </div>
                    )}

                    {currentExplanation.ce && (
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-[var(--text-2)]">شرح مفهوم</div>
                        <p className="text-sm leading-7">
                          <MathText text={currentExplanation.ce} />
                        </p>
                      </div>
                    )}

                    {currentExplanation.steps.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-[var(--text-2)]">گام‌های استدلال</div>
                        <ol className="list-decimal space-y-1 pr-5 text-sm leading-7">
                          {currentExplanation.steps.map((step, stepIndex) => (
                            <li key={`${currentQuestion.id}-step-${stepIndex}`}>
                              <MathText text={step} />
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {currentExplanation.opts.some((opt) => opt.c === 'supported') && (
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-[var(--text-2)]">تحلیل گزینه‌ها</div>
                        <ul className="space-y-1.5 text-sm leading-7">
                          {currentExplanation.opts
                            .filter((opt) => opt.c === 'supported')
                            .map((opt) => (
                              <li key={`${currentQuestion.id}-opt-${opt.n}`}>
                                <span className="font-bold">گزینهٔ {toFaDigits(opt.n)}: </span>
                                <MathText text={opt.r} />
                              </li>
                            ))}
                        </ul>
                      </div>
                    )}

                    {currentExplanation.takeaway && (
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-[var(--text-2)]">نکتهٔ آزمون</div>
                        <p className="text-sm leading-7">
                          <MathText text={currentExplanation.takeaway} />
                        </p>
                      </div>
                    )}

                    {currentExplanation.limits.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-xs font-bold text-[var(--text-2)]">محدودیت‌ها</div>
                        <ul className="list-disc space-y-1 pr-5 text-xs leading-6 text-[var(--text-2)]">
                          {currentExplanation.limits.map((limit, limitIndex) => (
                            <li key={`${currentQuestion.id}-limit-${limitIndex}`}>
                              <MathText text={limit} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <p className="text-[11px] leading-5 text-[var(--text-3)]">
                      این توضیح غیررسمی است و کلید رسمی آزمون در دسترس نیست؛ انتخاب شما
                      همچنان تصحیح نمی‌شود.
                    </p>
                  </div>
                )}
              </div>
            )}

            <p className="text-[11px] leading-5 text-[var(--text-3)]">
              پاسخ‌های انتخابی شما فقط برای مرور شخصی روی همین دستگاه می‌مانند و تصحیح
              نمی‌شوند.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setActiveQuestionIndex((index) => Math.max(0, index - 1))}
              disabled={safeIndex <= 0}
              className="cta-secondary min-h-[44px] px-4 text-xs font-bold disabled:opacity-40"
            >
              سؤال قبلی
            </button>
            <span className="text-xs tabular-nums text-[var(--text-2)]">
              {toFaDigits(safeIndex + 1)} از {toFaDigits(questionsOfYear.length)}
            </span>
            <button
              type="button"
              onClick={() =>
                setActiveQuestionIndex((index) =>
                  Math.min(questionsOfYear.length - 1, index + 1),
                )
              }
              disabled={safeIndex >= questionsOfYear.length - 1}
              className="cta-secondary min-h-[44px] px-4 text-xs font-bold disabled:opacity-40"
            >
              سؤال بعدی
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
