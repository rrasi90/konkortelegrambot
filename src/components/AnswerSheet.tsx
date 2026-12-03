import React, { useMemo } from 'react';
import { toFaDigits } from '../utils/persianDigits';
import {
  answerSheetSummary,
  buildAnswerSheetRows,
  firstFlaggedIndex,
  firstUnansweredIndex,
  jumpToRow,
} from '../lib/answerSheet';
import { Flag, SkipForward, CheckCircle2, XCircle } from 'lucide-react';

export interface AnswerSheetProps {
  title: string;
  questions: { id: string; number: number }[];
  answers: Record<string, number | null | undefined>;
  flags: Record<string, boolean>;
  activeIndex: number;
  onSelect: (index: number) => void;
  onToggleFlag: (questionId: string) => void;
  /** کلید هر سؤال فقط وقتی می‌آید که سرور آن را تأیید کرده باشد. */
  revealed?: Record<string, boolean>;
  correctOptions?: Record<string, number | null>;
}

/**
 * پاسخ‌برگ.
 *
 * سه وضعیت دارد: پاسخ‌داده، بی‌پاسخ و علامت‌دار. پرش به اولین بی‌پاسخ و اولین
 * علامت‌دار، همان کاری است که در جلسهٔ واقعی با مداد انجام می‌شود. کلید فقط
 * پس از تأیید سرور رنگ می‌گیرد و در غیر این صورت بی‌طرف می‌ماند.
 */
export const AnswerSheet: React.FC<AnswerSheetProps> = ({
  title,
  questions,
  answers,
  flags,
  activeIndex,
  onSelect,
  onToggleFlag,
  revealed = {},
  correctOptions = {},
}) => {
  const rows = useMemo(
    () => buildAnswerSheetRows(questions, answers, flags),
    [questions, answers, flags],
  );
  const summary = useMemo(() => answerSheetSummary(rows), [rows]);
  const activeRow = rows[activeIndex];

  const jump = (predicate: (row: (typeof rows)[number]) => boolean) => {
    const index = jumpToRow(rows, activeIndex, predicate);
    if (index >= 0) onSelect(index);
  };

  return (
    <div className="panel space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold text-slate-900 dark:text-white">{title}</h3>
        <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
          {toFaDigits(summary.answered)} پاسخ‌داده · {toFaDigits(summary.unanswered)} بی‌پاسخ
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={summary.unanswered === 0}
          onClick={() => {
            const index = firstUnansweredIndex(rows);
            if (index >= 0) onSelect(index);
          }}
          className="min-h-[44px] flex-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-bold text-amber-800 disabled:opacity-50 dark:text-amber-300"
        >
          <SkipForward className="ml-1 inline h-3.5 w-3.5" aria-hidden="true" />
          اولین بی‌پاسخ
        </button>
        <button
          type="button"
          disabled={summary.flagged === 0}
          onClick={() => jump((row) => row.flagged)}
          className="min-h-[44px] flex-1 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
        >
          <Flag className="ml-1 inline h-3.5 w-3.5" aria-hidden="true" />
          علامت‌دارها ({toFaDigits(summary.flagged)})
        </button>
      </div>

      <div className="grid max-h-[320px] grid-cols-5 gap-1.5 overflow-y-auto sm:grid-cols-6">
        {rows.map((row, index) => {
          const answer = answers[row.questionId];
          const serverKey = correctOptions[row.questionId];
          const isJudged =
            revealed[row.questionId] === true &&
            typeof serverKey === 'number' &&
            typeof answer === 'number';
          const isCorrect = isJudged && answer === serverKey;
          const isActive = index === activeIndex;
          return (
            <button
              key={row.questionId}
              type="button"
              onClick={() => onSelect(index)}
              aria-current={isActive ? 'true' : undefined}
              aria-label={`سؤال ${toFaDigits(row.number)}${
                row.status === 'unanswered' ? '، بی‌پاسخ' : '، پاسخ‌داده'
              }${row.flagged ? '، علامت‌دار' : ''}`}
              className={`relative min-h-[44px] rounded-lg border text-xs font-bold tabular-nums transition-colors ${
                isActive
                  ? 'border-[var(--brand)] bg-[var(--brand)]/10 text-slate-900 dark:text-white'
                  : isJudged
                    ? isCorrect
                      ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-500/50 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    : row.status === 'answered'
                      ? 'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100'
                      : 'border-dashed border-slate-300 bg-transparent text-slate-500 dark:border-slate-600 dark:text-slate-400'
              }`}
            >
              {toFaDigits(row.number)}
              {row.flagged && (
                <span
                  className="absolute left-0.5 top-0.5 text-amber-500"
                  aria-hidden="true"
                >
                  ●
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeRow && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--card-outline)] pt-2">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {activeRow.status === 'answered' ? (
              <CheckCircle2 className="ml-1 inline h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
            ) : (
              <XCircle className="ml-1 inline h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            )}
            سؤال {toFaDigits(activeRow.number)} در حال نمایش
          </span>
          <button
            type="button"
            onClick={() => onToggleFlag(activeRow.questionId)}
            className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold ${
              activeRow.flagged
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                : 'border-[var(--card-outline)] text-slate-600 dark:text-slate-300'
            }`}
          >
            <Flag className="ml-1 inline h-3.5 w-3.5" aria-hidden="true" />
            {activeRow.flagged ? 'برداشتن علامت' : 'علامت‌گذاری برای مرور'}
          </button>
        </div>
      )}

      {summary.unanswered > 0 && (
        <p className="text-[11px] leading-6 text-slate-500 dark:text-slate-400">
          پیش از پایان جلسه، با دکمهٔ «اولین بی‌پاسخ» همهٔ سؤال‌ها را ببین.
        </p>
      )}
    </div>
  );
};
