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
    <div>
      <div className="panel max-w-xl mx-auto mt-4 flex gap-1 p-1">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[var(--card-radius-sm)] px-3 text-xs font-bold cursor-pointer transition-colors ${
                active
                  ? 'bg-[var(--brand)] text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" /> {item.label}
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
