import { useState, useRef, useEffect } from 'react';
import { Settings2, Eye, EyeOff } from 'lucide-react';

interface Column {
  key: string;
  label: string;
  default?: boolean;
}

interface ColumnConfigProps {
  storageKey: string;
  columns: Column[];
  visibleColumns: string[];
  onChange: (visible: string[]) => void;
}

export function useColumnConfig(storageKey: string, allColumns: Column[]): [string[], (v: string[]) => void] {
  const [visible, setVisible] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('erp-cols-' + storageKey);
      if (saved) return JSON.parse(saved);
    } catch {}
    return allColumns.filter(c => c.default !== false).map(c => c.key);
  });

  const update = (v: string[]) => {
    setVisible(v);
    localStorage.setItem('erp-cols-' + storageKey, JSON.stringify(v));
  };

  return [visible, update];
}

export function ColumnConfigButton({ storageKey, columns, visibleColumns, onChange }: ColumnConfigProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const toggle = (key: string) => {
    if (visibleColumns.includes(key)) {
      if (visibleColumns.length <= 2) return;
      onChange(visibleColumns.filter(k => k !== key));
    } else {
      onChange([...visibleColumns, key]);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg" title="Configurar columnas">
        <Settings2 className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 w-56 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-50 py-2">
          <div className="px-3 py-1.5 text-xs text-slate-500 font-medium uppercase tracking-wide">Columnas visibles</div>
          {columns.map(col => (
            <button key={col.key} onClick={() => toggle(col.key)}
              className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-800 transition-colors text-left">
              {visibleColumns.includes(col.key)
                ? <Eye className="w-3.5 h-3.5 text-blue-400" />
                : <EyeOff className="w-3.5 h-3.5 text-slate-600" />}
              <span className={visibleColumns.includes(col.key) ? 'text-sm text-white' : 'text-sm text-slate-500'}>{col.label}</span>
            </button>
          ))}
          <div className="border-t border-slate-700 mt-1 pt-1 px-3">
            <button onClick={() => onChange(columns.filter(c => c.default !== false).map(c => c.key))} className="text-xs text-slate-500 hover:text-white py-1">
              Restaurar predeterminadas
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
