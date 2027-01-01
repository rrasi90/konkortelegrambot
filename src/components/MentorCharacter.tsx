import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { MENTORS, type MentorId, type MentorMood } from '../data/mentors';
import {
  MENTOR_CHANGED_EVENT,
  loadMentorId,
  nextMentorId,
  pickMentorLine,
  saveMentorId,
} from '../utils/mentor';

/**
 * انیمیشن‌های شخصیت فقط روی transform و opacity هستند تا روی گوشی‌های ضعیف
 * هم روان بمانند. با prefers-reduced-motion همه خاموش می‌شوند.
 */
const MENTOR_CSS = `
@keyframes ael-mentor-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
@keyframes ael-mentor-blink { 0%, 92%, 100% { transform: scaleY(1); } 96% { transform: scaleY(0.12); } }
@keyframes ael-mentor-wag { 0%, 100% { transform: rotate(-4deg); } 50% { transform: rotate(5deg); } }
@keyframes ael-mentor-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
@keyframes ael-mentor-nod { 0%, 100% { transform: rotate(0deg); } 50% { transform: rotate(2.5deg); } }
.ael-mentor-float { animation: ael-mentor-float 3.2s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
.ael-mentor-blink { animation: ael-mentor-blink 4.4s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
.ael-mentor-wag { animation: ael-mentor-wag 2.4s ease-in-out infinite; transform-box: fill-box; transform-origin: 10% 90%; }
.ael-mentor-pulse { animation: ael-mentor-pulse 1.8s ease-in-out infinite; }
.ael-mentor-nod { animation: ael-mentor-nod 3.6s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
.ael-mentor-interactive:hover .ael-mentor-float { animation-duration: 1.2s; }
@media (prefers-reduced-motion: reduce) {
  .ael-mentor-float, .ael-mentor-blink, .ael-mentor-wag, .ael-mentor-pulse, .ael-mentor-nod { animation: none; }
}
`;

interface MentorCharacterProps {
  mentorId: MentorId;
  size?: number;
  className?: string;
  /** وقتی شخصیت تزئینی است و نامش جای دیگری خوانده می‌شود. */
  decorative?: boolean;
}

export const MentorCharacter: React.FC<MentorCharacterProps> = ({
  mentorId,
  size = 64,
  className = '',
  decorative = false,
}) => {
  const mentor = MENTORS[mentorId];

  return (
    <svg
      viewBox="0 0 120 120"
      width={size}
      height={size}
      className={className}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : mentor.name}
    >
      <style>{MENTOR_CSS}</style>
      {mentorId === 'owl' && (
        <g className="ael-mentor-float">
          <path
            d="M47 98 v7 M52 98 v7 M68 98 v7 M73 98 v7"
            fill="none"
            stroke={mentor.ink}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path d="M34 42 L30 24 L47 34 Z" fill={mentor.ink} />
          <path d="M86 42 L90 24 L73 34 Z" fill={mentor.ink} />
          <ellipse cx="60" cy="64" rx="30" ry="34" fill={mentor.ink} />
          <ellipse cx="30" cy="68" rx="8" ry="18" fill={mentor.ink} />
          <ellipse cx="90" cy="68" rx="8" ry="18" fill={mentor.ink} />
          <ellipse cx="60" cy="75" rx="19" ry="21" fill={mentor.soft} opacity="0.94" />
          <path
            d="M52 73 q4 5 8 0 M60 73 q4 5 8 0 M55 85 q5 5 10 0"
            fill="none"
            stroke={mentor.ink}
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.25"
          />
          <g className="ael-mentor-blink">
            <circle cx="48" cy="54" r="12" fill="#ffffff" />
            <circle cx="72" cy="54" r="12" fill="#ffffff" />
            <circle cx="48" cy="54" r="5.5" fill="#0f172a" />
            <circle cx="72" cy="54" r="5.5" fill="#0f172a" />
            <circle cx="46.5" cy="52" r="1.8" fill="#ffffff" />
            <circle cx="70.5" cy="52" r="1.8" fill="#ffffff" />
          </g>
          <path d="M60 60 L53 68 L67 68 Z" fill="#f59e0b" />
        </g>
      )}

      {mentorId === 'fox' && (
        <g className="ael-mentor-float">
          <g className="ael-mentor-wag">
            <path d="M84 86 q24 8 18 -22 q-3 14 -18 12 Z" fill={mentor.ink} />
            <path d="M100 68 q4 5 2 10 q-4 -5 -2 -10 Z" fill={mentor.soft} opacity="0.8" />
          </g>
          <ellipse cx="60" cy="86" rx="20" ry="18" fill={mentor.ink} />
          <ellipse cx="60" cy="90" rx="11" ry="11" fill={mentor.soft} />
          <g className="ael-mentor-nod">
            <path d="M32 44 L28 22 L48 34 Z" fill={mentor.ink} />
            <path d="M88 44 L92 22 L72 34 Z" fill={mentor.ink} />
            <ellipse cx="60" cy="54" rx="30" ry="25" fill={mentor.ink} />
            <path d="M60 62 q-18 14 -26 -2 q8 -12 26 -6 Z" fill={mentor.soft} />
            <path d="M60 62 q18 14 26 -2 q-8 -12 -26 -6 Z" fill={mentor.soft} />
            <g className="ael-mentor-blink">
              <ellipse cx="46" cy="50" rx="5.5" ry="6.5" fill="#0f172a" />
              <ellipse cx="74" cy="50" rx="5.5" ry="6.5" fill="#0f172a" />
              <circle cx="44.5" cy="48" r="1.8" fill="#ffffff" />
              <circle cx="72.5" cy="48" r="1.8" fill="#ffffff" />
            </g>
            <path d="M54 64 L66 64 L60 71 Z" fill="#1e293b" />
          </g>
        </g>
      )}

      {mentorId === 'robot' && (
        <g className="ael-mentor-float">
          <line x1="60" y1="30" x2="60" y2="16" stroke={mentor.ink} strokeWidth="3" strokeLinecap="round" />
          <circle cx="60" cy="12" r="5" fill="#10b981" className="ael-mentor-pulse" />
          <rect x="18" y="46" width="8" height="18" rx="4" fill={mentor.ink} />
          <rect x="94" y="46" width="8" height="18" rx="4" fill={mentor.ink} />
          <rect x="26" y="30" width="68" height="52" rx="16" fill={mentor.ink} />
          <rect x="34" y="40" width="52" height="32" rx="10" fill={mentor.soft} />
          <g className="ael-mentor-blink">
            <circle cx="48" cy="54" r="6" fill={mentor.ink} />
            <circle cx="72" cy="54" r="6" fill={mentor.ink} />
            <circle cx="46.5" cy="52" r="1.8" fill="#ffffff" />
            <circle cx="70.5" cy="52" r="1.8" fill="#ffffff" />
          </g>
          <path d="M52 64 q8 5 16 0" fill="none" stroke={mentor.ink} strokeWidth="2.5" strokeLinecap="round" />
          <rect x="36" y="86" width="48" height="22" rx="10" fill={mentor.ink} />
          <circle cx="60" cy="97" r="4" fill={mentor.soft} />
        </g>
      )}

      {mentorId === 'lion' && (
        <g className="ael-mentor-float">
          <g className="ael-mentor-nod">
            <circle cx="60" cy="58" r="36" fill={mentor.ink} />
            <circle cx="35" cy="34" r="12" fill={mentor.ink} />
            <circle cx="85" cy="34" r="12" fill={mentor.ink} />
            <circle cx="28" cy="66" r="12" fill={mentor.ink} />
            <circle cx="92" cy="66" r="12" fill={mentor.ink} />
            <circle cx="44" cy="88" r="12" fill={mentor.ink} />
            <circle cx="76" cy="88" r="12" fill={mentor.ink} />
            <circle cx="38" cy="38" r="8" fill={mentor.soft} opacity="0.9" />
            <circle cx="82" cy="38" r="8" fill={mentor.soft} opacity="0.9" />
            <circle cx="60" cy="58" r="26" fill={mentor.soft} />
            <g className="ael-mentor-blink">
              <circle cx="49" cy="53" r="4" fill="#0f172a" />
              <circle cx="71" cy="53" r="4" fill="#0f172a" />
              <circle cx="47.8" cy="51.5" r="1.4" fill="#ffffff" />
              <circle cx="69.8" cy="51.5" r="1.4" fill="#ffffff" />
            </g>
            <ellipse cx="60" cy="68" rx="14" ry="10" fill="#ffffff" opacity="0.85" />
            <path d="M54 64 h12 l-6 6 Z" fill="#7c2d12" />
            <path
              d="M60 70 v4 M60 74 q-4 3 -7 0 M60 74 q4 3 7 0"
              fill="none"
              stroke="#7c2d12"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
        </g>
      )}
    </svg>
  );
};

interface MentorBubbleProps {
  mood?: MentorMood;
  className?: string;
  /** دکمهٔ عوض‌کردن همراه؛ در ثبت‌نام لازم نیست. */
  allowChange?: boolean;
}

/**
 * کارت همراه مطالعه: شخصیت متحرک + یک جملهٔ کوتاه. زدن روی شخصیت جمله را
 * عوض می‌کند و «همراه بعدی» شخصیت را تغییر می‌دهد.
 */
export const MentorBubble: React.FC<MentorBubbleProps> = ({
  mood = 'idle',
  className = '',
  allowChange = true,
}) => {
  const [mentorId, setMentorId] = useState<MentorId>(() => loadMentorId());
  const [seed, setSeed] = useState(0);

  useEffect(() => {
    const refresh = () => setMentorId(loadMentorId());
    window.addEventListener(MENTOR_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(MENTOR_CHANGED_EVENT, refresh);
  }, []);

  const mentor = MENTORS[mentorId];
  const line = useMemo(() => pickMentorLine(mentorId, mood, { seed }), [mentorId, mood, seed]);

  const cycleLine = () => {
    setSeed((value) => value + 1);
  };

  const cycleMentor = () => {
    const next = nextMentorId(mentorId);
    saveMentorId(next);
    setMentorId(next);
    setSeed(0);
  };

  return (
    <section className={`glass flex items-center gap-3 p-3 ${className}`} aria-label="همراه مطالعه">
      <button
        type="button"
        onClick={cycleLine}
        className="ael-mentor-interactive shrink-0 rounded-2xl p-1 cursor-pointer"
        aria-label={`جملهٔ تازه از ${mentor.name}`}
      >
        <MentorCharacter mentorId={mentorId} size={64} decorative />
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="text-xs font-bold text-[var(--brand)]">{mentor.name}</span>
          <span className="text-[11px] text-[var(--text-3)]">{mentor.title}</span>
        </div>
        <p key={`${mentorId}-${seed}-${mood}`} className="mt-1 text-sm leading-6 text-[var(--text-2)]">
          {line}
        </p>
        {allowChange && (
          <button
            type="button"
            onClick={cycleMentor}
            className="mt-1.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2 text-[11px] font-bold text-[var(--text-2)] transition-colors hover:bg-[var(--brand-soft)] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            همراه بعدی
          </button>
        )}
      </div>
    </section>
  );
};
