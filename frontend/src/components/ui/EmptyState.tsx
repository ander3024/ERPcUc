import { type ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="p-16 text-center">
      <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-slate-800/80 border border-slate-700/50 mb-4">
        {icon}
      </div>
      <p className="text-white font-semibold text-base mb-1">{title}</p>
      {description && <p className="text-slate-500 text-sm max-w-xs mx-auto mb-4">{description}</p>}
      {action && (
        <button onClick={action.onClick}
          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors">
          {action.label}
        </button>
      )}
    </div>
  );
}
