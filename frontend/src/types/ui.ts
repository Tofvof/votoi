// Shared UI prop types used across reusable components

export type Level = 'Beginner' | 'Intermediate' | 'Advanced';
export type ActivityType = 'vocab' | 'lesson' | 'quiz' | 'listening';

export interface StatCardData {
  title: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
  accent?: 'purple' | 'blue' | 'green' | 'amber';
}
