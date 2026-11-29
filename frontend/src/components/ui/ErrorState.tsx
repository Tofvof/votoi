import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  title: string;
  description?: string;
  onRetry?: () => void;
  className?: string;
}

export default function ErrorState({ title, description, onRetry, className = '' }: ErrorStateProps) {
  return (
    <div role="alert" className={`votoi-status-error flex items-start gap-3 ${className}`}>
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {description && <p className="mt-1 leading-5">{description}</p>}
        {onRetry && (
          <button type="button" onClick={onRetry} className="votoi-quiet-button mt-2 min-h-8 px-2 py-1 text-xs">
            <RefreshCw className="size-3" aria-hidden="true" /> Try again
          </button>
        )}
      </div>
    </div>
  );
}
