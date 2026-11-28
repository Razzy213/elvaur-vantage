import type {
  BudgetStatus,
  FinancialSummary,
  MonthlyCashflowPoint,
  RecordItem,
  UpcomingPayment,
  VantageDB,
} from '../types';
import { MODES } from '../data/modes';
import { MODULES, getRecordTitle } from '../data/modules';
import { clamp, dateShift, monthShift, today } from './utils';

export function getAmount(values: Record<string, string | number>, ...keys: string[]): number {
  for (const key of keys) {
    if (values[key] !== undefined && values[key] !== '') {
      const n = Number(values[key]);
      if (Number.isFinite(n)) return n;
    }
  }
  return 0;
}

export function computeFinancials(
  transactions: RecordItem[],
  monthPrefix: string = today().slice(0, 7)
): FinancialSummary {
  let income = 0;
  let spent = 0;
  let saved = 0;

  for (const r of transactions) {
    if (r.encrypted) continue;
    const dateStr = String(r.values.Date ?? '');
    if (dateStr.slice(0, 7) !== monthPrefix) continue;
    const amount = getAmount(r.values, 'Amount', 'Amount EUR');
    if (r.values.Type === 'Income') income += amount;
    else if (r.values.Type === 'Expense') spent += amount;
    else if (r.values.Type === 'Saving') saved += amount;
  }

  return {
    income,
    spent,
    saved,
    flow: income - spent,
    available: income - spent - saved,
  };
}

export function computeMonthlyCashflow(
  transactions: RecordItem[],
  monthsCount = 6,
  referenceDate: string = today()
): MonthlyCashflowPoint[] {
  const points: MonthlyCashflowPoint[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const month = monthShift(-i, referenceDate);
    const [y, m] = month.split('-').map(Number);
    const label = new Date(y, m - 1, 15).toLocaleDateString('en-GB', { month: 'short' });
    const summary = computeFinancials(transactions, month);
    points.push({
      month,
      label,
      income: summary.income,
      spent: summary.spent,
      saved: summary.saved,
    });
  }
  return points;
}

export function computeBudgetStatuses(
  budgets: RecordItem[],
  transactions: RecordItem[],
  monthPrefix: string = today().slice(0, 7)
): BudgetStatus[] {
  return budgets
    .filter((b) => !b.encrypted)
    .map((b) => {
      const category = String(b.values.Category ?? '');
      const account = String(b.values.Account ?? 'Personal');
      const limit = getAmount(b.values, 'Monthly limit', 'Monthly limit EUR');
      const spent = transactions
        .filter(
          (t) =>
            !t.encrypted &&
            t.values.Type === 'Expense' &&
            t.values.Category === category &&
            t.values.Account === account &&
            String(t.values.Date ?? '').slice(0, 7) === monthPrefix
        )
        .reduce((sum, t) => sum + getAmount(t.values, 'Amount', 'Amount EUR'), 0);

      const remaining = Math.max(0, limit - spent);
      const overrun = Math.max(0, spent - limit);
      const percent = limit > 0 ? clamp((spent / limit) * 100, 0, 100) : 0;

      return { id: b.id, category, account, limit, spent, remaining, overrun, percent };
    });
}

export function computeNetWorth(records: RecordItem[]): { assets: number; liabilities: number; netWorth: number } {
  let assets = 0;
  let liabilities = 0;
  for (const r of records) {
    if (r.encrypted) continue;
    const val = getAmount(r.values, 'Value', 'Value EUR');
    if (r.values.Type === 'Asset') assets += val;
    else if (r.values.Type === 'Liability') liabilities += val;
  }
  return { assets, liabilities, netWorth: assets - liabilities };
}

export function computeDebtPayoffMonths(balance: number, monthlyPayment: number, aprPercent: number): number {
  if (balance <= 0) return 0;
  if (monthlyPayment <= 0) return Infinity;
  const monthlyRate = Math.max(0, aprPercent) / 1200;
  if (monthlyRate === 0) return Math.ceil(balance / monthlyPayment);
  if (monthlyPayment <= balance * monthlyRate) return Infinity;
  return Math.ceil(-Math.log(1 - (balance * monthlyRate) / monthlyPayment) / Math.log(1 + monthlyRate));
}

export function computeHabitStreak(checks: string[] = [], referenceDate: string = today()): number {
  const unique = new Set(checks);
  let streak = 0;
  let cursor = referenceDate;
  if (!unique.has(cursor)) {
    cursor = dateShift(-1, cursor);
  }
  while (unique.has(cursor)) {
    streak++;
    cursor = dateShift(-1, cursor);
  }
  return streak;
}

export function computeUpcomingPayments(
  recordsMap: Record<string, RecordItem[]>,
  referenceDate: string = today()
): UpcomingPayment[] {
  const rows: UpcomingPayment[] = [];
  const sourceIds = ['bills', 'debt', 'annual', 'invoices', 'payments'];

  for (const moduleId of sourceIds) {
    const mod = MODULES[moduleId];
    if (!mod) continue;
    for (const r of recordsMap[moduleId] ?? []) {
      if (r.done || r.encrypted) continue;
      const date = String(r.values.Due || r.values.Date || '');
      if (!date) continue;
      const amount = getAmount(
        r.values,
        'Amount',
        'Amount EUR',
        'Monthly payment',
        'Monthly payment EUR'
      );
      rows.push({
        date,
        title: getRecordTitle(r),
        amount,
        moduleId,
        type: mod.title,
        overdue: date < referenceDate,
      });
    }
  }

  return rows.sort((a, b) => a.date.localeCompare(b.date));
}

export function computeReadinessScore(db: VantageDB, referenceDate: string = today()): {
  score: number;
  sleepPct: number;
  habitsPct: number;
  energyPct: number;
} {
  const latestSleep = (db.records.sleep ?? []).at(-1);
  const sleepHours = latestSleep ? Number(latestSleep.values['Hours slept'] ?? 7) : 7;
  const sleepPct = Math.round(clamp((sleepHours / 8) * 100, 15, 100));

  const habitRows = db.records.habits ?? [];
  const checkedToday = habitRows.filter((h) => (h.checks ?? []).includes(referenceDate)).length;
  const habitsPct = habitRows.length ? Math.round((checkedToday / habitRows.length) * 100) : 70;

  const checkin = db.checkins[referenceDate];
  const energyPct = checkin ? Math.round(((checkin.energy + checkin.mood) / 10) * 100) : 72;

  const score = Math.round(sleepPct * 0.4 + habitsPct * 0.35 + energyPct * 0.25);
  return { score, sleepPct, habitsPct, energyPct };
}

export function escapeCSVCell(value: unknown): string {
  const str = String(value ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildCapitalCSV(recordsMap: Record<string, RecordItem[]>): string {
  const rows: string[][] = [['Section', 'Record ID', 'Status', 'Field', 'Value']];
  for (const mod of Object.values(MODULES)) {
    if (mod.m !== 'capital') continue;
    for (const r of recordsMap[mod.id] ?? []) {
      if (r.encrypted) {
        rows.push([mod.title, r.id, 'Encrypted', 'Vault', '[AES-256-GCM Encrypted Entry]']);
        continue;
      }
      for (const [k, v] of Object.entries(r.values)) {
        rows.push([mod.title, r.id, r.done ? 'Complete' : 'Open', k, String(v ?? '')]);
      }
    }
  }
  return '\uFEFF' + rows.map((row) => row.map(escapeCSVCell).join(',')).join('\r\n');
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  recordCount: number;
  version?: number;
}

export function validateBackupPayload(raw: unknown): BackupValidationResult {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Backup must be a JSON object.', recordCount: 0 };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 3 && obj.version !== 4) {
    return { valid: false, error: 'Unsupported backup schema version.', recordCount: 0 };
  }
  if (typeof obj.mode !== 'string' || !(obj.mode in MODES)) {
    return { valid: false, error: 'Invalid active mode in backup.', recordCount: 0 };
  }
  if (typeof obj.xp !== 'number' || !Number.isFinite(obj.xp) || obj.xp < 0) {
    return { valid: false, error: 'Invalid XP value in backup.', recordCount: 0 };
  }
  if (!obj.records || typeof obj.records !== 'object' || Array.isArray(obj.records)) {
    return { valid: false, error: 'Missing records map.', recordCount: 0 };
  }

  let total = 0;
  for (const [modId, list] of Object.entries(obj.records as Record<string, unknown>)) {
    if (!Array.isArray(list)) {
      return { valid: false, error: `Invalid record list for module "${modId}".`, recordCount: 0 };
    }
    for (const item of list) {
      if (!item || typeof item !== 'object') {
        return { valid: false, error: `Malformed entry in "${modId}".`, recordCount: 0 };
      }
      const r = item as Record<string, unknown>;
      if (typeof r.id !== 'string' || !r.values || typeof r.values !== 'object') {
        return { valid: false, error: `Missing id or values in "${modId}".`, recordCount: 0 };
      }
      for (const val of Object.values(r.values as Record<string, unknown>)) {
        if (typeof val !== 'string' && typeof val !== 'number') {
          return { valid: false, error: `Unsupported field value type in "${modId}".`, recordCount: 0 };
        }
      }
      if (r.file && typeof r.file === 'object') {
        const file = r.file as Record<string, unknown>;
        if (
          typeof file.data === 'string' &&
          !/^data:(image\/(png|jpeg|webp|gif|svg\+xml)|application\/pdf|text\/(plain|csv));base64,/.test(file.data)
        ) {
          return { valid: false, error: `Unsupported attachment encoding in "${modId}".`, recordCount: 0 };
        }
      }
      total++;
    }
  }

  return { valid: true, recordCount: total, version: obj.version };
}
