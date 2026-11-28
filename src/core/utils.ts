import type { CurrencyCode } from '../types';

const ESC_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ESC_MAP[ch] ?? ch);
}

export function today(): string {
  return new Date().toLocaleDateString('en-CA');
}

export function dateShift(deltaDays: number, origin: string = today()): string {
  const d = new Date(`${origin}T12:00:00`);
  d.setDate(d.getDate() + deltaDays);
  return d.toLocaleDateString('en-CA');
}

export function monthShift(deltaMonths: number, origin: string = today()): string {
  const [y, m] = origin.split('-').map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 15);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 12);
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

const CURRENCY_LOCALES: Record<CurrencyCode, string> = {
  EUR: 'de-DE',
  USD: 'en-US',
  CHF: 'de-CH',
  GBP: 'en-GB',
};

export function formatMoney(
  amount: number | string | undefined,
  currency: CurrencyCode = 'EUR',
  decimals = 0
): string {
  const num = Number(amount) || 0;
  return new Intl.NumberFormat(CURRENCY_LOCALES[currency] ?? 'de-DE', {
    style: 'currency',
    currency,
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  }).format(num);
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function downloadFile(filename: string, content: string | Blob, mimeType: string): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
