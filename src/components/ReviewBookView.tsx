import React, { useState } from 'react';
import { BookOpen, Layers, PenLine } from 'lucide-react';
import { FlashcardStudyView } from './FlashcardStudyView';
import { BookFlipStudyView } from './BookFlipStudyView';
import { PersonalFlashcardsView } from './PersonalFlashcardsView';

type ReviewTab = 'review' | 'book' | 'mine';

const TABS: Array<{ id: ReviewTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'review', label: 'مرور', icon: Layers },
  { id: 'book', label: 'کتاب', icon: BookOpen },
  { id: 'mine', label: 'کارت‌های من', icon: PenLine },
];

export const ReviewBookView: React.FC<{
  onOpenLessonNode?: (nodeId: string) => void;
  onExit?: () => void;
}> = ({ onOpenLessonNode, onExit }) => {
  const [tab, setTab] = useState<ReviewTab>('review');
  return (
    <div className="mx-auto w-full max-w-xl">
      <div
        role="tablist"
        aria-label="بخش‌های مرور کتاب و فلش‌کارت"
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
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] px-3 text-xs font-bold transition-colors ${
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
      {tab === 'review' && <FlashcardStudyView onOpenLessonNode={onOpenLessonNode} onExit={onExit} />}
      {tab === 'book' && <BookFlipStudyView />}
      {tab === 'mine' && <PersonalFlashcardsView />}
    </div>
  );
};
