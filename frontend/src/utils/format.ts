export const formatCurrency = (amount: number, currency = 'EUR') =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount || 0);

export const formatDate = (date: string | Date) =>
  new Intl.DateTimeFormat('es-ES').format(new Date(date));

export const formatNumber = (n: number, decimals = 2) =>
  new Intl.NumberFormat('es-ES', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n || 0);

export function relativeDate(dateStr: string): { text: string; exact: string; isRelative: boolean } {
  if (!dateStr) return { text: '-', exact: '-', isRelative: false };
  const d = new Date(dateStr);
  const now = new Date();
  const exact = d.toLocaleDateString('es-ES');
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
  const absDays = Math.abs(diffDays);

  if (absDays > 60) return { text: exact, exact, isRelative: false };

  if (absDays === 0) return { text: 'hoy', exact, isRelative: true };
  if (diffDays === 1) return { text: 'ayer', exact, isRelative: true };
  if (diffDays === -1) return { text: 'manana', exact, isRelative: true };

  if (diffDays > 0) {
    if (absDays < 7) return { text: `hace ${absDays} dias`, exact, isRelative: true };
    const weeks = Math.round(absDays / 7);
    if (weeks <= 4) return { text: `hace ${weeks} sem.`, exact, isRelative: true };
    const months = Math.round(absDays / 30);
    return { text: `hace ${months} ${months === 1 ? 'mes' : 'meses'}`, exact, isRelative: true };
  } else {
    if (absDays < 7) return { text: `en ${absDays} dias`, exact, isRelative: true };
    const weeks = Math.round(absDays / 7);
    if (weeks <= 4) return { text: `en ${weeks} sem.`, exact, isRelative: true };
    const months = Math.round(absDays / 30);
    return { text: `en ${months} ${months === 1 ? 'mes' : 'meses'}`, exact, isRelative: true };
  }
}

export function getDaysOverdue(dateStr: string): number {
  if (!dateStr) return 0;
  const d = new Date(dateStr);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  d.setHours(0, 0, 0, 0);
  const diff = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diff);
}
