/**
 * Pure financial calculation functions for retirement planning.
 */

export const LIFE_EXPECTANCY = {
  male: 77.42,
  female: 84.30,
} as const;

export type Gender = 'male' | 'female';

/**
 * Remaining life expectancy (years) by age — how many more years a person
 * who has already reached that age can expect to live, on average.
 * Source: Ministry of the Interior, ROC 113 (2024) Simplified Life Table,
 * Table 1 (national). Grid points every 5 years from age 30; the age-85
 * entry is the 85+ value.
 */
export const REMAINING_LIFE_EXPECTANCY = {
  ages: [30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85],
  male: [48.47, 43.66, 38.96, 34.43, 30.11, 25.99, 22.08, 18.35, 14.81, 11.57, 8.58, 5.70],
  female: [55.06, 50.17, 45.33, 40.56, 35.87, 31.29, 26.79, 22.41, 18.20, 14.27, 10.68, 7.40],
} as const;

/**
 * Look up remaining life expectancy for `gender` at `age`.
 * Ages between grid points are linearly interpolated;
 * ages below 30 use the age-30 value, ages above 85 use the 85+ value.
 */
export function getRemainingLifeExpectancy(gender: Gender, age: number): number {
  const { ages, male, female } = REMAINING_LIFE_EXPECTANCY;
  const values = gender === 'male' ? male : female;
  const firstAge = ages[0];
  const lastAge = ages[ages.length - 1];
  if (age <= firstAge) return values[0];
  if (age >= lastAge) return values[values.length - 1];
  for (let i = 0; i < ages.length - 1; i++) {
    if (age >= ages[i] && age <= ages[i + 1]) {
      const ratio = (age - ages[i]) / (ages[i + 1] - ages[i]);
      return values[i] + ratio * (values[i + 1] - values[i]);
    }
  }
  return values[values.length - 1];
}

/**
 * Number of years the retirement fund must cover, based on the remaining
 * life expectancy at the retirement age (rounded to whole years).
 */
export function calculateRetirementYears(gender: Gender, retireAge: number): number {
  return Math.max(Math.round(getRemainingLifeExpectancy(gender, retireAge)), 1);
}

export function calculateFutureExpense(
  annualExpense: number,
  inflationRate: number,
  years: number
): number {
  return annualExpense * Math.pow(1 + inflationRate / 100, years);
}

/**
 * 4% Rule: the classic safe withdrawal rate target.
 * Target = futureAnnualExpense × 25 (i.e. 1/4% = 25x multiplier).
 * Assumes portfolio stays invested and grows indefinitely.
 */
export function calculateRetirementTarget(
  futureAnnualExpense: number
): number {
  return futureAnnualExpense * 25;
}

/**
 * Minimum target via finite annuity PV formula.
 * Calculates how much you need to fund exactly `retirementYears` years,
 * then reaching zero — i.e. the "just enough" spend-down amount.
 * Uses real return = (1 + nominal) / (1 + inflation) - 1.
 */
export function calculateMinimumTarget(
  futureAnnualExpense: number,
  retirementYears: number,
  annualReturn: number,  // percent e.g. 6
  inflationRate: number  // percent e.g. 2
): number {
  const realReturn = (1 + annualReturn / 100) / (1 + inflationRate / 100) - 1;
  if (retirementYears <= 0) return 0;
  if (realReturn <= 0) return futureAnnualExpense * retirementYears;
  return futureAnnualExpense * (1 - Math.pow(1 + realReturn, -retirementYears)) / realReturn;
}

export function calculateMonthlySaving(
  target: number,
  years: number,
  annualReturn: number = 0.06
): number {
  const monthlyReturn = annualReturn / 12;
  const months = years * 12;
  if (monthlyReturn === 0) return target / months;
  return target / ((Math.pow(1 + monthlyReturn, months) - 1) / monthlyReturn);
}

/**
 * Future value of a lump-sum current savings after `years` of growth.
 * FV = PV × (1 + r)^n
 */
export function calculateFutureValueOfSavings(
  currentSavings: number,
  annualReturn: number,  // percent e.g. 6
  years: number
): number {
  return currentSavings * Math.pow(1 + annualReturn / 100, years);
}

export interface WithdrawalRow {
  year: number;
  age: number;
  boyBalance: number;
  withdrawal: number;
  eoyBalance: number;
}

/**
 * Generate a year-by-year withdrawal schedule for retirement.
 * Year 1 withdrawal = futureAnnualExpense (4% of target).
 * Each subsequent year: withdrawal adjusted by inflation, portfolio grows at withdrawalReturn.
 */
export function generateWithdrawalSchedule(
  retirementTarget: number,
  futureAnnualExpense: number,
  inflationRate: number,       // percent e.g. 2
  withdrawalReturn: number,    // percent e.g. 7
  retirementYears: number,
  retireAge: number,
  startYear: number
): WithdrawalRow[] {
  const rows: WithdrawalRow[] = [];
  let balance = retirementTarget;
  let withdrawal = futureAnnualExpense;

  for (let i = 0; i < retirementYears; i++) {
    const boyBalance = balance;
    if (i > 0) {
      withdrawal = withdrawal * (1 + inflationRate / 100);
    }
    const actualWithdrawal = Math.min(withdrawal, Math.max(boyBalance, 0));
    const eoyBalance = Math.max(0, (boyBalance - actualWithdrawal) * (1 + withdrawalReturn / 100));

    rows.push({
      year: startYear + i,
      age: retireAge + i,
      boyBalance,
      withdrawal: actualWithdrawal,
      eoyBalance,
    });

    balance = eoyBalance;
    if (balance <= 0) break;
  }

  return rows;
}

/**
 * Format a number to one decimal place, rounding half up.
 * A tiny epsilon offsets binary floating-point error: e.g. 65 + 18.35 is
 * stored as 83.34999… and would otherwise display as "83.3" instead of "83.4".
 */
export function formatOneDecimal(value: number): string {
  return (Math.round((value + 1e-9) * 10) / 10).toFixed(1);
}

export function formatCurrency(amount: number): string {
  return Math.round(amount).toLocaleString('zh-TW');
}
