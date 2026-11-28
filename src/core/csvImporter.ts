import type { RecordItem } from '../types';
import { getAmount } from './analytics';
import { dateShift, today } from './utils';

export interface ParsedBankTransaction {
  date: string;
  description: string;
  amount: number;
  type: 'Income' | 'Expense' | 'Saving';
  category: string;
  duplicate: boolean;
  fingerprint: string;
}

export interface CSVImportPreview {
  delimiter: string;
  detectedColumns: {
    date: string;
    description: string;
    amount: string;
  };
  rows: ParsedBankTransaction[];
  duplicateCount: number;
  skippedRows: number;
}

export function detectCSVDelimiter(sampleText: string): string {
  const firstLine = sampleText.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '';
  const semicolons = (firstLine.match(/;/g) ?? []).length;
  const commas = (firstLine.match(/,/g) ?? []).length;
  const tabs = (firstLine.match(/\t/g) ?? []).length;
  if (tabs > commas && tabs > semicolons) return '\t';
  if (semicolons > commas) return ';';
  return ',';
}

export function parseCSVRows(rawText: string, delimiter?: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const sep = delimiter ?? detectCSVDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export function parseLocalizedAmount(raw: string): number | null {
  if (!raw || !raw.trim()) return null;
  let str = raw.trim();
  const isAccountingNegative = str.startsWith('(') && str.endsWith(')');
  if (isAccountingNegative) str = str.slice(1, -1);

  str = str.replace(/[€$£\s]/g, '').replace(/(EUR|USD|CHF|GBP)/gi, '');
  if (!str) return null;

  const hasComma = str.includes(',');
  const hasDot = str.includes('.');
  let normalized = str;

  if (hasComma && hasDot) {
    normalized =
      str.lastIndexOf(',') > str.lastIndexOf('.')
        ? str.replace(/\./g, '').replace(',', '.')
        : str.replace(/,/g, '');
  } else if (hasComma) {
    // Decide between European decimal comma ("-18,50") vs thousands separator ("1,200")
    const parts = str.split(',');
    normalized = parts.length === 2 && parts[1].length <= 2 ? str.replace(',', '.') : str.replace(/,/g, '');
  }

  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  const signed = isAccountingNegative ? -Math.abs(num) : num;
  return Math.round(signed * 100) / 100;
}

export function parseLocalizedDate(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;

  // ISO: YYYY-MM-DD or YYYY-MM-DDTHH:mm...
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // European DD.MM.YYYY or DD/MM/YYYY
  const eu = s.match(/^(\d{1,2})[./](\d{1,2})[./](\d{2,4})/);
  if (eu) {
    const day = Number(eu[1]);
    const month = Number(eu[2]);
    const yearRaw = Number(eu[3]);
    const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
    // Fallback US MM/DD/YYYY if first number <= 12 and second > 12
    if (day >= 1 && day <= 12 && month >= 1 && month <= 31) {
      return `${year}-${String(day).padStart(2, '0')}-${String(month).padStart(2, '0')}`;
    }
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toLocaleDateString('en-CA');
  }
  return null;
}

const CATEGORY_RULES: Array<{ category: string; pattern: RegExp }> = [
  { category: 'Salary', pattern: /salary|gehalt|lohn|payroll|employer|bonus/i },
  { category: 'Business', pattern: /invoice|client|stripe|freelance|consulting|honorar/i },
  { category: 'Home', pattern: /rent|miete|vattenfall|strom|internet|telekom|vodafone|ikea|utilities|hausverwaltung/i },
  { category: 'Food', pattern: /rewe|edeka|aldi|lidl|kaufland|trader joe|whole foods|bakery|cafe|coffee|starbucks|restaurant|uber eats|lieferando|wolt|bäckerei|supermarket/i },
  { category: 'Transport', pattern: /deutsche bahn|db vertrieb|bvg|uber|bolt|shell|aral|bp|taxi|metro|transit|lufthansa|ryanair|parking|tankstelle/i },
  { category: 'Subscription', pattern: /netflix|spotify|apple\.com\/bill|icloud|github|openai|anthropic|vercel|netlify|aws|figma|notion|adobe|youtube|audible|hetzner/i },
  { category: 'Shopping', pattern: /amazon|zalando|apple store|mediamarkt|saturn|uniqlo|zara|nike|dm-drogerie|rossmann/i },
];

export function inferTransactionCategory(description: string, isIncome: boolean): string {
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(description)) return rule.category;
  }
  return isIncome ? 'Salary' : 'Other';
}

export function buildTransactionFingerprint(date: string, amount: number, description: string): string {
  const normDesc = description
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 32);
  return `${date}|${Math.abs(amount).toFixed(2)}|${normDesc}`;
}

function findColumnIndex(headers: string[], patterns: RegExp[]): number {
  for (const rx of patterns) {
    const idx = headers.findIndex((h) => rx.test(h));
    if (idx !== -1) return idx;
  }
  return -1;
}

export function previewBankCSV(rawText: string, existingRecords: RecordItem[]): CSVImportPreview {
  const delimiter = detectCSVDelimiter(rawText);
  const matrix = parseCSVRows(rawText, delimiter);
  if (matrix.length < 2) {
    return {
      delimiter,
      detectedColumns: { date: '—', description: '—', amount: '—' },
      rows: [],
      duplicateCount: 0,
      skippedRows: 0,
    };
  }

  // Locate header row (some bank exports include 1-5 metadata rows before the real header)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(8, matrix.length); i++) {
    const joined = matrix[i].join(' ').toLowerCase();
    if (/date|datum|buchung|started|timestamp/.test(joined) && /amount|betrag|umsatz|value|debit|soll/.test(joined)) {
      headerRowIdx = i;
      break;
    }
  }

  const headers = matrix[headerRowIdx];
  const dateIdx = findColumnIndex(headers, [/^(booking|started|completed)?\s*date$/i, /buchungstag|valuta|datum/i, /date|time/i]);
  const descIdx = findColumnIndex(headers, [
    /payee|merchant|counterparty|empfänger|begünstigter|auftraggeber/i,
    /description|verwendungszweck|reference|memo|details|title|name/i,
  ]);
  const secondaryDescIdx = findColumnIndex(headers, [/verwendungszweck|reference|memo|notes|buchungstext/i]);
  const amountIdx = findColumnIndex(headers, [/^amount/i, /betrag|umsatz|value|sum/i]);
  const debitIdx = findColumnIndex(headers, [/debit|outflow|withdrawal|soll/i]);
  const creditIdx = findColumnIndex(headers, [/credit|inflow|deposit|haben/i]);

  const existingFingerprints = new Set<string>();
  for (const r of existingRecords) {
    if (r.encrypted) continue;
    const d = String(r.values.Date ?? '');
    const amt = getAmount(r.values, 'Amount', 'Amount EUR');
    const desc = String(r.values.Description ?? '');
    if (d && desc) {
      existingFingerprints.add(buildTransactionFingerprint(d, amt, desc));
    }
  }

  const parsedRows: ParsedBankTransaction[] = [];
  let duplicateCount = 0;
  let skippedRows = 0;

  for (let i = headerRowIdx + 1; i < matrix.length; i++) {
    const cols = matrix[i];
    const dateVal = dateIdx >= 0 ? parseLocalizedDate(cols[dateIdx] ?? '') : null;
    if (!dateVal) {
      skippedRows++;
      continue;
    }

    let signedAmount: number | null = null;
    if (amountIdx >= 0) {
      signedAmount = parseLocalizedAmount(cols[amountIdx] ?? '');
    } else if (debitIdx >= 0 || creditIdx >= 0) {
      const debit = debitIdx >= 0 ? parseLocalizedAmount(cols[debitIdx] ?? '') : null;
      const credit = creditIdx >= 0 ? parseLocalizedAmount(cols[creditIdx] ?? '') : null;
      if (credit && credit !== 0) signedAmount = Math.abs(credit);
      else if (debit && debit !== 0) signedAmount = -Math.abs(debit);
    }

    if (signedAmount === null || signedAmount === 0) {
      skippedRows++;
      continue;
    }

    const primaryDesc = descIdx >= 0 ? cols[descIdx] ?? '' : '';
    const extraDesc = secondaryDescIdx >= 0 && secondaryDescIdx !== descIdx ? cols[secondaryDescIdx] ?? '' : '';
    const description = (primaryDesc || extraDesc || 'Bank transaction').replace(/\s+/g, ' ').trim();

    const isSaving = /saving|savings|reserve|etf|sparen|tagesgeld/i.test(description) && signedAmount < 0;
    const type: 'Income' | 'Expense' | 'Saving' =
      signedAmount > 0 ? 'Income' : isSaving ? 'Saving' : 'Expense';
    const absAmount = Math.abs(signedAmount);
    const category = type === 'Saving' ? 'Other' : inferTransactionCategory(description, signedAmount > 0);
    const fingerprint = buildTransactionFingerprint(dateVal, absAmount, description);
    const duplicate = existingFingerprints.has(fingerprint);
    if (duplicate) duplicateCount++;

    parsedRows.push({
      date: dateVal,
      description,
      amount: absAmount,
      type,
      category,
      duplicate,
      fingerprint,
    });
  }

  return {
    delimiter,
    detectedColumns: {
      date: dateIdx >= 0 ? headers[dateIdx] : 'Not found',
      description: descIdx >= 0 ? headers[descIdx] : 'Not found',
      amount: amountIdx >= 0 ? headers[amountIdx] : debitIdx >= 0 || creditIdx >= 0 ? 'Debit / Credit' : 'Not found',
    },
    rows: parsedRows,
    duplicateCount,
    skippedRows,
  };
}

export function generateSampleBankCSV(): string {
  const d0 = today();
  const d1 = dateShift(-2, d0);
  const d2 = dateShift(-4, d0);
  const d3 = dateShift(-6, d0);
  const d4 = dateShift(-9, d0);
  const d5 = dateShift(-12, d0);
  return [
    'Date;Payee;Reference;Amount (EUR)',
    `${d5};ACME Tech GmbH;Monthly Payroll;3850,00`,
    `${d4};REWE Markt 412;Weekly groceries;-64,80`,
    `${d3};Deutsche Bahn;ICE Ticket Berlin;-49,90`,
    `${d2};GitHub Inc;Copilot & Pro Subscription;-19,00`,
    `${d1};Tagesgeld Reserve;Automated Savings Transfer;-300,00`,
    `${d0};Nordic Studio GmbH;Invoice INV-2026-042;1200,00`,
  ].join('\n');
}
