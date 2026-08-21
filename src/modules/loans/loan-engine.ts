import {
  differenceInDays,
  addMonths,
  addYears,
  parseISO,
  isAfter,
  isBefore,
  endOfDay,
} from 'date-fns';
import { InterestFrequency, LoanDirection, LoanMode, LoanStatus, PaymentType } from './dto/create-loan.dto';

const PRECISION = 10;
const ROUNDING_PRECISION = 2;

const toPrecision = (num: number): number => Number(num.toFixed(PRECISION));
const roundToOutput = (num: number): number => Number(num.toFixed(ROUNDING_PRECISION));

const getDaysInPeriod = (frequency: InterestFrequency): number => {
  switch (frequency) {
    case InterestFrequency.MONTHLY:
      return 30;
    case InterestFrequency.YEARLY:
      return 365;
    default:
      return 30;
  }
};

const addPeriod = (date: Date, frequency: InterestFrequency, count: number = 1): Date => {
  switch (frequency) {
    case InterestFrequency.MONTHLY:
      return addMonths(date, count);
    case InterestFrequency.YEARLY:
      return addYears(date, count);
    default:
      return addMonths(date, count);
  }
};

const getPeriodsBetween = (
  startDate: Date,
  endDate: Date,
  frequency: InterestFrequency,
): number => {
  const daysDiff = differenceInDays(endDate, startDate);
  return Math.max(1, Math.floor(daysDiff / getDaysInPeriod(frequency)));
};

export interface RawPayment {
  id: string;
  amount: number;
  date: string;
  type: PaymentType;
  notes?: string;
}

export interface LoanInput {
  id: string;
  personName: string;
  direction: LoanDirection;
  loanMode: LoanMode;
  principalAmount: number;
  interestRate: number;
  interestFrequency: InterestFrequency;
  startDate: string;
  dueDate?: string | null;
  notes?: string | null;
  status: LoanStatus;
  payments: RawPayment[];
}

export interface PaymentScheduleItem {
  period: number;
  date: string;
  beginningBalance: number;
  interest: number;
  principal: number;
  endingBalance: number;
  paymentAmount: number;
}

export interface CalculatedLoanState {
  id: string;
  personName: string;
  direction: LoanDirection;
  loanMode: LoanMode;
  principalAmount: number;
  interestRate: number;
  interestFrequency: InterestFrequency;
  startDate: string;
  dueDate?: string | null;
  notes?: string | null;
  status: LoanStatus;
  payments: RawPayment[];
  principalOutstanding: number;
  accruedInterest: number;
  totalDue: number;
  totalRepaid: number;
  monthlyPayment: number;
  totalAmountWithInterest: number;
  nextPaymentDueDate: string | null;
  schedule: PaymentScheduleItem[];
}

export class LoanEngine {
  static calculateState(loan: LoanInput, currentDate: Date = new Date()): CalculatedLoanState {
    if (loan.loanMode === LoanMode.INTEREST_ONLY) {
      return this.calculateInterestOnly(loan, currentDate);
    }
    return this.calculateAmortized(loan, currentDate);
  }

  private static calculateInterestOnly(loan: LoanInput, currentDate: Date): CalculatedLoanState {
    const principal = toPrecision(loan.principalAmount);
    const sortedPayments = [...(loan.payments || [])].sort(
      (a, b) => parseISO(a.date).getTime() - parseISO(b.date).getTime(),
    );

    const totalPrincipalPaid = sortedPayments
      .filter((p) => p.type === PaymentType.PRINCIPAL)
      .reduce((sum, p) => sum + Number(p.amount), 0);
    const currentPrincipal = Math.max(0, toPrecision(principal - totalPrincipalPaid));

    // Accrued interest
    const rate = loan.interestRate / 100;
    const startDate = parseISO(loan.startDate);
    let accruedInterest = 0;

    if (!isAfter(startDate, currentDate) && currentPrincipal > 0) {
      let currentPeriodStart = startDate;
      const lastInterestPayment = sortedPayments
        .filter((p) => p.type === PaymentType.INTEREST || p.type === PaymentType.AMORTIZATION)
        .sort((a, b) => parseISO(b.date).getTime() - parseISO(a.date).getTime())[0];
      if (lastInterestPayment) {
        currentPeriodStart = parseISO(lastInterestPayment.date);
      }
      const daysDiff = differenceInDays(currentDate, currentPeriodStart);
      if (daysDiff > 0) {
        accruedInterest = toPrecision(currentPrincipal * (rate / 12) * (daysDiff / 30));
      }
    }

    const totalRepaid = sortedPayments.reduce((sum, p) => sum + Number(p.amount), 0);

    const interestPaymentsCount = sortedPayments.filter(
      (p) => p.type === PaymentType.INTEREST || p.type === PaymentType.AMORTIZATION,
    ).length;
    const nextDueDate = addPeriod(
      parseISO(loan.startDate),
      loan.interestFrequency,
      interestPaymentsCount + 1,
    );

    let status: LoanStatus = loan.status;
    if (currentPrincipal <= 0.01) {
      status = LoanStatus.SETTLED;
    } else if (loan.status === LoanStatus.CLOSED) {
      status = LoanStatus.CLOSED;
    } else if (loan.dueDate && isAfter(currentDate, endOfDay(parseISO(loan.dueDate)))) {
      status = LoanStatus.OVERDUE;
    } else if (nextDueDate && isBefore(nextDueDate, currentDate)) {
      status = LoanStatus.INTEREST_PENDING;
    } else {
      status = LoanStatus.ACTIVE;
    }

    const monthlyInterest = roundToOutput(toPrecision(loan.principalAmount * (loan.interestRate / 100 / 12)));
    const schedule: PaymentScheduleItem[] = [];
    for (let period = 1; period <= 12; period++) {
      schedule.push({
        period,
        date: addPeriod(parseISO(loan.startDate), loan.interestFrequency, period).toISOString(),
        beginningBalance: roundToOutput(principal),
        interest: roundToOutput(monthlyInterest),
        principal: 0,
        endingBalance: roundToOutput(principal),
        paymentAmount: roundToOutput(monthlyInterest),
      });
    }

    return {
      ...loan,
      principalOutstanding: roundToOutput(currentPrincipal),
      accruedInterest: roundToOutput(accruedInterest),
      totalDue: roundToOutput(currentPrincipal + accruedInterest),
      totalRepaid: roundToOutput(totalRepaid),
      monthlyPayment: monthlyInterest,
      totalAmountWithInterest: roundToOutput(principal + monthlyInterest * 12),
      nextPaymentDueDate: nextDueDate.toISOString(),
      status,
      schedule,
    };
  }

  private static calculateAmortized(loan: LoanInput, currentDate: Date): CalculatedLoanState {
    const principal = toPrecision(loan.principalAmount);
    const sortedPayments = [...(loan.payments || [])].sort(
      (a, b) => parseISO(a.date).getTime() - parseISO(b.date).getTime(),
    );

    const rate = loan.interestRate / 100;
    let remainingBalance = principal;
    let lastPaymentDate = parseISO(loan.startDate);

    for (const payment of sortedPayments) {
      const paymentDate = parseISO(payment.date);
      const daysDiff = Math.max(0, differenceInDays(paymentDate, lastPaymentDate));
      const interestAccrued = daysDiff > 0 && remainingBalance > 0
        ? toPrecision(remainingBalance * (rate / 365) * daysDiff)
        : 0;

      let paymentAmount = toPrecision(payment.amount);
      const interestPaid = Math.min(interestAccrued, paymentAmount);
      paymentAmount = toPrecision(paymentAmount - interestPaid);
      remainingBalance = toPrecision(remainingBalance - Math.min(remainingBalance, paymentAmount));
      lastPaymentDate = paymentDate;
      if (remainingBalance < 0) remainingBalance = 0;
    }

    const currentAccruedDays = Math.max(0, differenceInDays(currentDate, lastPaymentDate));
    const accruedInterest = currentAccruedDays > 0 && remainingBalance > 0
      ? toPrecision(remainingBalance * (rate / 365) * currentAccruedDays)
      : 0;

    const totalRepaid = sortedPayments.reduce((sum, p) => sum + Number(p.amount), 0);

    const installmentsPaidCount = sortedPayments.filter(
      (p) => p.type === PaymentType.AMORTIZATION || p.type === PaymentType.INTEREST,
    ).length;
    const nextDueDate = addPeriod(
      parseISO(loan.startDate),
      loan.interestFrequency,
      installmentsPaidCount + 1,
    );

    let status: LoanStatus = loan.status;
    if (remainingBalance <= 0.01) {
      status = LoanStatus.SETTLED;
    } else if (loan.status === LoanStatus.CLOSED) {
      status = LoanStatus.CLOSED;
    } else if (loan.dueDate && isAfter(currentDate, endOfDay(parseISO(loan.dueDate)))) {
      status = LoanStatus.OVERDUE;
    } else {
      status = LoanStatus.ACTIVE;
    }

    // Schedule calculation
    const totalPeriods = loan.dueDate
      ? getPeriodsBetween(parseISO(loan.startDate), parseISO(loan.dueDate), loan.interestFrequency)
      : 12;

    const periodRate = (loan.interestRate / 100) / (365 / getDaysInPeriod(loan.interestFrequency));
    let emi = 0;
    if (periodRate <= 0) {
      emi = principal / totalPeriods;
    } else {
      const factor = Math.pow(1 + periodRate, totalPeriods);
      emi = toPrecision((principal * periodRate * factor) / (factor - 1));
    }

    const schedule: PaymentScheduleItem[] = [];
    let scheduleBalance = principal;
    for (let period = 1; period <= totalPeriods; period++) {
      const interest = toPrecision(scheduleBalance * periodRate);
      const principalPayment = Math.min(toPrecision(emi - interest), scheduleBalance);
      const beginningBalance = scheduleBalance;
      scheduleBalance = toPrecision(scheduleBalance - principalPayment);

      schedule.push({
        period,
        date: addPeriod(parseISO(loan.startDate), loan.interestFrequency, period).toISOString(),
        beginningBalance: roundToOutput(beginningBalance),
        interest: roundToOutput(interest),
        principal: roundToOutput(principalPayment),
        endingBalance: roundToOutput(Math.max(0, scheduleBalance)),
        paymentAmount: roundToOutput(emi),
      });

      if (scheduleBalance <= 0.01) break;
    }

    return {
      ...loan,
      principalOutstanding: roundToOutput(remainingBalance),
      accruedInterest: roundToOutput(accruedInterest),
      totalDue: roundToOutput(remainingBalance + accruedInterest),
      totalRepaid: roundToOutput(totalRepaid),
      monthlyPayment: roundToOutput(emi),
      totalAmountWithInterest: roundToOutput(emi * totalPeriods),
      nextPaymentDueDate: nextDueDate.toISOString(),
      status,
      schedule,
    };
  }

  static calculatePortfolioSummary(loans: LoanInput[]) {
    let totalOwed = 0;
    let totalOwing = 0;
    let interestPaid = 0;
    let interestEarned = 0;
    let totalMonthlyPayments = 0;

    for (const loan of loans) {
      const state = this.calculateState(loan);
      if (loan.direction === LoanDirection.BORROWED) {
        totalOwed += state.principalOutstanding;
        interestPaid += state.accruedInterest;
        if (state.schedule.length > 0) {
          totalMonthlyPayments += state.schedule[0].paymentAmount;
        }
      } else {
        totalOwing += state.principalOutstanding;
        interestEarned += state.accruedInterest;
      }
    }

    return {
      totalOwed: roundToOutput(totalOwed),
      totalOwing: roundToOutput(totalOwing),
      netPosition: roundToOutput(totalOwing - totalOwed),
      interestPaid: roundToOutput(interestPaid),
      interestEarned: roundToOutput(interestEarned),
      totalMonthlyPayments: roundToOutput(totalMonthlyPayments),
    };
  }
}
