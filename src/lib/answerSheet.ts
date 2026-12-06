/**
 * پاسخ‌برگ به‌صورت داده.
 *
 * پیش از این، شماره‌های دفترچه فقط یک نوار عددی بودند و کاربر نمی‌دانست چه
 * چیزی بی‌پاسخ مانده یا کدام سؤال را علامت زده است. این ماژول وضعیت هر
 * شماره را از پاسخ‌ها و علامت‌ها می‌سازد؛ هیچ منطق درسی در آن نیست.
 */

export interface AnswerSheetQuestion {
  id: string;
  number: number;
}

export type AnswerSheetStatus = 'answered' | 'unanswered';

export interface AnswerSheetRow {
  questionId: string;
  number: number;
  status: AnswerSheetStatus;
  flagged: boolean;
}

export interface AnswerSheetSummary {
  total: number;
  answered: number;
  unanswered: number;
  flagged: number;
}

/**
 * وضعیت هر سؤال را می‌سازد. پاسخ `null` یا `undefined` یعنی بی‌پاسخ؛ عدد صفر
 * یک گزینهٔ معتبر است و نباید با بی‌پاسخ اشتباه شود.
 */
export function buildAnswerSheetRows(
  questions: AnswerSheetQuestion[],
  answers: Record<string, number | null | undefined>,
  flags: Record<string, boolean> = {},
): AnswerSheetRow[] {
  return questions.map((question) => {
    const answer = answers[question.id];
    return {
      questionId: question.id,
      number: question.number,
      status: typeof answer === 'number' ? 'answered' : 'unanswered',
      flagged: flags[question.id] === true,
    };
  });
}

export function answerSheetSummary(rows: AnswerSheetRow[]): AnswerSheetSummary {
  return {
    total: rows.length,
    answered: rows.filter((row) => row.status === 'answered').length,
    unanswered: rows.filter((row) => row.status === 'unanswered').length,
    flagged: rows.filter((row) => row.flagged).length,
  };
}

export function firstUnansweredIndex(rows: AnswerSheetRow[]): number {
  return rows.findIndex((row) => row.status === 'unanswered');
}

export function firstFlaggedIndex(rows: AnswerSheetRow[]): number {
  return rows.findIndex((row) => row.flagged);
}

/**
 * پرش به سؤال بعدی یا قبلی با یک فیلتر مشخص.
 *
 * جست‌وجو حلقه‌ای است تا از انتهای فهرست به ابتدای آن برگردد؛ نبود مورد
 * منطبق، همان شاخص فعلی را برمی‌گرداند تا کلیک بی‌اثر نماند.
 */
export function jumpToRow(
  rows: AnswerSheetRow[],
  currentIndex: number,
  predicate: (row: AnswerSheetRow) => boolean,
  direction: 1 | -1 = 1,
): number {
  if (rows.length === 0) return -1;
  for (let step = 1; step <= rows.length; step += 1) {
    const index = (currentIndex + direction * step + rows.length * 2) % rows.length;
    if (predicate(rows[index])) return index;
  }
  return currentIndex;
}

export function unansweredRows(rows: AnswerSheetRow[]): AnswerSheetRow[] {
  return rows.filter((row) => row.status === 'unanswered');
}

export function flaggedRows(rows: AnswerSheetRow[]): AnswerSheetRow[] {
  return rows.filter((row) => row.flagged);
}
