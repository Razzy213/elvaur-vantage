import { describe, expect, it } from 'vitest';
import {
  buildCapitalCSV,
  computeBudgetStatuses,
  computeDebtPayoffMonths,
  computeFinancials,
  computeHabitStreak,
  computeMonthlyCashflow,
  computeNetWorth,
  escapeCSVCell,
  validateBackupPayload,
} from '../src/core/analytics';
import type { RecordItem } from '../src/types';

function makeRecord(id: string, values: Record<string, string | number>, extra: Partial<RecordItem> = {}): RecordItem {
  return {
    id,
    values,
    done: false,
    created: '2026-11-01',
    ...extra,
  };
}

describe('Financial & Budget Analytics', () => {
  const sampleTx: RecordItem[] = [
    makeRecord('t1', { Description: 'Salary', Type: 'Income', Amount: 4000, Date: '2026-11-02', Category: 'Salary', Account: 'Personal' }),
    makeRecord('t2', { Description: 'Rent', Type: 'Expense', Amount: 1200, Date: '2026-11-03', Category: 'Home', Account: 'Personal' }),
    makeRecord('t3', { Description: 'Groceries', Type: 'Expense', Amount: 380, Date: '2026-11-10', Category: 'Food', Account: 'Personal' }),
    makeRecord('t4', { Description: 'Reserve', Type: 'Saving', Amount: 700, Date: '2026-11-12', Category: 'Other', Account: 'Personal' }),
    makeRecord('t5', { Description: 'Prior month income', Type: 'Income', Amount: 3500, Date: '2026-10-15', Category: 'Salary', Account: 'Personal' }),
    makeRecord('t6', { Description: 'Prior month rent', Type: 'Expense', Amount: 1150, Date: '2026-10-16', Category: 'Home', Account: 'Personal' }),
  ];

  it('computes monthly income, expenses, savings, flow, and available cash accurately', () => {
    const res = computeFinancials(sampleTx, '2026-11');
    expect(res).toEqual({
      income: 4000,
      spent: 1580,
      saved: 700,
      flow: 2420,
      available: 1720,
    });
  });

  it('builds chronological multi-month cashflow series', () => {
    const series = computeMonthlyCashflow(sampleTx, 3, '2026-11-28');
    expect(series).toHaveLength(3);
    expect(series.map((p) => p.month)).toEqual(['2026-09', '2026-10', '2026-11']);
    expect(series[1].income).toBe(3500);
    expect(series[1].spent).toBe(1150);
    expect(series[2].income).toBe(4000);
    expect(series[2].saved).toBe(700);
  });

  it('detects budget overruns and remaining allowance per account', () => {
    const budgets: RecordItem[] = [
      makeRecord('b1', { Category: 'Food', 'Monthly limit': 300, Account: 'Personal' }),
      makeRecord('b2', { Category: 'Home', 'Monthly limit': 1400, Account: 'Personal' }),
    ];
    const statuses = computeBudgetStatuses(budgets, sampleTx, '2026-11');
    expect(statuses[0].overrun).toBe(80);
    expect(statuses[0].remaining).toBe(0);
    expect(statuses[0].percent).toBe(100);

    expect(statuses[1].overrun).toBe(0);
    expect(statuses[1].remaining).toBe(200);
    expect(Math.round(statuses[1].percent)).toBe(86);
  });

  it('computes net worth from assets and liabilities', () => {
    const nw = computeNetWorth([
      makeRecord('n1', { Name: 'ETF', Type: 'Asset', Value: 15000 }),
      makeRecord('n2', { Name: 'Cash', Type: 'Asset', Value: 5000 }),
      makeRecord('n3', { Name: 'Loan', Type: 'Liability', Value: 3200 }),
    ]);
    expect(nw).toEqual({ assets: 20000, liabilities: 3200, netWorth: 16800 });
  });
});

describe('Debt Payoff & Habit Streaks', () => {
  it('calculates exact payoff months with 0% APR and compound APR', () => {
    expect(computeDebtPayoffMonths(0, 200, 5)).toBe(0);
    expect(computeDebtPayoffMonths(1200, 100, 0)).toBe(12);
    expect(computeDebtPayoffMonths(10000, 300, 6)).toBe(37);
    // Payment smaller than monthly interest never pays off
    expect(computeDebtPayoffMonths(10000, 40, 12)).toBe(Infinity);
  });

  it('calculates consecutive habit streaks including grace for today not yet checked', () => {
    expect(computeHabitStreak(['2026-11-26', '2026-11-27', '2026-11-28'], '2026-11-28')).toBe(3);
    expect(computeHabitStreak(['2026-11-25', '2026-11-26', '2026-11-27'], '2026-11-28')).toBe(3);
    expect(computeHabitStreak(['2026-11-20', '2026-11-21'], '2026-11-28')).toBe(0);
  });
});

describe('Security: CSV Formula Escaping & Backup Validation', () => {
  it('neutralizes Excel/Sheets CSV formula injection prefixes', () => {
    expect(escapeCSVCell('=SUM(A1:A5)')).toBe(`"'=SUM(A1:A5)"`);
    expect(escapeCSVCell('+cmd|" /C calc"!A0')).toBe(`"'+cmd|"" /C calc""!A0"`);
    expect(escapeCSVCell('-10+20')).toBe(`"'-10+20"`);
    expect(escapeCSVCell('@HYPERLINK("http://evil")')).toBe(`"'@HYPERLINK(""http://evil"")"`);
    expect(escapeCSVCell('Normal text')).toBe('"Normal text"');
  });

  it('exports Capital CSV with UTF-8 BOM and masks encrypted entries', () => {
    const csv = buildCapitalCSV({
      transactions: [makeRecord('x1', { Description: '=EVIL()', Amount: 42 })],
      vault: [makeRecord('v1', {}, { encrypted: true })],
    });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(`"'=EVIL()"`);
    expect(csv).toContain('[AES-256-GCM Encrypted Entry]');
  });

  it('validates legitimate backups and rejects corrupted or unsafe files', () => {
    const valid = validateBackupPayload({
      version: 4,
      mode: 'chamber',
      xp: 300,
      records: {
        tasks: [makeRecord('r1', { Task: 'Ship tests' })],
      },
    });
    expect(valid.valid).toBe(true);
    expect(valid.recordCount).toBe(1);

    const badVersion = validateBackupPayload({ version: 99, mode: 'chamber', xp: 0, records: {} });
    expect(badVersion.valid).toBe(false);

    const badMime = validateBackupPayload({
      version: 4,
      mode: 'chamber',
      xp: 0,
      records: {
        vault: [
          {
            id: 'f1',
            values: { Title: 'Payload' },
            file: { data: 'data:text/html;base64,PHNjcmlwdD4=' },
          },
        ],
      },
    });
    expect(badMime.valid).toBe(false);
  });
});
