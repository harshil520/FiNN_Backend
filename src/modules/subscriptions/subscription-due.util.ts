import { addMonths, addYears, isAfter, isBefore } from 'date-fns';

export type SubFrequency = 'Monthly' | 'Yearly';

/** Local calendar day at midnight (no UTC shift). */
function localDate(year: number, monthIndex: number, day: number): Date {
  return new Date(year, monthIndex, day, 0, 0, 0, 0);
}

/**
 * Read the intended calendar Y/M/D from stored values.
 * - YYYY-MM-DD → that day
 * - …T00:00:00Z → UTC calendar day (Flutter date-only convention)
 * - other datetimes → local calendar day (handles IST midnight→UTC shifts)
 */
export function calendarParts(value: string | Date): { y: number; m: number; d: number } {
  if (typeof value === 'string') {
    const dateOnly = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnly) {
      return { y: Number(dateOnly[1]), m: Number(dateOnly[2]) - 1, d: Number(dateOnly[3]) };
    }
    const utcMidnight = value.match(
      /^(\d{4})-(\d{2})-(\d{2})T00:00:00(?:\.\d+)?Z$/i,
    );
    if (utcMidnight) {
      return {
        y: Number(utcMidnight[1]),
        m: Number(utcMidnight[2]) - 1,
        d: Number(utcMidnight[3]),
      };
    }
  }
  const dt = value instanceof Date ? value : new Date(value);
  return { y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate() };
}

/** Serialize as YYYY-MM-DD so clients never shift by timezone. */
export function toDateOnly(value: Date | string): string {
  const { y, m, d } = calendarParts(value instanceof Date ? value : value);
  const mm = String(m + 1).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  return `${y}-${mm}-${dd}`;
}

function addPeriod(date: Date, frequency: SubFrequency): Date {
  return frequency === 'Yearly' ? addYears(date, 1) : addMonths(date, 1);
}

function subPeriod(date: Date, frequency: SubFrequency): Date {
  return frequency === 'Yearly' ? addYears(date, -1) : addMonths(date, -1);
}

function normalizeFrequency(frequency: string): SubFrequency {
  return String(frequency).toLowerCase() === 'yearly' ? 'Yearly' : 'Monthly';
}

function billingDateInMonth(year: number, monthIndex: number, day: number): Date {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return localDate(year, monthIndex, Math.min(day, lastDay));
}

function asLocalCalendarDate(value: string | Date): Date {
  const { y, m, d } = calendarParts(value);
  return localDate(y, m, d);
}

/**
 * Unpaid installment due date: this month's billing day while that cycle is still
 * pending (even if next_due_date was stored as next month).
 */
export function computePendingDueDate(params: {
  startDate?: string | Date | null;
  nextDueDate: string | Date;
  frequency: SubFrequency | string;
  lastPaymentDate?: string | Date | null;
  now?: Date;
}): Date {
  const frequency = normalizeFrequency(String(params.frequency));
  const now = params.now ?? new Date();
  const today = localDate(now.getFullYear(), now.getMonth(), now.getDate());
  const start = asLocalCalendarDate(params.startDate || params.nextDueDate);
  const lastPay = params.lastPaymentDate
    ? asLocalCalendarDate(params.lastPaymentDate)
    : null;
  const billingDay = start.getDate();

  const thisCycle = billingDateInMonth(today.getFullYear(), today.getMonth(), billingDay);

  const paidThisCycle = (due: Date) => {
    if (!lastPay) return false;
    return isAfter(lastPay, subPeriod(due, frequency));
  };

  const startIsCurrentOrNextPeriod =
    !isBefore(thisCycle, start) ||
    (!isAfter(start, addPeriod(thisCycle, frequency)) && isAfter(start, thisCycle));

  if (
    frequency === 'Monthly' &&
    isBefore(start, today) &&
    startIsCurrentOrNextPeriod &&
    !paidThisCycle(thisCycle)
  ) {
    return thisCycle;
  }

  let current = start;
  while (isBefore(current, today)) {
    current = addPeriod(current, frequency);
  }
  if (lastPay && isAfter(lastPay, subPeriod(current, frequency))) {
    current = addPeriod(current, frequency);
  }
  return current;
}

export function advanceDueDate(from: Date, frequency: SubFrequency | string): Date {
  return addPeriod(from, normalizeFrequency(String(frequency)));
}

function startOfLocalDay(now: Date): Date {
  return localDate(now.getFullYear(), now.getMonth(), now.getDate());
}

/** True when the calendar day is today or earlier. */
export function isOnOrBeforeToday(value: string | Date, now: Date = new Date()): boolean {
  return !isAfter(asLocalCalendarDate(value), startOfLocalDay(now));
}

/**
 * Auto-charge on create only when the chosen due date is in the *current*
 * month and on or before today (already-occurred installment).
 */
export function shouldAutoChargeOnCreate(
  dueDate: string | Date,
  now: Date = new Date(),
): boolean {
  const due = asLocalCalendarDate(dueDate);
  const today = startOfLocalDay(now);
  return (
    due.getFullYear() === today.getFullYear() &&
    due.getMonth() === today.getMonth() &&
    !isAfter(due, today)
  );
}
