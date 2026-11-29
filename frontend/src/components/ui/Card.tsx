import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
}

export default function Card({ children, className = '', hover = false }: CardProps) {
  return (
    <div
      className={`votoi-card p-5 sm:p-6 ${
        hover ? 'votoi-card-interactive cursor-pointer hover:border-blue-200 hover:bg-blue-50/40' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}
