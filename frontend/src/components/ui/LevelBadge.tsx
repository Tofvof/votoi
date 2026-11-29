import type { Level } from '../../types/ui';

interface LevelBadgeProps {
  level: Level;
  className?: string;
}

const styles: Record<Level, { badge: string; dot: string }> = {
  Beginner: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-500',
  },
  Intermediate: {
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    dot: 'bg-blue-500',
  },
  Advanced: {
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    dot: 'bg-amber-500',
  },
};

export default function LevelBadge({ level, className = '' }: LevelBadgeProps) {
  const { badge, dot } = styles[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-wide ${badge} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dot}`} aria-hidden="true" />
      {level}
    </span>
  );
}
