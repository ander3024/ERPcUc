import { useState, useRef, type ReactNode } from 'react';

interface TooltipProps {
  content: string;
  children: ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
}

export function Tooltip({ content, children, position = 'top' }: TooltipProps) {
  const [show, setShow] = useState(false);
  const timeout = useRef<ReturnType<typeof setTimeout>>();

  const enter = () => { clearTimeout(timeout.current); timeout.current = setTimeout(() => setShow(true), 400); };
  const leave = () => { clearTimeout(timeout.current); setShow(false); };

  const posClass = position === 'top' ? 'bottom-full left-1/2 -translate-x-1/2 mb-2'
    : position === 'bottom' ? 'top-full left-1/2 -translate-x-1/2 mt-2'
    : position === 'left' ? 'right-full top-1/2 -translate-y-1/2 mr-2'
    : 'left-full top-1/2 -translate-y-1/2 ml-2';

  return (
    <div className="relative inline-flex" onMouseEnter={enter} onMouseLeave={leave}>
      {children}
      {show && (
        <div className={`absolute z-50 px-2.5 py-1.5 text-xs text-white bg-slate-950 border border-slate-700 rounded-lg shadow-xl whitespace-nowrap pointer-events-none ${posClass}`}>
          {content}
        </div>
      )}
    </div>
  );
}
