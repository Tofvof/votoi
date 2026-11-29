import type { ReactNode } from 'react';

type StatusTone = 'info' | 'success' | 'warning' | 'error';

interface StatusMessageProps {
  tone?: StatusTone;
  children: ReactNode;
  className?: string;
}

const toneClasses: Record<StatusTone, string> = {
  info: 'border-blue-100 bg-blue-50 text-blue-800',
  success: 'votoi-status-success',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
  error: 'votoi-status-error',
};

export default function StatusMessage({ tone = 'info', children, className = '' }: StatusMessageProps) {
  return (
    <div
      className={`rounded-xl border px-4 py-3 text-sm ${toneClasses[tone]} ${className}`}
      role={tone === 'error' ? 'alert' : 'status'}
    >
      {children}
    </div>
  );
}
