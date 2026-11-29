import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

interface FieldProps {
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}

export function FormField({ label, hint, className = '', children }: FieldProps) {
  return (
    <label className={`votoi-label ${className}`}>
      <span>{label}</span>
      {children}
      {hint && <span className="text-xs font-normal text-muted">{hint}</span>}
    </label>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement>;
type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;
type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export function TextInput({ className = '', ...props }: InputProps) {
  return <input className={`votoi-input ${className}`} {...props} />;
}

export function SelectInput({ className = '', ...props }: SelectProps) {
  return <select className={`votoi-select ${className}`} {...props} />;
}

export function TextArea({ className = '', ...props }: TextareaProps) {
  return <textarea className={`votoi-textarea ${className}`} {...props} />;
}
