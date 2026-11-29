import { Loader2 } from 'lucide-react';

interface LoadingStateProps {
  label: string;
  compact?: boolean;
  className?: string;
}

export default function LoadingState({ label, compact = false, className = '' }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`text-sm text-muted ${
        compact
          ? 'flex items-center justify-center gap-2 py-3'
          : 'votoi-card flex min-h-24 flex-col items-center justify-center gap-2 p-6'
      } ${className}`}
    >
      <div className={`flex items-center gap-2 ${compact ? '' : 'justify-center'}`}>
        <Loader2 className="size-4 animate-spin text-blue-600" aria-hidden="true" />
        <span>{label}</span>
      </div>
      {!compact && (
        <div aria-hidden="true" className="flex w-full max-w-56 items-center justify-center gap-2.5">
          <span className="votoi-skeleton h-2.5 w-24" />
          <span className="votoi-skeleton h-2.5 w-14" />
        </div>
      )}
    </div>
  );
}
