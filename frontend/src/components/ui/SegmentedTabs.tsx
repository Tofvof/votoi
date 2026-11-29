export interface TabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface SegmentedTabsProps<T extends string> {
  label: string;
  options: TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  orientation?: 'horizontal' | 'vertical';
}

export default function SegmentedTabs<T extends string>({
  label,
  options,
  value,
  onChange,
  className = '',
  orientation = 'horizontal',
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={label}
      aria-orientation={orientation}
      className={`inline-flex max-w-full gap-1 rounded-xl border border-border bg-slate-50 p-1 ${
        orientation === 'vertical' ? 'flex-col items-stretch' : 'overflow-x-auto'
      } ${className}`}
    >
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          tabIndex={value === option.value ? 0 : -1}
          onClick={() => onChange(option.value)}
          onKeyDown={(event) => {
            const forward = orientation === 'horizontal' ? 'ArrowRight' : 'ArrowDown';
            const back = orientation === 'horizontal' ? 'ArrowLeft' : 'ArrowUp';
            let next: number;
            if (event.key === forward) next = (index + 1) % options.length;
            else if (event.key === back) next = (index + options.length - 1) % options.length;
            else if (event.key === 'Home') next = 0;
            else if (event.key === 'End') next = options.length - 1;
            else return;
            event.preventDefault();
            onChange(options[next].value);
            event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus();
          }}
          className={`min-h-9 shrink-0 rounded-lg px-3 text-left text-sm font-medium transition ${
            value === option.value
              ? 'bg-surface text-blue-700 shadow-sm ring-1 ring-blue-100'
              : 'text-muted hover:bg-surface/70 hover:text-slate-900'
          }`}
        >
          {option.label}
          {option.count !== undefined && (
            <span className="ml-1.5 text-xs opacity-70">{option.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}
