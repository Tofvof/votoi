import type { ReactNode } from 'react';

type BadgeVariant = 'blue' | 'green' | 'amber' | 'red' | 'purple' | 'neutral';

const variants: Record<BadgeVariant, string> = {
  blue: 'border-blue-100 bg-blue-50 text-blue-700',
  green: 'border-emerald-100 bg-emerald-50 text-emerald-700',
  amber: 'border-amber-100 bg-amber-50 text-amber-700',
  red: 'border-rose-100 bg-rose-50 text-rose-700',
  purple: 'border-violet-100 bg-violet-50 text-violet-700',
  neutral: 'border-border bg-slate-50 text-slate-600',
};

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

export default function Badge({ children, variant = 'blue', className = '' }: BadgeProps) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${variants[variant]} ${className}`}>
      {children}
    </span>
  );
}
