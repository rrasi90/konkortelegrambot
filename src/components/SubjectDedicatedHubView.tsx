import React, { useState, useMemo, useEffect } from 'react';
import { gradeAnswerOnServer } from '../lib/serverGrading';
import type { KonkorCourseSectionId } from '../data/yearlyKonkorExams';
import type { KnowledgeNode, QuestionItem, InteractiveLesson, NodeDependency } from '../data/konkorData';
import type { LearnerSixDState } from '../engine/aelEngine';
import { StudyPathView } from './StudyPathView';
import { isFlagEnabled } from '../lib/flags';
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
import { resolveTagDiagrams } from '../lib/topicDiagrams';
import { MathText } from './MathText';
import { ContentReportButton } from './ContentReportButton';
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

/** عنوان کوتاه یک بخش؛ متن کامل نکته در صفحهٔ همان بخش می‌آید. */
const sectionTitleFor = (point: string): string => {
  const firstClause = point.split('؛')[0].split(':')[0].replace(/^[-•\s]+/, '').trim();
  const words = firstClause.split(/\s+/).slice(0, 6).join(' ');
  return words.length > 46 ? `${words.slice(0, 46)}…` : words;
};

interface SubjectDedicatedHubViewProps {
  initialSubjectId?: KonkorCourseSectionId;
  nodes: KnowledgeNode[];
  lessons: Record<string, InteractiveLesson>;
  questions: QuestionItem[];
  yearlyQuestions: QuestionItem[];
  onStartCoursePractice: (subjectId: KonkorCourseSectionId, selectedQuestions: QuestionItem[]) => void;
  onOpenLesson: (nodeId: string) => void;
  onRecordMistake?: (q: QuestionItem, selectedOption: number) => void;
  dependencies?: NodeDependency[];
  nodeStates?: Record<string, LearnerSixDState>;
  onStartNodePractice?: (nodeId: string) => void;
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

function shuffleQuestions<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

export const SubjectDedicatedHubView: React.FC<SubjectDedicatedHubViewProps> = ({
  initialSubjectId,
  nodes,
  lessons,
  questions,
  yearlyQuestions,
  onStartCoursePractice,
  onOpenLesson,
  onRecordMistake,
  dependencies = [],
  nodeStates = {},
  onStartNodePractice,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<KonkorCourseSectionId>(
    initialSubjectId ?? SUBJECT_COURSE_DEFINITIONS[0].id
  );
  const [hubView, setHubView] = useState<'list' | 'hub'>(initialSubjectId ? 'hub' : 'list');
  const [listSearch, setListSearch] = useState('');
  const [listFilter, setListFilter] = useState<'all' | 'lessons' | 'books'>('all');
  // سقف جلسهٔ درس: ۳۰ یا ۶۰ یا همه؛ پیش‌نمایش تعداد پیش از شروع دیده می‌شود.
  const [sessionCap, setSessionCap] = useState<30 | 60 | 'all'>(30);
  const [questionReveals, setQuestionReveals] = useState<Record<string, { correctOption: number; explanation: string; trapNote: string }>>({});

  // AEL-IA-03 — ورود از مسیر فصل، نه از کتاب؛ درس‌نامه خانهٔ پیش‌فرض مطالعه است.
  const [activeSubTab, setActiveSubTab] = useState<SubjectSubTab>('lessons');
  const [randomQuestionId, setRandomQuestionId] = useState<string | null>(null);
  const [selectedDegreeFilter, setSelectedDegreeFilter] = useState<'all' | 'ارشد' | 'دکتری'>('all');
  const [selectedYearFilter, setSelectedYearFilter] = useState<number | 'all'>('all');
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [studyChapterId, setStudyChapterId] = useState<string | null>(null);
  const [pathChapterId, setPathChapterId] = useState<string | null>(null);
  const [pathSectionIndex, setPathSectionIndex] = useState<number | null>(null);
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

  const bankQuestion =
    filteredQuestions.find((question) => question.id === randomQuestionId) ??
    filteredQuestions[0] ??
    null;

  const pickRandomQuestion = () => {
    if (filteredQuestions.length === 0) return;
    if (filteredQuestions.length === 1) {
      setRandomQuestionId(filteredQuestions[0].id);
      return;
    }
    let candidate = bankQuestion;
    while (!candidate || candidate.id === bankQuestion?.id) {
      candidate = filteredQuestions[Math.floor(Math.random() * filteredQuestions.length)];
    }
    setRandomQuestionId(candidate.id);
  };

  // هر بار ورود به بانک یا تغییر فیلترها، یک تست تصادفی می‌آید.
  useEffect(() => {
    if (activeSubTab !== 'questions' || filteredQuestions.length === 0) return;
    setRandomQuestionId(filteredQuestions[Math.floor(Math.random() * filteredQuestions.length)].id);
  }, [activeSubTab, filteredQuestions]);

  // سال‌های موجود در سوالات این درس
  const availableYears = useMemo(() => {
    const years = new Set<number>();
    for (const q of allSubjectQuestions) {
      if (typeof q.examYear === 'number') years.add(q.examYear);
    }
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
  const pathChapter = activeBookChapters.find((chapter) => chapter.id === pathChapterId) ?? null;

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

      {/* ۳. زیربخش‌های چهارگانهٔ همین درس، به شکل کارت بدون اسکرول افقی */}
      <div
        className="grid grid-cols-2 lg:grid-cols-4 gap-2"
        role="tablist"
        aria-label="بخش‌های این درس"
      >
        {[
          { id: 'lessons', label: 'مسیر فصل و درس‌نامه', hint: 'فصل به فصل با درس‌نامهٔ هر مبحث', icon: Layers },
          { id: 'books', label: 'کتب و فصول مرجع', hint: 'کتاب منبع و فصول پرتکرار', icon: BookOpen },
          { id: 'concepts_diagrams', label: 'مفاهیم و نمودارها', hint: 'فرمول و نمودار مفهومی', icon: Sparkles },
          {
            id: 'questions',
            label: 'بانک تست',
            hint: `${allSubjectQuestions.length.toLocaleString('fa-IR')} تست شناسنامه‌دار`,
            icon: HelpCircle,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveSubTab(tab.id as SubjectSubTab)}
              className={`min-h-[76px] rounded-2xl border p-3 text-right flex flex-col items-start gap-1 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-[var(--card-outline)] hover:border-teal-500/50'
              }`}
            >
              <span className="flex items-center gap-1.5 text-xs font-bold">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-teal-600 dark:text-teal-400'}`} />
                <span>{tab.label}</span>
              </span>
              <span className={`text-[11px] leading-5 ${isActive ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'}`}>
                {tab.hint}
              </span>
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
        <div className="space-y-4" data-subject={selectedSubjectId}>
          {/* مسیر سه‌گامی درس: فصل، بعد بخش‌های فصل، بعد متن همان بخش. */}
          {!pathChapter && (
            <section className="space-y-2.5" aria-label="فصل‌های درس">
              <div className="flex items-end justify-between gap-2">
                <div className="space-y-0.5">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">فصل‌ها</h3>
                  <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">
                    یک فصل را انتخاب کن تا بخش‌های همان فصل باز شود.
                  </p>
                </div>
                <span className="shrink-0 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {toFaDigits(activeBookChapters.length)} فصل
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {activeBookChapters.map((chapter) => {
                  const questionCount = chapterQuestionsById.get(chapter.id)?.length ?? 0;
                  return (
                    <button
                      key={chapter.id}
                      type="button"
                      onClick={() => {
                        setPathChapterId(chapter.id);
                        setPathSectionIndex(null);
                      }}
                      className="group relative min-h-[96px] overflow-hidden cursor-pointer rounded-2xl border border-[var(--card-outline)] bg-gradient-to-l from-[var(--subject-soft)] to-transparent p-3.5 text-right transition-colors hover:border-[var(--subject-line)]"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-[var(--subject-line)] via-[var(--subject-line)] to-transparent"
                      />
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-2.5" dir="rtl">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--subject-soft)] text-sm font-bold text-[color:var(--subject-text)]">
                            {chapter.number}
                          </span>
                          <div className="min-w-0 space-y-1 text-right">
                            <div className="text-sm font-bold leading-6 text-slate-900 dark:text-white">
                              {chapter.title}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
                              <span className="rounded-md bg-[var(--subject-soft)] px-1.5 py-0.5 text-[color:var(--subject-text)]">
                                {toFaDigits(chapter.points.length)} بخش
                              </span>
                              <span>{toFaDigits(chapter.examCount)} سؤال ارشد</span>
                              {questionCount > 0 && <span>{toFaDigits(questionCount)} تست</span>}
                            </div>
                          </div>
                        </div>
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--subject-soft)] text-[color:var(--subject-text)] transition-transform group-hover:-translate-x-0.5 motion-reduce:group-hover:translate-x-0">
                          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {pathChapter && pathSectionIndex === null && (
            <section className="space-y-3" aria-label={`بخش‌های فصل ${pathChapter.number}`}>
              <button
                type="button"
                onClick={() => setPathChapterId(null)}
                className="min-h-[44px] text-xs font-bold text-teal-700 dark:text-teal-300"
              >
                همهٔ فصل‌ها
              </button>
              <div className="rounded-2xl border border-[var(--card-outline)] bg-gradient-to-l from-[var(--subject-soft)] to-transparent p-4">
                <span className="text-[11px] font-bold text-[color:var(--subject-text)]">فصل {pathChapter.number}</span>
                <h3 className="mt-1 text-base font-bold leading-7 text-slate-900 dark:text-white">{pathChapter.title}</h3>
                <p className="mt-1 text-xs leading-6 text-slate-500 dark:text-slate-400">
                  {toFaDigits(pathChapter.points.length)} بخش · {toFaDigits(pathChapter.examCount)} سؤال ارشد
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {pathChapter.points.map((point, index) => (
                  <button
                    key={`${pathChapter.id}-section-${index}`}
                    type="button"
                    onClick={() => setPathSectionIndex(index)}
                    className="flex min-h-[64px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] px-3.5 py-3 text-right transition-colors hover:border-[var(--subject-line)]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5" dir="rtl">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--subject-soft)] text-[11px] font-bold text-[color:var(--subject-text)]">
                        {toFaDigits(index + 1)}
                      </span>
                      <span className="text-right text-sm font-bold leading-6 text-slate-800 dark:text-slate-200">
                        {sectionTitleFor(point)}
                      </span>
                    </span>
                    <ChevronLeft className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  </button>
                ))}
                {(pathChapter.formulas?.length ?? 0) > 0 && (
                  <button
                    type="button"
                    onClick={() => setPathSectionIndex(pathChapter.points.length)}
                    className="flex min-h-[64px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] px-3.5 py-3 text-right transition-colors hover:border-[var(--subject-line)]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5" dir="rtl">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--subject-soft)] text-[11px] font-bold text-[color:var(--subject-text)]">∑</span>
                      <span className="text-right text-sm font-bold leading-6 text-slate-800 dark:text-slate-200">
                        فرمول‌ها و مدل‌های این فصل
                      </span>
                    </span>
                    <ChevronLeft className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setStudyChapterId(pathChapter.id)}
                  className="min-h-[44px] rounded-xl border border-[var(--card-outline)] bg-white px-3 text-xs font-bold text-slate-800 transition-colors hover:border-[var(--subject-line)] dark:bg-slate-900 dark:text-slate-200"
                >
                  درس‌نامهٔ کامل و کارت‌های مطالعه
                </button>
                <button
                  type="button"
                  disabled={(chapterQuestionsById.get(pathChapter.id)?.length ?? 0) === 0}
                  onClick={() =>
                    onStartCoursePractice(currentSubject.id, chapterQuestionsById.get(pathChapter.id) ?? [])
                  }
                  className="min-h-[44px] rounded-xl bg-teal-700 px-3 text-xs font-bold text-white transition-colors hover:bg-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  تمرین این فصل
                </button>
              </div>
            </section>
          )}

          {pathChapter && pathSectionIndex !== null && (
            <section className="space-y-3" aria-label="متن بخش">
              <button
                type="button"
                onClick={() => setPathSectionIndex(null)}
                className="min-h-[44px] text-xs font-bold text-teal-700 dark:text-teal-300"
              >
                بخش‌های فصل {pathChapter.number}
              </button>
              <div className="rounded-2xl border border-[var(--card-outline)] bg-[var(--paper-raised)] p-4 space-y-3">
                <span className="text-[11px] font-bold text-[color:var(--subject-text)]">
                  فصل {pathChapter.number}
                  {pathSectionIndex < pathChapter.points.length
                    ? ` · بخش ${toFaDigits(pathSectionIndex + 1)}`
                    : ' · فرمول‌ها'}
                </span>
                <h3 className="text-lg font-bold leading-8 text-slate-900 dark:text-white">
                  {pathSectionIndex < pathChapter.points.length
                    ? sectionTitleFor(pathChapter.points[pathSectionIndex])
                    : 'فرمول‌ها و مدل‌های این فصل'}
                </h3>
                {pathSectionIndex < pathChapter.points.length ? (
                  <p className="text-base leading-8 text-slate-700 dark:text-slate-200">
                    <MathText text={pathChapter.points[pathSectionIndex]} />
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {(pathChapter.formulas ?? []).map((formula, index) => (
                      <li
                        key={index}
                        className="rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] px-3 py-2 text-sm leading-7"
                      >
                        <MathText text={formula} />
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setStudyChapterId(pathChapter.id)}
                  className="min-h-[44px] rounded-xl border border-[var(--card-outline)] bg-white px-3 text-xs font-bold text-slate-800 transition-colors hover:border-[var(--subject-line)] dark:bg-slate-900 dark:text-slate-200"
                >
                  درس‌نامهٔ کامل و کارت‌های این فصل
                </button>
                <button
                  type="button"
                  disabled={(chapterQuestionsById.get(pathChapter.id)?.length ?? 0) === 0}
                  onClick={() =>
                    onStartCoursePractice(currentSubject.id, chapterQuestionsById.get(pathChapter.id) ?? [])
                  }
                  className="min-h-[44px] rounded-xl bg-teal-700 px-3 text-xs font-bold text-white transition-colors hover:bg-teal-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  تمرین همین فصل
                </button>
              </div>
            </section>
          )}

          <details className="rounded-2xl border border-[var(--card-outline)] bg-[var(--paper)] p-3">
            <summary className="min-h-[44px] cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-200">
              درس‌نامه‌های تفصیلی و مسیر مهارت (اختیاری)
            </summary>
            <div className="space-y-4 pt-3">
          {isFlagEnabled('ia.study_path') && (
            <StudyPathView
              nodes={subjectNodes}
              lessons={lessons}
              dependencies={dependencies}
              nodeStates={nodeStates}
              onStartPractice={(nodeId) => {
                if (onStartNodePractice) onStartNodePractice(nodeId);
                else onOpenLesson(nodeId);
              }}
            />
          )}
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
          </details>
        </div>
      )}

      {/* تب ۳: مفاهیم طلایی، فرمول‌ها و نمودارها */}
      {activeSubTab === 'concepts_diagrams' && (
        <div className="space-y-5">
          {/* نمودارهای مفهومی برداری SVG، فقط نمودارهای مالک همین درس */}
          {(() => {
            const diagrams = resolveTagDiagrams(currentSubject.id, currentSubject.diagramTags);
            if (diagrams.length === 0) return null;
            return (
              <div className="space-y-3">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <Eye className="w-4 h-4 text-blue-600" />
                  <span>نمودارهای مفهومی وکتوری اختصاصی {currentSubject.shortTitle}:</span>
                </h3>
                {diagrams.map((id) => (
                  <TopicDiagramVisualizer key={id} diagramId={id} />
                ))}
              </div>
            );
          })()}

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
          <section className="panel space-y-2 p-3.5" aria-label="سقف جلسهٔ درس">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200">سقف جلسهٔ درس</h3>
              <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                {toFaDigits(sessionCap === 'all' ? filteredQuestions.length : Math.min(sessionCap, filteredQuestions.length))} سؤال از {toFaDigits(filteredQuestions.length)}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {([30, 60, 'all'] as const).map((cap) => (
                <button
                  key={String(cap)}
                  type="button"
                  aria-pressed={sessionCap === cap}
                  onClick={() => setSessionCap(cap)}
                  className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold ${
                    sessionCap === cap
                      ? 'border-[var(--brand)] bg-[var(--brand)]/10 text-slate-900 dark:text-white'
                      : 'border-[var(--card-outline)] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cap === 'all' ? 'همهٔ درس' : `${toFaDigits(cap)} سؤال`}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={filteredQuestions.length === 0}
              onClick={() =>
                onStartCoursePractice(
                  currentSubject.id,
                  shuffleQuestions(filteredQuestions).slice(
                    0,
                    sessionCap === 'all' ? undefined : sessionCap,
                  ),
                )
              }
              className="cta disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              شروع جلسه با همین سقف
            </button>
            <p className="text-[11px] leading-6 text-slate-500 dark:text-slate-400">
              سقف جلسه انتخاب توست؛ متناسب با زمان امروز یکی را انتخاب کن.
            </p>
          </section>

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

          {/* تست تصادفی — یک سؤال در هر نوبت، به‌جای فهرست بلند */}
          <div className="panel flex flex-wrap items-center justify-between gap-2 p-3.5">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">تست تصادفی این درس</div>
              <div className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                یک تست از {toFaDigits(filteredQuestions.length)} تست انتخاب شده است.
              </div>
            </div>
            <button
              type="button"
              onClick={pickRandomQuestion}
              disabled={filteredQuestions.length === 0}
              className="min-h-[44px] rounded-xl border border-[var(--brand)] px-3 text-xs font-bold text-[var(--brand)] disabled:opacity-50"
            >
              تست تصادفی دیگر
            </button>
          </div>

          <div className="space-y-4">
            {filteredQuestions.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                سؤالی با فیلترهای انتخابی یافت نشد.
              </div>
            ) : (
              bankQuestion && [bankQuestion].map((q, qIndex) => {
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
                            ? 'تست تألیفی فصل'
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
                      <ContentReportButton contentType="question" contentId={q.id} />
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
