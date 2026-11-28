import { describe, expect, it } from 'vitest';
import {
  detectCSVDelimiter,
  generateSampleBankCSV,
  inferTransactionCategory,
  parseCSVRows,
  parseLocalizedAmount,
  parseLocalizedDate,
  previewBankCSV,
} from '../src/core/csvImporter';
import type { RecordItem } from '../src/types';

describe('Bank CSV Importer & Auto-Categorizer', () => {
  it('detects semicolon vs comma delimiters and parses RFC-4180 quoted fields', () => {
    expect(detectCSVDelimiter('Date;Payee;Amount\n2026-11-01;REWE;-12,50')).toBe(';');
    expect(detectCSVDelimiter('Date,Payee,Amount\n2026-11-01,"Cafe, Berlin",-8.50')).toBe(',');

    const rows = parseCSVRows('Date,Payee,Amount\n2026-11-01,"Cafe ""Nord"", Berlin",-8.50');
    expect(rows[1]).toEqual(['2026-11-01', 'Cafe "Nord", Berlin', '-8.50']);
  });

  it('parses European and US localized currency amounts and accounting negatives', () => {
    expect(parseLocalizedAmount('-64,80 €')).toBe(-64.8);
    expect(parseLocalizedAmount('1.250,50 EUR')).toBe(1250.5);
    expect(parseLocalizedAmount('$1,250.50')).toBe(1250.5);
    expect(parseLocalizedAmount('(42.25)')).toBe(-42.25);
  });

  it('normalizes ISO and European date formats', () => {
    expect(parseLocalizedDate('2026-11-28')).toBe('2026-11-28');
    expect(parseLocalizedDate('28.11.2026')).toBe('2026-11-28');
    expect(parseLocalizedDate('2026-11-28T14:22:00Z')).toBe('2026-11-28');
  });

  it('auto-categorizes common merchants accurately', () => {
    expect(inferTransactionCategory('REWE Markt 412', false)).toBe('Food');
    expect(inferTransactionCategory('Deutsche Bahn ICE', false)).toBe('Transport');
    expect(inferTransactionCategory('GitHub Inc Subscription', false)).toBe('Subscription');
    expect(inferTransactionCategory('Monthly Payroll GmbH', true)).toBe('Salary');
    expect(inferTransactionCategory('Nordic Studio Invoice 042', true)).toBe('Business');
  });

  it('previews bank CSV statements and deduplicates against existing records', () => {
    const csv = generateSampleBankCSV();
    const firstPass = previewBankCSV(csv, []);
    expect(firstPass.delimiter).toBe(';');
    expect(firstPass.rows).toHaveLength(6);
    expect(firstPass.duplicateCount).toBe(0);

    const rewe = firstPass.rows.find((r) => r.description.includes('REWE'));
    expect(rewe?.category).toBe('Food');
    expect(rewe?.type).toBe('Expense');
    expect(rewe?.amount).toBe(64.8);

    const saving = firstPass.rows.find((r) => r.description.includes('Tagesgeld'));
    expect(saving?.type).toBe('Saving');

    // Simulate importing the first row and re-running preview to confirm deduplication
    const existing: RecordItem[] = [
      {
        id: 'existing-1',
        done: false,
        created: '2026-11-28',
        values: {
          Date: firstPass.rows[1].date,
          Description: firstPass.rows[1].description,
          Amount: firstPass.rows[1].amount,
          Type: firstPass.rows[1].type,
        },
      },
    ];
    const secondPass = previewBankCSV(csv, existing);
    expect(secondPass.duplicateCount).toBe(1);
    expect(secondPass.rows[1].duplicate).toBe(true);
  });
});
