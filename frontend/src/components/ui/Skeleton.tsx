export function SkeletonRow({ cols = 6 }: { cols?: number }) {
  return (
    <tr className="border-b border-slate-700/30">
      {Array.from({ length: cols }).map((_, i) => (
        <td key={i} className="px-4 py-3">
          <div className="h-4 bg-slate-700/60 rounded animate-pulse" style={{ width: `${50 + Math.random() * 40}%` }} />
        </td>
      ))}
    </tr>
  );
}

export function SkeletonTable({ rows = 8, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="overflow-hidden">
      <table className="w-full">
        <thead>
          <tr className="border-b border-slate-700">
            {Array.from({ length: cols }).map((_, i) => (
              <th key={i} className="px-4 py-3">
                <div className="h-3 bg-slate-700/40 rounded animate-pulse w-16" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, i) => (
            <SkeletonRow key={i} cols={cols} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function SkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-4 gap-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-slate-800 rounded-xl p-4 border border-slate-700">
          <div className="flex items-center justify-between mb-3">
            <div className="h-3 bg-slate-700/60 rounded animate-pulse w-20" />
            <div className="w-5 h-5 bg-slate-700/40 rounded animate-pulse" />
          </div>
          <div className="h-7 bg-slate-700/60 rounded animate-pulse w-16" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonPanel() {
  return (
    <div className="flex flex-col h-full animate-pulse">
      <div className="p-5 border-b border-slate-700 space-y-2">
        <div className="flex items-center gap-2">
          <div className="h-5 bg-slate-700/60 rounded w-32" />
          <div className="h-5 bg-slate-700/40 rounded-full w-16" />
        </div>
        <div className="h-4 bg-slate-700/40 rounded w-40" />
      </div>
      <div className="flex-1 p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {[1,2,3,4].map(i => (
            <div key={i} className="bg-slate-700/30 rounded-lg p-3 space-y-2">
              <div className="h-3 bg-slate-700/40 rounded w-12" />
              <div className="h-4 bg-slate-700/60 rounded w-20" />
            </div>
          ))}
        </div>
        <div className="bg-slate-700/30 rounded-xl p-4 space-y-3">
          {[1,2,3].map(i => (
            <div key={i} className="flex justify-between">
              <div className="h-4 bg-slate-700/40 rounded w-20" />
              <div className="h-4 bg-slate-700/60 rounded w-16" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
