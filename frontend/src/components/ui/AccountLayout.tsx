import type { ReactNode } from 'react';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';

interface AccountLayoutProps {
  title: string;
  description: string;
  children: ReactNode;
  backTo?: string;
  backLabel?: string;
}

export default function AccountLayout({ title, description, children, backTo = '/', backLabel = 'Về trang chủ' }: AccountLayoutProps) {
  return (
    <section className="account-layout">
      <div className="account-art" aria-hidden="true">
        <span className="account-brand"><BookOpen /> VOTOI</span>
        <img src="/votoi-cat.png" alt="" width="768" height="512" />
      </div>
      <div className="account-panel">
        <Link className="account-back" to={backTo}><ArrowLeft size={16} />{backLabel}</Link>
        <header><h1>{title}</h1><p>{description}</p></header>
        {children}
      </div>
    </section>
  );
}
