interface ProgressBarProps {
  value: number; // 0–100
  className?: string;
  color?: 'purple' | 'blue' | 'green' | 'amber';
  size?: 'sm' | 'md';
}

const colorMap = {
  purple: 'rgb(var(--color-primary))',
  blue: 'rgb(var(--color-primary))',
  green: 'rgb(var(--color-success))',
  amber: 'rgb(var(--color-warning))',
};

const sizeMap = {
  sm: 'h-1.5',
  md: 'h-2.5',
};

export default function ProgressBar({
  value,
  className = '',
  color = 'purple',
  size = 'md',
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value));
  return (
    <div className={`w-full overflow-hidden rounded-full bg-surface-soft ${sizeMap[size]} ${className}`}>
      <div
        className={`votoi-progress-value ${sizeMap[size]} w-full rounded-full`}
        style={{ transform: `scaleX(${clamped / 100})`, backgroundColor: colorMap[color] }}
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
      />
    </div>
  );
}
