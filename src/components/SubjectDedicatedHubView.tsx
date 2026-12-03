import React, { useState, useMemo } from 'react';
import { gradeAnswerOnServer } from '../lib/serverGrading';
import type { KonkorCourseSectionId } from '../data/yearlyKonkorExams';
import type { KnowledgeNode, QuestionItem, InteractiveLesson } from '../data/konkorData';
import {
  SUBJECT_COURSE_DEFINITIONS,
  SubjectCourseDefinition,
  getCourseSectionForNode,
  getCourseSectionForQuestion,
  getBooksForCourseSection,
} from '../data/subjectHubMeta';
import { ReferenceBookItem } from '../data/referenceBooksRepo';
import { getBookChapters, groupBookQuestionsByChapter, BookChapter } from '../data/bookChaptersRepo';
import { findBestChapterForQuestion } from '../data/chapterFlashcards';
import { isAuthoredQuestion } from '../data/chapterAuthoredQuestions';
import { ChapterContentBadge } from './ChapterLearningUnit';
import { ChapterCardStudy } from './ChapterCardStudy';
import { getLessonDeepDive, getDeepDiveWordCount } from '../data/lessonDeepDives';
import { TopicDiagramVisualizer } from './TopicDiagramVisualizer';
import { MathText } from './MathText';
import { toFaDigits } from '../utils/persianDigits';
import { LessonDeepDivePanel } from './LessonDeepDivePanel';
import {
  BookOpen,
  HelpCircle,
  Play,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Flame,
  Award,
  Sparkles,
  Layers,
  ChevronLeft,
  Filter,
  Eye,
} from 'lucide-react';

interface SubjectDedicatedHubViewProps {
  initialSubjectId?: KonkorCourseSectionId;
  nodes: KnowledgeNode[];
  lessons: Record<string, InteractiveLesson>;
  questions: QuestionItem[];
  yearlyQuestions: QuestionItem[];
  onStartCoursePractice: (subjectId: KonkorCourseSectionId, selectedQuestions: QuestionItem[]) => void;
  onOpenLesson: (nodeId: string) => void;
  onRecordMistake?: (q: QuestionItem, selectedOption: number) => void;
}

type SubjectSubTab = 'lessons' | 'books' | 'concepts_diagrams' | 'questions';

// گروه‌بندی فهرست مطالعه، هم‌راستا با صفحهٔ مطالعهٔ ael.html
const STUDY_GROUPS: { title: string; ids: KonkorCourseSectionId[] }[] = [
  {
    title: 'دروس مفهومی',
    ids: ['islamic', 'management_theories', 'marketing', 'human_resources', 'entrepreneurship'],
  },
  {
    title: 'دروس کمی و تحلیلی',
    ids: ['economics', 'math_stats', 'operations_research', 'production', 'accounting', 'financial_management', 'investment_risk'],
  },
  {
    title: 'دروس عمومی و تخصصی',
    ids: ['english', 'public_finance', 'transportation', 'business_transportation'],
  },
];

export const SubjectDedicatedHubView: React.FC<SubjectDedicatedHubViewProps> = ({
  initialSubjectId,
  nodes,
  lessons,
  questions,
  yearlyQuestions,
  onStartCoursePractice,
  onOpenLesson,
  onRecordMistake,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<KonkorCourseSectionId>(
    initialSubjectId ?? SUBJECT_COURSE_DEFINITIONS[0].id
  );
  const [hubView, setHubView] = useState<'list' | 'hub'>(initialSubjectId ? 'hub' : 'list');
  const [listSearch, setListSearch] = useState('');
  const [listFilter, setListFilter] = useState<'all' | 'lessons' | 'books'>('all');
  const [questionReveals, setQuestionReveals] = useState<Record<string, { correctOption: number; explanation: string; trapNote: string }>>({});

  const [activeSubTab, setActiveSubTab] = useState<SubjectSubTab>('books');
  const [selectedDegreeFilter, setSelectedDegreeFilter] = useState<'all' | 'ارشد' | 'دکتری'>('all');
  const [selectedYearFilter, setSelectedYearFilter] = useState<number | 'all'>('all');
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [studyChapterId, setStudyChapterId] = useState<string | null>(null);
  const [userAnswers, setUserAnswers] = useState<Record<string, number>>({});
  const [revealedAnswers, setRevealedAnswers] = useState<Record<string, boolean>>({});

  // اطلاعات دوره انتخابی
  const currentSubject: SubjectCourseDefinition = useMemo(() => {
    return (
      SUBJECT_COURSE_DEFINITIONS.find((s) => s.id === selectedSubjectId) ||
      SUBJECT_COURSE_DEFINITIONS[0]
    );
  }, [selectedSubjectId]);

  // گره‌های دانش متناظر با این درس
  const subjectNodes = useMemo(() => {
    return nodes.filter((n) => getCourseSectionForNode(n) === selectedSubjectId);
  }, [nodes, selectedSubjectId]);

  // کتاب‌های مرجع اختصاصی این درس
  const subjectBooks: ReferenceBookItem[] = useMemo(() => {
    return getBooksForCourseSection(selectedSubjectId);
  }, [selectedSubjectId]);

  // کل سوالات کنکور متعلق به این درس (هم ارشد و هم دکتری، از ۱۳9۱ تا ۱۴۰۵)
  const allSubjectQuestions = useMemo(() => {
    const combined = [...yearlyQuestions, ...questions];
    const uniqueMap = new Map<string, QuestionItem>();
    for (const q of combined) {
      if (getCourseSectionForQuestion(q, nodes) === selectedSubjectId) {
        if (!uniqueMap.has(q.id)) {
          uniqueMap.set(q.id, q);
        }
      }
    }
    return Array.from(uniqueMap.values());
  }, [yearlyQuestions, questions, selectedSubjectId, nodes]);

  // سوالات فیلترشده بر اساس مقطع و سال
  const filteredQuestions = useMemo(() => {
    return allSubjectQuestions.filter((q) => {
      if (selectedDegreeFilter !== 'all') {
        const isPhd =
          q.examLevel === 'دکتری' ||
          Boolean(q.sourceReference && q.sourceReference.includes('دکتری'));
        if (selectedDegreeFilter === 'دکتری' && !isPhd) return false;
        if (selectedDegreeFilter === 'ارشد' && isPhd) return false;
      }
      if (selectedYearFilter !== 'all') {
        if (q.examYear !== selectedYearFilter) return false;
      }
      return true;
    });
  }, [allSubjectQuestions, selectedDegreeFilter, selectedYearFilter]);

  // سال‌های موجود در سوالات این درس
  const availableYears = useMemo(() => {
    const years = new Set(allSubjectQuestions.map((q) => q.examYear).filter(Boolean));
    return Array.from(years).sort((a, b) => b - a);
  }, [allSubjectQuestions]);

  const handleSelectOption = (q: QuestionItem, optIdx: number) => {
    if (userAnswers[q.id] !== undefined) return;
    setUserAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
    setRevealedAnswers((prev) => ({ ...prev, [q.id]: true }));
    // R-036: تصحیح فقط سمت سرور — ثبت خطا بر اساس نتیجهٔ reveal سرور
    void (async () => {
      try {
        const reveal = await gradeAnswerOnServer(q.id, optIdx);
        setQuestionReveals((prev) => ({
          ...prev,
          [q.id]: { correctOption: reveal.correctOption, explanation: reveal.explanation, trapNote: reveal.trapNote },
        }));
        if (!reveal.wasCorrect && onRecordMistake) {
          onRecordMistake(q, optIdx);
        }
      } catch {
        // بدون افشای کلید؛ تشریح صرفاً پس از تأیید سرور
      }
    })();
  };

  const activeBook = subjectBooks[0];
  const activeBookChapters: BookChapter[] = activeBook ? getBookChapters(activeBook.id) : [];
  const chapterQuestionsById = useMemo(() => {
    const map = new Map<string, QuestionItem[]>();
    if (!activeBook) return map;
    const groups = groupBookQuestionsByChapter(activeBook.id, allSubjectQuestions);
    groups.forEach((group) => {
      if (group.chapter) map.set(group.chapter.id, group.questions);
    });
    const unresolved = groups.find((group) => !group.chapter)?.questions ?? [];
    unresolved.forEach((question) => {
      const chapter = findBestChapterForQuestion(activeBookChapters, question);
      if (!chapter) return;
      map.set(chapter.id, [...(map.get(chapter.id) ?? []), question]);
    });
    return map;
  }, [activeBook, activeBookChapters, allSubjectQuestions]);
  const studyChapter = activeBookChapters.find((chapter) => chapter.id === studyChapterId) ?? null;

  const activeDive = activeNodeId ? getLessonDeepDive(activeNodeId) : null;
  const activeDiveWords = activeDive ? getDeepDiveWordCount(activeDive) : 0;

  const listGroups = useMemo(() => {
    const query = listSearch.trim();
    return STUDY_GROUPS.map((group) => ({
      title: group.title,
      items: group.ids
        .map((id) => SUBJECT_COURSE_DEFINITIONS.find((subject) => subject.id === id))
        .filter((subject): subject is SubjectCourseDefinition => Boolean(subject))
        .filter((subject) => {
          if (!query) return true;
          const book = getBooksForCourseSection(subject.id)[0];
          return [
            subject.shortTitle,
            subject.title,
            subject.badge,
            book?.bookTitle ?? '',
            book?.authors ?? '',
          ].some((value) => value.includes(query));
        })
        .map((subject) => {
          const book = getBooksForCourseSection(subject.id)[0];
          return {
            subject,
            bookTitle: book?.bookTitle ?? '',
            chapterCount: book ? getBookChapters(book.id).length : 0,
          };
        }),
    })).filter((group) => group.items.length > 0);
  }, [listSearch]);

  const openSubject = (subjectId: KonkorCourseSectionId) => {
    setSelectedSubjectId(subjectId);
    setActiveNodeId(null);
    setStudyChapterId(null);
    setHubView('hub');
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'auto' });
  };

  if (hubView === 'list') {
    return (
      <div className="space-y-4 pb-20 w-full min-w-0 overflow-x-hidden">
        <div className="space-y-2">
          <label htmlFor="subject-search" className="sr-only">
            جست‌وجوی درس، مبحث یا کتاب مرجع
          </label>
          <input
            id="subject-search"
            type="search"
            className="search-input"
            placeholder="جست‌وجوی درس، مبحث یا کتاب مرجع…"
            value={listSearch}
            onChange={(event) => setListSearch(event.target.value)}
          />
          <div className="tab-strip pt-1" role="group" aria-label="فیلتر فهرست مطالعه">
            {([
              { id: 'all', label: 'همه دروس' },
              { id: 'lessons', label: 'درس‌نامه‌ها' },
              { id: 'books', label: 'کتاب و فلش‌کارت' },
            ] as const).map((filter) => (
              <button
                key={filter.id}
                type="button"
                data-active={listFilter === filter.id}
                onClick={() => setListFilter(filter.id)}
                className="seg-pill min-h-[40px]"
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {listGroups.map((group) => (
          <section key={group.title} className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm font-bold text-slate-600 dark:text-slate-300">{group.title}</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {toFaDigits(group.items.length)} درس
              </span>
            </div>
            {group.items.map(({ subject, bookTitle, chapterCount }) => (
              <button
                key={subject.id}
                type="button"
                data-subject={subject.id}
                onClick={() => openSubject(subject.id)}
                className="ael-row-card min-h-[64px]"
              >
                <span className="subj-dot" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-extrabold text-slate-900 dark:text-white">
                    {subject.shortTitle}
                  </span>
                  <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                    {listFilter === 'books' && bookTitle
                      ? bookTitle
                      : subject.primaryAuthor.split(' (')[0]}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-slate-500 dark:text-slate-400">
                  {chapterCount > 0 ? `${toFaDigits(chapterCount)} فصل` : 'بدون فصل'}
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>
            ))}
          </section>
        ))}

        {listGroups.length === 0 && (
          <p className="pt-8 text-center text-sm text-slate-500 dark:text-slate-400">
            درسی با این جست‌وجو پیدا نشد.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 w-full min-w-0 overflow-x-hidden">
      <button
        type="button"
        onClick={() => setHubView('list')}
        className="ael-row-card min-h-[44px] justify-start gap-2 text-xs font-bold text-slate-700 dark:text-slate-200"
      >
        <ChevronLeft className="h-4 w-4 rotate-180" aria-hidden="true" />
        بازگشت به فهرست دروس
      </button>
      {/* ۲. هدر فشردهٔ درس انتخابی؛ رنگ درس فقط روی نوار و چیپ می‌ماند */}
      <div
        data-subject={currentSubject.id}
        className="rounded-2xl border border-slate-200/80 border-s-[3px] border-s-[color:var(--subject-line)] bg-white p-4 dark:border-slate-800 dark:border-s-[color:var(--subject-line)] dark:bg-slate-900 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-[var(--subject-soft)] px-2 py-1 text-[10px] font-bold text-[color:var(--subject-text)]">
                {currentSubject.shortTitle}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">{currentSubject.badge}</span>
            </div>
            <h2 className="text-lg font-extrabold leading-8 text-slate-900 dark:text-white">
              {currentSubject.title}
            </h2>
            <p className="max-w-2xl text-xs leading-6 text-slate-600 dark:text-slate-300">
              {currentSubject.whyImportantInExam}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onStartCoursePractice(currentSubject.id, allSubjectQuestions)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Play className="h-4 w-4" />
            آزمون این درس ({allSubjectQuestions.length.toLocaleString('fa-IR')} سؤال)
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200/70 pt-3 text-xs dark:border-slate-800 sm:grid-cols-3">
          <div className="rounded-lg bg-slate-50 px-2.5 py-2 dark:bg-slate-800/50">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">مرجع اصلی</div>
            <div className="truncate text-[11px] font-bold text-slate-800 dark:text-slate-100">
              {currentSubject.primaryAuthor}
            </div>
          </div>
          <div className="rounded-lg bg-slate-50 px-2.5 py-2 dark:bg-slate-800/50">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">ضریب ارشد</div>
            <div className="truncate text-[11px] font-bold text-slate-800 dark:text-slate-100">
              {currentSubject.coefficientMaster}
            </div>
          </div>
          <div className="col-span-2 rounded-lg bg-slate-50 px-2.5 py-2 dark:bg-slate-800/50 sm:col-span-1">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">بانک تست</div>
            <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100">
              {allSubjectQuestions.length.toLocaleString('fa-IR')} تست شناسنامه‌دار
            </div>
          </div>
        </div>
      </div>

      {/* ۳. زبانه زیربخش‌های ۴گانه اختصاصی همین درس */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200/80 dark:border-slate-800">
        {[
          { id: 'books', label: 'کتب و فصول مرجع', icon: BookOpen },
          { id: 'lessons', label: 'آموزش و درس‌نامه‌ها', icon: Layers },
          { id: 'concepts_diagrams', label: 'مفاهیم طلایی و نمودارها', icon: Sparkles },
          { id: 'questions', label: `بانک تست کنکور (${allSubjectQuestions.length})`, icon: HelpCircle },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id as SubjectSubTab)}
              className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ۴. نمایش محتوای تب فعال اختصاصی همین درس */}

      {/* تب ۱: کتب و فصول مرجع */}
      {activeSubTab === 'books' && (
        <div className="space-y-4">
          {activeBook ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-200/70 dark:border-slate-800">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-blue-600 dark:text-blue-400">کتاب منبع مرجع رسمی طراحان کنکور:</div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">{activeBook.bookTitle}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    <strong>مولفین و مراجع:</strong> {activeBook.authors} | <strong>ناشر:</strong> {activeBook.publisher}
                  </p>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>فصل‌های پرتکرار + کارت مطالعه</span>
                </div>
              </div>

              {/* خلاصه فصول کتاب */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                    <BookOpen className="h-4 w-4 text-[color:var(--subject-text)]" />
                    <span>هر فصل یک کارت مطالعه دارد</span>
                  </h4>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    {activeBookChapters.length.toLocaleString('fa-IR')} فصل
                  </span>
                </div>
                <p className="text-[11px] leading-6 text-slate-500 dark:text-slate-400">
                  روی هر فصل بزن تا نکته‌ها، آموزش، دام‌ها و تست‌های همان فصل را کارت‌به‌کارت مرور کنی.
                </p>

                <div className="grid grid-cols-1 gap-2.5">
                  {activeBookChapters.map((ch) => {
                    const isFrequent = ch.examCount >= 2;
                    const questionCount = chapterQuestionsById.get(ch.id)?.length ?? 0;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        data-subject={selectedSubjectId}
                        onClick={() => setStudyChapterId(ch.id)}
                        className="group w-full cursor-pointer rounded-xl border border-slate-200/80 border-s-[3px] border-s-[color:var(--subject-line)] bg-white p-3.5 text-right transition-colors hover:bg-[var(--subject-soft)] dark:border-slate-800 dark:bg-slate-900 dark:border-s-[color:var(--subject-line)] dark:hover:bg-[var(--subject-soft)]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--subject-soft)] text-xs font-bold text-[color:var(--subject-text)]">
                              {ch.number}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                                <span>{ch.title}</span>
                                <ChapterContentBadge chapter={ch} />
                                {isFrequent && (
                                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                                    <Flame className="w-3 h-3 text-amber-600 fill-current" />
                                    <span>{ch.examCount.toLocaleString('fa-IR')} بار</span>
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {ch.points.length.toLocaleString('fa-IR')} نکته ·{' '}
                                {questionCount > 0
                                  ? `${questionCount.toLocaleString('fa-IR')} تست برای مرور`
                                  : 'بدون تست ثبت‌شده'}
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1 text-[11px] font-bold text-[color:var(--subject-text)]">
                            <span>شروع کارت‌ها</span>
                            <ChevronLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5 motion-reduce:group-hover:translate-x-0" />
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 text-center text-xs text-slate-500">کتاب مرجع برای این درس یافت نشد.</div>
          )}
        </div>
      )}

      {/* تب ۲: آموزش و درس‌نامه‌ها */}
      {activeSubTab === 'lessons' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {subjectNodes.map((node) => {
              const isSelected = activeNodeId === node.id;
              const lesson = lessons[node.id];
              return (
                <div
                  key={node.id}
                  className={`p-4 rounded-2xl border transition-all ${
                    isSelected
                      ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-500 ring-2 ring-blue-500/20'
                      : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-blue-400'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300">
                        {node.chapter}
                      </span>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">{node.topic}</h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">مرجع: {node.sourceBookCitation}</p>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-400">
                      ضریب: {node.examCoefficient} · دوره کنکور: {node.examYearsAppeared.join('، ')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveNodeId(isSelected ? null : node.id)}
                      className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{isSelected ? 'بستن درسنامه' : 'مشاهده درس‌نامه'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* پنل نمایش درسنامه تفصیلی برای گره فعال */}
          {activeNodeId && activeDive && (
            <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-blue-600" />
                  <span>درس‌نامه تفصیلی: {nodes.find((n) => n.id === activeNodeId)?.topic}</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveNodeId(null)}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white"
                >
                  بستن
                </button>
              </div>
              <LessonDeepDivePanel dive={activeDive} wordCount={activeDiveWords} />
            </div>
          )}
        </div>
      )}

      {/* تب ۳: مفاهیم طلایی، فرمول‌ها و نمودارها */}
      {activeSubTab === 'concepts_diagrams' && (
        <div className="space-y-5">
          {/* نمودارهای مفهومی برداری SVG این درس */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Eye className="w-4 h-4 text-blue-600" />
              <span>نمودارهای مفهومی وکتوری اختصاصی {currentSubject.shortTitle}:</span>
            </h3>
            {currentSubject.diagramTags.map((tag, idx) => (
              <TopicDiagramVisualizer key={idx} topic={tag} />
            ))}
          </div>

          {/* فصول طلایی پرتکرار */}
          <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200 text-sm">
              <Flame className="w-4 h-4 text-amber-600 fill-current" />
              <span>مباحث با بیش از ۲ بار تکرار در ۱۵ سال اخیر ({currentSubject.shortTitle}):</span>
            </div>
            <p className="text-xs text-slate-800 dark:text-slate-200 leading-6 font-medium">
              {currentSubject.goldenChaptersSummary}
            </p>
          </div>

          {/* تقلب‌نامه نکات طلایی کتاب مرجع */}
          {activeBook && activeBook.goldenNotesCheatSheet && (
            <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-blue-800 dark:text-blue-300">
                <Award className="w-4 h-4 text-blue-600" />
                <span>تقلب‌نامه و نکات کنکوری تست‌خیز شب آزمون:</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-6">
                {activeBook.goldenNotesCheatSheet.map((tip, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-amber-500 font-bold mt-0.5">★</span>
                    <MathText text={tip} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* تب ۴: بانک تست‌های کنکور این درس (ارشد و دکتری) */}
      {activeSubTab === 'questions' && (
        <div className="space-y-4">
          {/* نوار فیلتر مقطع و سال */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" />
                مقطع آزمون:
              </span>
              {[
                { id: 'all', label: 'همه مقاطع' },
                { id: 'ارشد', label: 'کنکور ارشد' },
                { id: 'دکتری', label: 'کنکور دکتری' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedDegreeFilter(f.id as any)}
                  className={`px-3 py-1 rounded-xl font-bold cursor-pointer transition-colors ${
                    selectedDegreeFilter === f.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-600 dark:text-slate-400">سال کنکور:</span>
              <select
                value={selectedYearFilter}
                onChange={(e) =>
                  setSelectedYearFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
                }
                className="px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200 font-bold"
              >
                <option value="all">همه سال‌ها ({allSubjectQuestions.length})</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    کنکور سال {yr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* لیست سوالات شناسنامه‌دار */}
          <div className="space-y-4">
            {filteredQuestions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                سؤالی با فیلترهای انتخابی یافت نشد.
              </div>
            ) : (
              filteredQuestions.map((q, qIndex) => {
                const isRevealed = revealedAnswers[q.id];
                const selectedOpt = userAnswers[q.id];
                const isAnswered = selectedOpt !== undefined;
                const activeReveal = questionReveals[q.id]; // R-036: کلید فقط از reveal سرور
                const isCorrect = !!(isAnswered && activeReveal && selectedOpt === activeReveal.correctOption);
                const isPhd =
                  q.examLevel === 'دکتری' ||
                  Boolean(q.sourceReference && q.sourceReference.includes('دکتری'));

                return (
                  <div
                    key={q.id}
                    className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-4 text-xs shadow-xs"
                  >
                    {/* هدر شناسنامه سوال */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/60 dark:border-slate-800">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold tabular-nums">
                          سؤال {q.bookletQuestionNumber || qIndex + 1}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                            isPhd
                              ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30'
                              : isAuthoredQuestion(q)
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {isAuthoredQuestion(q)
                            ? `تست تألیفی فصل (${q.examYear})`
                            : isPhd
                              ? `کنکور دکتری تخصصی (${q.examYear})`
                              : `کنکور کارشناسی ارشد (${q.examYear})`}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                          <strong>منبع طرح سؤال:</strong> {q.designedFromTextbook || q.sourceReference}
                        </span>
                      </div>

                      {isAnswered && (
                        activeReveal ? (
                          <span
                            className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 ${
                              isCorrect
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {isCorrect ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                            <span>{isCorrect ? 'پاسخ صحیح' : 'پاسخ نادرست'}</span>
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-lg font-bold bg-slate-500/15 text-slate-600 dark:text-slate-300">
                            در انتظار تأیید سرور
                          </span>
                        )
                      )}
                    </div>

                    {/* صورت سوال */}
                    <div className="text-sm font-semibold text-slate-900 dark:text-white leading-7">
                      <MathText text={q.text} />
                    </div>

                    {/* ۴ گزینه تست */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => {
                        const isThisSelected = selectedOpt === optIdx;
                        const isThisCorrect = optIdx === (activeReveal?.correctOption ?? -1);
                        let btnStyle =
                          'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-blue-400';

                        if (isRevealed) {
                          if (isThisCorrect) {
                            btnStyle = 'bg-emerald-500/15 border-emerald-500 text-emerald-950 dark:text-emerald-100 font-bold';
                          } else if (isThisSelected && !isThisCorrect) {
                            btnStyle = 'bg-rose-500/15 border-rose-500 text-rose-950 dark:text-rose-100';
                          }
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            onClick={() => handleSelectOption(q, optIdx)}
                            className={`p-3 rounded-xl border text-right transition-all flex items-start gap-2.5 cursor-pointer ${btnStyle}`}
                          >
                            <span className="w-5 h-5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center justify-center shrink-0">
                              {optIdx + 1}
                            </span>
                            <span className="flex-1 text-xs leading-6">
                              <MathText text={opt} />
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* دکمه نمایش پاسخ تشریحی */}
                    <div className="pt-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedAnswers((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                        }
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
                      >
                        {isRevealed ? 'پنهان‌سازی پاسخ تشریحی' : 'نمایش کلید و پاسخ تشریحی مستخرج از کتاب'}
                      </button>
                    </div>

                    {/* پاسخ تشریحی و دام طراح */}
                    {isRevealed && (
                      <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2.5">
                        {activeReveal ? (
                          <>
                            <div className="p-4 rounded-xl bg-blue-500/5 dark:bg-blue-500/10 border border-blue-500/20 space-y-1.5">
                              <div className="font-bold text-blue-800 dark:text-blue-300">
                                پاسخ تشریحی کامل (گزینه صحیح: گزینه {activeReveal.correctOption + 1}):
                              </div>
                              <div className="text-slate-800 dark:text-slate-200 leading-6">
                                <MathText text={activeReveal.explanation} />
                              </div>
                            </div>

                            {activeReveal.trapNote && (
                              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-1">
                                <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                  <span>دام طراح کنکور:</span>
                                </div>
                                <div className="text-amber-950 dark:text-amber-100 leading-6">
                                  <MathText text={activeReveal.trapNote} />
                                </div>
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="p-3 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400">
                            کلید و پاسخ تشریحی پس از تأیید سمت سرور (ثبت پاسخ شما) نمایش داده می‌شود.
                          </div>
                        )}

                        <TopicDiagramVisualizer nodeId={q.nodeId} topic={`${q.courseSectionTitle || ''} ${q.text} ${q.designedFromTextbook || ''}`} />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {studyChapter && (
        <ChapterCardStudy
          chapter={studyChapter}
          subjectId={selectedSubjectId}
          subjectTitle={currentSubject.shortTitle}
          questions={chapterQuestionsById.get(studyChapter.id) ?? []}
          onClose={() => setStudyChapterId(null)}
          onOpenQuestions={() => {
            setStudyChapterId(null);
            setActiveSubTab('questions');
          }}
        />
      )}
    </div>
  );
};
