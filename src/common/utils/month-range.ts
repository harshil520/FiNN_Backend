/** Calendar YYYY-MM-DD bounds for a month (avoids UTC startOfMonth shifts). */
export function resolveMonthDateOnlyRange(monthKey?: string, now: Date = new Date()) {
  const year = monthKey ? Number(monthKey.split('-')[0]) : now.getFullYear();
  const month = monthKey ? Number(monthKey.split('-')[1]) : now.getMonth() + 1;
  const pad = (n: number) => String(n).padStart(2, '0');
  const lastDay = new Date(year, month, 0).getDate();
  const monthStart = `${year}-${pad(month)}-01`;
  const monthEnd = `${year}-${pad(month)}-${pad(lastDay)}`;

  const prevMonth = month === 1 ? 12 : month - 1;
  const prevYear = month === 1 ? year - 1 : year;
  const prevLast = new Date(prevYear, prevMonth, 0).getDate();
  const prevStart = `${prevYear}-${pad(prevMonth)}-01`;
  const prevEnd = `${prevYear}-${pad(prevMonth)}-${pad(prevLast)}`;

  return { year, month, monthStart, monthEnd, prevStart, prevEnd };
}
