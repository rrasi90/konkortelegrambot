import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, ListChecks, Plus, Trash2, Upload } from 'lucide-react';
import { FLASHCARD_COURSES } from '../data/flashcards';
import { ContentReportButton } from './ContentReportButton';
import { DECK_STATS } from '../data/flashcardDeck';
import {
  addUserFlashcard,
  addUserQuestion,
  commitImportedCards,
  loadUserFlashcards,
  parseFlashcardImport,
  removeUserFlashcard,
  serializeFlashcardBackup,
  USER_FLASHCARDS_EVENT,
  type UserFlashcard,
} from '../utils/userFlashcards';
import type { CardLayer } from '../data/flashcardDeck';
import { GlassSelect } from './ui/glass-select';
import { Segmented } from './ui';
import { toFaDigits } from '../utils/persianDigits';

type ComposerMode = 'card' | 'question';

const MODE_OPTIONS: Array<{ id: ComposerMode; label: string }> = [
  { id: 'card', label: 'ثبت کارت جدید' },
  { id: 'question', label: 'ثبت سؤال جدید' },
];

const LAYER_HINT: Record<CardLayer, string> = {
  L1: 'یادآوری: تعریف، فکت یا فرمول کوتاه.',
  L2: 'فهم: چرا، رابطه یا مقایسه.',
  L3: 'مرز: استثنا، محدودیت یا شرایط شکست.',
};

const EMPTY_OPTIONS = ['', '', '', ''];

export const PersonalFlashcardsView: React.FC = () => {
  const [cards, setCards] = useState<UserFlashcard[]>(() => loadUserFlashcards());
  const [mode, setMode] = useState<ComposerMode>('card');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [extra, setExtra] = useState('');
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(EMPTY_OPTIONS);
  const [correctOption, setCorrectOption] = useState<number | null>(null);
  const [explanation, setExplanation] = useState('');
  const [courseId, setCourseId] = useState('mkt');
  const [layer, setLayer] = useState<CardLayer>('L1');
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importPreview, setImportPreview] = useState<UserFlashcard[]>([]);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const courseOptions = useMemo(
    () => FLASHCARD_COURSES.map((course) => ({ id: course.id, title: course.title })),
    [],
  );

  const refresh = () => setCards(loadUserFlashcards());

  useEffect(() => {
    const onChange = () => refresh();
    window.addEventListener(USER_FLASHCARDS_EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(USER_FLASHCARDS_EVENT, onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);

  const handleAddCard = () => {
    const result = addUserFlashcard({ front, back, extra, courseId, layer });
    if (result.errors.length > 0) {
      setErrors(result.errors);
      setNotice(null);
      return;
    }
    setErrors([]);
    setNotice('کارت ذخیره شد و در جلسهٔ مرور بعدی می‌آید.');
    setFront('');
    setBack('');
    setExtra('');
    refresh();
  };

  const handleAddQuestion = () => {
    if (correctOption === null) {
      setErrors(['گزینهٔ درست را مشخص کن.']);
      setNotice(null);
      return;
    }
    const result = addUserQuestion({ question, options, correctOption, explanation, courseId });
    if (result.errors.length > 0) {
      setErrors(result.errors);
      setNotice(null);
      return;
    }
    setErrors([]);
    setNotice('سؤال ذخیره شد و در جلسهٔ مرور بعدی می‌آید.');
    setQuestion('');
    setOptions(EMPTY_OPTIONS);
    setCorrectOption(null);
    setExplanation('');
    refresh();
  };

  const handleDelete = (id: string) => {
    removeUserFlashcard(id);
    setNotice('کارت حذف شد.');
    refresh();
  };

  const handlePreviewImport = () => {
    const result = parseFlashcardImport(importText, courseId, layer);
    setImportPreview(result.cards);
    setImportErrors(result.errors);
    setNotice(null);
  };

  const handleCommitImport = () => {
    if (importPreview.length === 0) return;
    commitImportedCards(importPreview);
    setNotice(`${toFaDigits(importPreview.length)} کارت وارد شد.`);
    setImportPreview([]);
    setImportText('');
    setImportErrors([]);
    setImportOpen(false);
    refresh();
  };

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 2_000_000) {
      setImportErrors(['فایل بزرگ‌تر از ۲ مگابایت است؛ یک فایل کوچک‌تر انتخاب کن.']);
      return;
    }
    const text = await file.text();
    setImportText(text);
    const result = parseFlashcardImport(text, courseId, layer);
    setImportPreview(result.cards);
    setImportErrors(result.errors);
    setNotice(null);
  };

  const handleExport = () => {
    if (cards.length === 0) return;
    const blob = new Blob([serializeFlashcardBackup(cards)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ael-flashcards-backup.json';
    link.click();
    URL.revokeObjectURL(url);
    setNotice('پشتیبان کارت‌ها ساخته شد.');
  };

  const setOptionAt = (index: number, value: string) => {
    setOptions((prev) => prev.map((item, i) => (i === index ? value : item)));
  };

  return (
    <div className="mx-auto my-4 max-w-xl space-y-4" dir="rtl">
      <div className="glass p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[var(--text)]">کارت‌های من</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--text-2)]">
              کارت یا سؤال خودت را بساز؛ خصوصی است و روی همین دستگاه می‌ماند.
            </p>
          </div>
          <span className="chip shrink-0">{toFaDigits(cards.length)} کارت</span>
        </div>
        <div className="mt-3 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3 py-2 text-sm leading-6 text-[var(--text-2)]">
          {toFaDigits(DECK_STATS.ankiUsable)} کارت متنی از فایل انکی آماده است. کارت‌های تصویری بدون فایل تصویر نمایش داده نمی‌شوند.
        </div>
      </div>

      <div className="glass space-y-3 p-4">
        <Segmented<ComposerMode>
          ariaLabel="نوع مورد جدید"
          value={mode}
          onChange={(next) => {
            setMode(next);
            setErrors([]);
            setNotice(null);
          }}
          options={MODE_OPTIONS}
        />

        {mode === 'card' && (
          <>
            <label className="block text-sm font-bold text-[var(--text-2)]">
              روی کارت
              <textarea
                value={front}
                onChange={(event) => setFront(event.target.value)}
                rows={2}
                placeholder="مثلاً: نیاز پنهان"
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-base text-[var(--text)]"
              />
            </label>
            <label className="block text-sm font-bold text-[var(--text-2)]">
              پاسخ
              <textarea
                value={back}
                onChange={(event) => setBack(event.target.value)}
                rows={3}
                placeholder="یک جملهٔ کوتاه و دقیق."
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-base text-[var(--text)]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <GlassSelect
                label="درس"
                value={courseId}
                options={courseOptions.map((course) => ({ value: course.id, label: course.title }))}
                onValueChange={(val) => setCourseId(val)}
              />
              <GlassSelect
                label="نوع یادگیری"
                value={layer}
                options={[
                  { value: 'L1', label: 'یادآوری' },
                  { value: 'L2', label: 'فهم' },
                  { value: 'L3', label: 'مرز' },
                ]}
                onValueChange={(val) => setLayer(val as CardLayer)}
              />
            </div>
            <p className="text-xs leading-5 text-[var(--text-3)]">{LAYER_HINT[layer]}</p>
            <label className="block text-sm font-bold text-[var(--text-2)]">
              نکتهٔ کمکی (اختیاری)
              <input
                value={extra}
                onChange={(event) => setExtra(event.target.value)}
                placeholder="منبع یا نکتهٔ کوتاه"
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-base text-[var(--text)]"
              />
            </label>
          </>
        )}

        {mode === 'question' && (
          <>
            <label className="block text-sm font-bold text-[var(--text-2)]">
              متن سؤال
              <textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                rows={3}
                placeholder="سؤال را اینجا بنویس."
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-base text-[var(--text)]"
              />
            </label>
            <GlassSelect
              label="درس"
              value={courseId}
              options={courseOptions.map((course) => ({ value: course.id, label: course.title }))}
              onValueChange={(val) => setCourseId(val)}
            />
            <fieldset className="space-y-2">
              <legend className="text-sm font-bold text-[var(--text-2)]">
                گزینه‌ها؛ کنار گزینهٔ درست را بزن.
              </legend>
              {options.map((option, index) => {
                const active = correctOption === index;
                return (
                  <div key={index} className="flex items-center gap-2">
                    <label
                      className={`flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border text-xs font-bold ${
                        active
                          ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                          : 'border-[var(--border)] text-[var(--text-3)]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="ael-question-correct"
                        className="sr-only"
                        checked={active}
                        onChange={() => setCorrectOption(index)}
                      />
                      <span aria-hidden="true">{active ? 'درست' : toFaDigits(index + 1)}</span>
                      <span className="sr-only">گزینهٔ {toFaDigits(index + 1)} درست است</span>
                    </label>
                    <input
                      value={option}
                      onChange={(event) => setOptionAt(index, event.target.value)}
                      aria-label={`گزینهٔ ${toFaDigits(index + 1)}`}
                      placeholder={`گزینهٔ ${toFaDigits(index + 1)}`}
                      className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-base text-[var(--text)]"
                    />
                  </div>
                );
              })}
            </fieldset>
            <label className="block text-sm font-bold text-[var(--text-2)]">
              توضیح (اختیاری)
              <textarea
                value={explanation}
                onChange={(event) => setExplanation(event.target.value)}
                rows={2}
                placeholder="چرا این گزینه درست است؟"
                className="mt-1 w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-base text-[var(--text)]"
              />
            </label>
          </>
        )}

        {errors.length > 0 && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm leading-6 text-rose-700 dark:text-rose-300">
            {errors.map((error) => (
              <div key={error}>• {error}</div>
            ))}
          </div>
        )}
        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" /> {notice}
          </div>
        )}
        <button
          type="button"
          onClick={mode === 'card' ? handleAddCard : handleAddQuestion}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-4 text-sm font-extrabold text-[var(--brand-ink)] cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {mode === 'card' ? 'ذخیرهٔ کارت' : 'ذخیرهٔ سؤال'}
        </button>
      </div>

      <div className="glass p-4">
        <button
          type="button"
          onClick={() => setImportOpen((open) => !open)}
          aria-expanded={importOpen}
          className="flex min-h-[44px] w-full items-center justify-between gap-2 text-sm font-bold text-[var(--text)] cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" /> بازگردانی از پشتیبان یا فایل انکی
          </span>
          <span className="text-xs text-[var(--text-3)]">{importOpen ? 'بستن' : 'باز کردن'}</span>
        </button>
        {importOpen && (
          <div className="mt-3 space-y-3">
            <p className="text-sm leading-6 text-[var(--text-2)]">
              هر خط یک کارت است: روی کارت، بعد پاسخ. فایل پشتیبان یا خروجی متنی انکی هم پذیرفته می‌شود.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-bold text-[var(--text-2)] cursor-pointer"
              >
                انتخاب فایل
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".tsv,.csv,.json,text/plain,application/json"
                onChange={(event) => {
                  void handleFile(event);
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={handleExport}
                disabled={cards.length === 0}
                className="min-h-[44px] rounded-xl border border-[var(--border)] px-3 py-2 text-sm font-bold text-[var(--text-2)] disabled:opacity-40 cursor-pointer"
              >
                گرفتن پشتیبان
              </button>
            </div>
            <textarea
              value={importText}
              onChange={(event) => setImportText(event.target.value)}
              rows={5}
              dir="ltr"
              aria-label="متن کارت‌ها"
              placeholder={'نیاز پنهان\tمشتری می‌داند چه می‌خواهد اما بیان نمی‌کند.'}
              className="w-full rounded-xl border border-[var(--border)] bg-transparent px-3 py-2 text-base text-[var(--text)]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handlePreviewImport}
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--border)] px-3 text-sm font-bold text-[var(--text-2)] cursor-pointer"
              >
                پیش‌نمایش
              </button>
              <button
                type="button"
                onClick={handleCommitImport}
                disabled={importPreview.length === 0}
                className="min-h-[44px] flex-1 rounded-xl bg-[var(--brand)] px-3 text-sm font-bold text-[var(--brand-ink)] disabled:opacity-40 cursor-pointer"
              >
                ذخیرهٔ {toFaDigits(importPreview.length)} کارت
              </button>
            </div>
            {importErrors.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm leading-6 text-amber-700 dark:text-amber-300">
                {importErrors.slice(0, 6).map((error) => (
                  <div key={error}>• {error}</div>
                ))}
                {importErrors.length > 6 && <div>و {toFaDigits(importErrors.length - 6)} خطای دیگر.</div>}
              </div>
            )}
            {importPreview.length > 0 && (
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
                {toFaDigits(importPreview.length)} کارت آمادهٔ ذخیره است.
              </div>
            )}
          </div>
        )}
      </div>

      <div className="space-y-2">
        {cards.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border)] p-6 text-center text-sm leading-6 text-[var(--text-3)]">
            هنوز کارت شخصی نساخته‌ای. اولین کارت یا سؤال را از بالا اضافه کن.
          </div>
        ) : (
          cards.map((card) => {
            const isQuestion = card.kind === 'question';
            const courseTitle = courseOptions.find((course) => course.id === card.courseId)?.title ?? card.courseId;
            return (
              <div key={card.id} className="glass p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="chip">{card.layer}</span>
                      {isQuestion && (
                        <span className="chip">
                          <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                          سؤال
                        </span>
                      )}
                      <span className="truncate text-xs text-[var(--text-3)]">{courseTitle}</span>
                      {card.sourceQuestionId && (
                        <span className="rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          از دفتر خطا
                        </span>
                      )}
                      {card.suspended && (
                        <span className="rounded-md bg-slate-200 dark:bg-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                          متوقف برای مرور
                        </span>
                      )}
                    </div>
                    <div className="mt-2 text-base font-bold leading-7 text-[var(--text)]">{card.front}</div>

                    {isQuestion && card.options && card.options.length > 0 ? (
                      <div className="mt-2 space-y-1.5">
                        <ol className="space-y-1.5">
                          {card.options.map((option, index) => {
                            const isCorrect = card.correctOption === index;
                            return (
                              <li
                                key={`${card.id}-${index}`}
                                className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-sm leading-6 ${
                                  isCorrect
                                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : 'border-[var(--border)] text-[var(--text-2)]'
                                }`}
                              >
                                <span className="shrink-0 font-bold">{toFaDigits(index + 1)})</span>
                                <span className="min-w-0 flex-1">{option}</span>
                                {isCorrect && <span className="shrink-0 text-xs font-bold">درست</span>}
                              </li>
                            );
                          })}
                        </ol>
                        {card.explanation && (
                          <p className="rounded-xl border border-[var(--border)] bg-[var(--brand-soft)] px-3 py-2 text-sm leading-6 text-[var(--text-2)]">
                            توضیح: {card.explanation}
                          </p>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="mt-1 text-base leading-7 text-[var(--text-2)]">{card.back}</div>
                        {card.extra && (
                          <div className="mt-1 whitespace-pre-line text-sm leading-6 text-[var(--text-3)]">{card.extra}</div>
                        )}
                      </>
                    )}

                    <div className="mt-2">
                      <ContentReportButton
                        contentType="flashcard"
                        contentId={card.id}
                        screen="کارت‌های من"
                        label="گزارش مشکل این کارت"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(card.id)}
                    aria-label="حذف کارت"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text-3)] hover:bg-rose-500/10 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-[var(--border)] px-3 py-2 text-xs leading-5 text-[var(--text-3)]">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        کارت‌ها روی همین دستگاه ذخیره می‌شوند. از همین بخش می‌توانی پشتیبان بگیری و روی دستگاه دیگر بازگردانی کنی.
      </div>
    </div>
  );
};
