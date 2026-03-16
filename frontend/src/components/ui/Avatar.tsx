const COLORS = [
  'bg-blue-600', 'bg-emerald-600', 'bg-purple-600', 'bg-orange-600',
  'bg-pink-600', 'bg-cyan-600', 'bg-indigo-600', 'bg-teal-600',
  'bg-rose-600', 'bg-amber-600', 'bg-lime-600', 'bg-violet-600',
];

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const color = COLORS[hashStr(name) % COLORS.length];
  const initials = getInitials(name);
  const sizeClass = size === 'sm' ? 'w-7 h-7 text-[10px]' : size === 'lg' ? 'w-10 h-10 text-sm' : 'w-8 h-8 text-xs';
  return (
    <div className={`${sizeClass} ${color} rounded-full flex items-center justify-center text-white font-bold shrink-0 select-none`} title={name}>
      {initials}
    </div>
  );
}
