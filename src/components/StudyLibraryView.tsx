import React, { useState } from 'react';
import { BookOpen, Headphones } from 'lucide-react';
import { ExamMapLessonsView } from './ExamMapLessonsView';
import { AudioLessonsView } from './AudioLessonsView';

interface StudyLibraryViewProps {
  track?: string | null;
  level?: string | null;
  selectedSubjectIds?: string[];
  isDark?: boolean;
  onStartPractice?: () => void;
}

/**
 * مقصد «درس‌نامه و صوت» در نوار پایین: نمای اصلی، کتابخانهٔ درس‌های نقشهٔ
 * ملی آزمون است و آموزش صوتی موجود در تب دوم همان مقصد باقی می‌ماند؛ ساختار
 * ناوبری پایین تغییر نمی‌کند.
 */
export const StudyLibraryView: React.FC<StudyLibraryViewProps> = ({
  track,
  level,
  selectedSubjectIds = [],
  isDark = true,
  onStartPractice,
}) => {
  const [panel, setPanel] = useState<'lessons' | 'audio'>('lessons');

  return (
    <div className="space-y-4">
      <div
        className="inline-flex rounded-full border border-[var(--border)] bg-[var(--surface)] p-1"
        role="tablist"
        aria-label="بخش‌های مطالعه"
      >
        <button
          type="button"
          role="tab"
          aria-selected={panel === 'lessons'}
          onClick={() => setPanel('lessons')}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-bold transition-colors cursor-pointer ${
            panel === 'lessons'
              ? 'bg-[var(--brand)] text-[var(--brand-ink)]'
              : 'text-[var(--text-2)] hover:text-[var(--text)]'
          }`}
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          درس‌نامه‌ها
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={panel === 'audio'}
          onClick={() => setPanel('audio')}
          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-4 text-xs font-bold transition-colors cursor-pointer ${
            panel === 'audio'
              ? 'bg-[var(--brand)] text-[var(--brand-ink)]'
              : 'text-[var(--text-2)] hover:text-[var(--text)]'
          }`}
        >
          <Headphones className="h-4 w-4" aria-hidden="true" />
          آموزش صوتی
        </button>
      </div>

      {panel === 'lessons' ? (
        <ExamMapLessonsView track={track} level={level} isDark={isDark} />
      ) : (
        <AudioLessonsView
          selectedSubjectIds={selectedSubjectIds}
          isDark={isDark}
          onStartPractice={onStartPractice}
        />
      )}
    </div>
  );
};
