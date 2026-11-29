import type { ReactNode } from 'react';
import './secondary.css';

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}

export default function PageHeader({ eyebrow, title, description, actions, className = '' }: PageHeaderProps) {
  return <header className={`study-heading ${className}`}>
    <div className="study-heading-copy">
      {eyebrow && <p className="study-heading-kicker">{eyebrow}</p>}
      <h1>{title}</h1>
      {description && <p className="study-heading-description">{description}</p>}
    </div>
    {actions && <div className="study-heading-actions">{actions}</div>}
  </header>;
}
