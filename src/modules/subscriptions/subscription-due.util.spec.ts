import { computePendingDueDate, advanceDueDate, toDateOnly, calendarParts, shouldAutoChargeOnCreate } from './subscription-due.util';

describe('computePendingDueDate', () => {
  const now = new Date(2026, 7, 26); // 26 Aug 2026

  it('shows this month billing day when next due was stored as next month', () => {
    const due = computePendingDueDate({
      startDate: '2026-07-27T00:00:00.000Z',
      nextDueDate: '2026-09-27T00:00:00.000Z',
      frequency: 'Monthly',
      now,
    });
    expect(due.getFullYear()).toBe(2026);
    expect(due.getMonth()).toBe(7);
    expect(due.getDate()).toBe(27);
  });

  it('keeps UTC midnight day (28) without shifting to 27', () => {
    const due = computePendingDueDate({
      startDate: '2026-08-28T00:00:00.000Z',
      nextDueDate: '2026-08-28T00:00:00.000Z',
      frequency: 'Monthly',
      now,
    });
    expect(toDateOnly(due)).toBe('2026-08-28');
  });

  it('keeps future startDate in current month as next due date', () => {
    const due = computePendingDueDate({
      startDate: '2026-08-29T00:00:00.000Z',
      nextDueDate: '2026-08-29T00:00:00.000Z',
      frequency: 'Monthly',
      now,
    });
    expect(toDateOnly(due)).toBe('2026-08-29');
  });

  it('keeps future startDate in next month as next due date', () => {
    const due = computePendingDueDate({
      startDate: '2026-09-29T00:00:00.000Z',
      nextDueDate: '2026-09-29T00:00:00.000Z',
      frequency: 'Monthly',
      now,
    });
    expect(toDateOnly(due)).toBe('2026-09-29');
  });

  it('keeps next month after current cycle is paid', () => {
    const due = computePendingDueDate({
      startDate: '2026-07-27T00:00:00.000Z',
      nextDueDate: '2026-09-27T00:00:00.000Z',
      frequency: 'Monthly',
      lastPaymentDate: '2026-08-20T00:00:00.000Z',
      now,
    });
    expect(due.getMonth()).toBe(8);
    expect(due.getDate()).toBe(27);
  });

  it('advances one month from pending due', () => {
    const pending = computePendingDueDate({
      nextDueDate: '2026-09-28T00:00:00.000Z',
      frequency: 'Monthly',
      now,
    });
    const next = advanceDueDate(pending, 'Monthly');
    expect(next.getMonth()).toBe(pending.getMonth() + 1);
    expect(next.getDate()).toBe(pending.getDate());
  });
});

describe('calendarParts', () => {
  it('reads date-only strings', () => {
    expect(calendarParts('2026-08-28')).toEqual({ y: 2026, m: 7, d: 28 });
  });

  it('reads UTC midnight as that calendar day', () => {
    expect(calendarParts('2026-08-28T00:00:00.000Z')).toEqual({ y: 2026, m: 7, d: 28 });
  });
});


describe('shouldAutoChargeOnCreate', () => {
  const now = new Date(2026, 7, 26);

  it('charges when due is today in current month', () => {
    expect(shouldAutoChargeOnCreate('2026-08-26', now)).toBe(true);
  });

  it('charges when due is earlier this month', () => {
    expect(shouldAutoChargeOnCreate('2026-08-10', now)).toBe(true);
  });

  it('does not charge future days this month', () => {
    expect(shouldAutoChargeOnCreate('2026-08-28', now)).toBe(false);
  });

  it('does not charge dates in other months', () => {
    expect(shouldAutoChargeOnCreate('2026-07-26', now)).toBe(false);
    expect(shouldAutoChargeOnCreate('2026-09-01', now)).toBe(false);
  });
});
