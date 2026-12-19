import React, { useState } from 'react';
import { Layers, PenLine } from 'lucide-react';
import { FlashcardStudyView } from './FlashcardStudyView';
import { PersonalFlashcardsView } from './PersonalFlashcardsView';

type ReviewTab = 'review' | 'mine';

const TABS: Array<{ id: ReviewTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'review', label: 'مرور', icon: Layers },
  { id: 'mine', label: 'کارت‌های من', icon: PenLine },
];

export const ReviewBookView: React.FC<{
  selectedSubjectIds?: string[];
  isDark?: boolean;
  onOpenLessonNode?: (nodeId: string) => void;
  onExit?: () => void;
}> = ({ selectedSubjectIds = [], isDark = true, onOpenLessonNode, onExit }) => {
  const [tab, setTab] = useState<ReviewTab>('review');
  return (
    <div className="mx-auto w-full max-w-2xl">
      <div
        role="tablist"
        aria-label="بخش‌های فلش‌کارت"
        className="ael-surface mt-2 flex gap-1 p-1.5"
      >
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] px-3 text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? 'border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)]'
                  : 'border border-transparent text-[var(--text-2)] hover:bg-[var(--surface-2)]/60 hover:text-[var(--text)]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
      {tab === 'review' && (
        <FlashcardStudyView
          selectedSubjectIds={selectedSubjectIds}
          isDark={isDark}
          onOpenLessonNode={onOpenLessonNode}
          onExit={onExit}
        />
      )}
      {tab === 'mine' && <PersonalFlashcardsView />}
    </div>
  );
};
