import type { FieldDef, MonthlyCashflowPoint, ModuleDef, RecordItem } from '../types';
import { MODES } from '../data/modes';
import { store } from '../core/store';
import { clamp, esc, formatMoney } from '../core/utils';

export function btn(text: string, action: string, extra = '', primary = false): string {
  return `<button type="button" class="button ${primary ? 'primary' : ''}" data-action="${action}" ${extra}>${text}</button>`;
}

export function panel(title: string, body: string, kicker = '', action = ''): string {
  return `<section class="panel"><div class="panel-head"><div>${
    kicker ? `<div class="panel-kicker">${kicker}</div>` : ''
  }<h2 class="panel-title">${title}</h2></div>${action}</div>${body}</section>`;
}

export function pageHeader(title: string, desc: string, action = ''): string {
  const m = MODES[store.mode];
  const sub = store.view === 'dashboard' ? 'Daily intelligence' : 'Field tools';
  return `<div class="section-heading"><div class="eyebrow">${m.icon} ${m.name} / ${sub}</div><div class="heading-row"><div><h1>${title}</h1><p>${desc}</p></div>${action}</div></div>`;
}

export function metric(label: string, value: string | number, sub: string): string {
  return `<div class="intel"><div class="intel-label">${esc(label)}</div><div class="intel-value">${esc(value)}</div><div class="intel-delta">${esc(sub)}</div></div>`;
}

export function strip(items: Array<[string, string | number, string]>): string {
  return `<section class="intelligence-strip">${items.map(([l, v, s]) => metric(l, v, s)).join('')}</section>`;
}

export function progress(percent: number): string {
  const n = clamp(Number(percent) || 0, 0, 100);
  return `<div class="bar"><i style="width:${n}%"></i></div>`;
}

export function sectionIcon(mod: ModuleDef): string {
  const icons: Record<string, string> = {
    check: '⊞',
    calendar: '▦',
    habit: '▤',
    notes: '▱',
    number: '⌁',
    weight: '⌁',
    sleep: '◷',
    files: '▣',
    learn: '⌘',
    progress: '↗',
    timer: '◷',
    challenge: '⌖',
    calculator: '◇',
    transactions: '⇄',
    budget: '◇',
    networth: '◈',
    bills: '◷',
    debt: '◇',
    payments: '▦',
    wishlist: '✦',
    price: '⌁',
    invoice: '▣',
    review: '▱',
    export: '↓',
    places: '⌖',
    breathing: '◌',
    hobby: '✦',
    blocking: '⌖',
    report: '◈',
  };
  return icons[mod.kind] ?? '·';
}

export function moneyText(amount: number | string | undefined, decimals = 0): string {
  return formatMoney(amount, store.db.profile.currency, decimals);
}

export function getDisplayTitle(record: RecordItem): string {
  const values = store.getVisibleValues(record);
  if (record.encrypted && !Object.keys(values).length) return '🔒 Encrypted Vault Entry';
  const first = Object.values(values)[0];
  return first !== undefined && String(first).trim() ? String(first) : 'Untitled';
}

export function compactActions(mod: ModuleDef, record: RecordItem): string {
  const title = getDisplayTitle(record);
  return `<div class="inline-actions">${btn('Edit', 'add', `data-id="${mod.id}" data-rid="${record.id}"`)}${btn(
    '×',
    'delete',
    `data-id="${mod.id}" data-rid="${record.id}" aria-label="Delete ${esc(title)}"`
  )}</div>`;
}

export function sectionEmpty(title: string, copy: string, mod: ModuleDef, label = 'Create'): string {
  return `<div class="section-empty"><span>${sectionIcon(mod)}</span><h3>${esc(title)}</h3><p>${esc(copy)}</p>${btn(
    label,
    'add',
    `data-id="${mod.id}"`,
    true
  )}</div>`;
}

export function listTable(
  mod: ModuleDef,
  rows: RecordItem[],
  fields: string[],
  customActions?: (r: RecordItem) => string
): string {
  if (!rows.length) return `<div class="quiet-empty">Nothing recorded yet.</div>`;
  const currencyFields = /Amount|Limit|Value|Price|Balance|Expected|Received|Budget|payment/i;
  return `<div class="table-scroll"><table class="data-table"><thead><tr>${fields
    .map((f) => `<th>${esc(f)}</th>`)
    .join('')}<th>Actions</th></tr></thead><tbody>${rows
    .map((r) => {
      const vals = store.getVisibleValues(r);
      return `<tr>${fields
        .map((f) => {
          const raw = vals[f] ?? vals[`${f} EUR`];
          const formatted =
            raw !== undefined && raw !== '' && currencyFields.test(f) && !/APR/i.test(f)
              ? moneyText(raw)
              : esc(raw || '—');
          return `<td>${formatted}</td>`;
        })
        .join('')}<td>${customActions ? customActions(r) : compactActions(mod, r)}</td></tr>`;
    })
    .join('')}</tbody></table></div>`;
}

export function fieldHTML(field: FieldDef, value: string | number = ''): string {
  const name = esc(field.label);
  const val = esc(value);

  if (field.type === 'latitude' || field.type === 'longitude') {
    const limit = field.type === 'latitude' ? 90 : 180;
    return `<label>${name}<input name="${name}" type="number" step="any" min="${-limit}" max="${limit}" value="${val}"></label>`;
  }
  if (field.type === 'textarea') {
    return `<label>${name}<textarea name="${name}" rows="3" maxlength="10000">${val}</textarea></label>`;
  }
  if (field.type === 'select') {
    return `<label>${name}<select name="${name}">${field.opts
      .map((opt) => `<option ${String(value) === opt ? 'selected' : ''}>${esc(opt)}</option>`)
      .join('')}</select></label>`;
  }
  if (field.type === 'file') {
    return `<label>${name}<input name="${name}" type="file" accept="image/*,.pdf,.txt,.csv"/><small>Stored in IndexedDB · Images, PDF, text or CSV up to 15 MB</small></label>`;
  }
  return `<label>${name}<input name="${name}" type="${field.type}" value="${val}" ${
    field.type === 'number' ? 'min="0" step="any"' : ''
  } maxlength="500"></label>`;
}

export function linePlot(
  points: Array<{ date: string; value: number }>,
  unit = '',
  bar = false
): string {
  const w = 780;
  const h = 190;
  const L = 48;
  const R = 14;
  const T = 20;
  const B = 32;

  const vals = points.map((p) => p.value);
  const high = Math.max(...vals, 1);
  const low = bar ? 0 : Math.min(...vals, 0);
  const pad = bar ? 0 : Math.max((high - low) * 0.12, 1);
  const min = bar ? 0 : vals.length ? Math.min(...vals) - pad : 0;
  const max = high + pad;
  const den = max - min || 1;

  const coords = points.map((p, i) => ({
    x: L + (points.length > 1 ? i / (points.length - 1) : 0.5) * (w - L - R),
    y: T + ((max - p.value) / den) * (h - T - B),
    ...p,
  }));

  const grid = Array.from({ length: 4 }, (_, i) => {
    const y = T + (i * (h - T - B)) / 3;
    const v = max - (i * den) / 3;
    return `<line x1="${L}" x2="${w - R}" y1="${y}" y2="${y}" class="plot-grid"/><text x="${L - 9}" y="${y + 4}" text-anchor="end" class="plot-label">${v.toFixed(v < 10 ? 1 : 0)}</text>`;
  }).join('');

  let data = '';
  if (coords.length) {
    if (bar) {
      const bw = Math.min(32, ((w - L - R) / Math.max(coords.length, 1)) * 0.6);
      data = coords
        .map(
          (p) =>
            `<rect x="${p.x - bw / 2}" y="${p.y}" width="${bw}" height="${Math.max(2, h - B - p.y)}" rx="3" class="plot-bar"><title>${esc(p.date)}: ${p.value} ${esc(unit)}</title></rect>`
        )
        .join('');
    } else {
      data =
        `<polyline points="${coords.map((p) => `${p.x},${p.y}`).join(' ')}" class="plot-line"/>` +
        coords
          .map(
            (p) =>
              `<circle cx="${p.x}" cy="${p.y}" r="3.5" class="plot-point"><title>${esc(p.date)}: ${p.value} ${esc(unit)}</title></circle>`
          )
          .join('');
    }
    const labels = [
      coords[0],
      ...(coords.length > 5 ? [coords[Math.floor(coords.length / 2)]] : []),
      ...(coords.length > 1 ? [coords[coords.length - 1]] : []),
    ];
    data += labels
      .map(
        (p) =>
          `<text x="${p.x}" y="${h - 8}" text-anchor="middle" class="plot-label">${esc(p.date.slice(5))}</text>`
      )
      .join('');
  }

  return `<div class="plot-wrap"><svg class="tracker-plot" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(unit)} trend with ${points.length} data points.">${grid}${data}</svg>${
    !points.length ? '<div class="plot-empty">Log your first measurement to start the trend.</div>' : ''
  }</div>`;
}

export function cashflowChart(points: MonthlyCashflowPoint[]): string {
  const w = 780;
  const h = 210;
  const L = 58;
  const R = 18;
  const T = 20;
  const B = 32;

  const maxVal = Math.max(
    100,
    ...points.flatMap((p) => [p.income, p.spent, p.saved])
  );

  const grid = Array.from({ length: 4 }, (_, i) => {
    const y = T + (i * (h - T - B)) / 3;
    const v = maxVal - (i * maxVal) / 3;
    const label = v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(Math.round(v));
    return `<line x1="${L}" x2="${w - R}" y1="${y}" y2="${y}" class="plot-grid"/><text x="${L - 9}" y="${y + 4}" text-anchor="end" class="plot-label">${label}</text>`;
  }).join('');

  const slotW = (w - L - R) / Math.max(points.length, 1);
  const bw = Math.min(20, slotW * 0.22);

  const bars = points
    .map((p, i) => {
      const cx = L + slotW * i + slotW / 2;
      const barH = (val: number) => Math.max(val > 0 ? 3 : 0, (val / maxVal) * (h - T - B));
      const hInc = barH(p.income);
      const hExp = barH(p.spent);
      const hSav = barH(p.saved);
      return `
        <rect x="${cx - bw * 1.6}" y="${h - B - hInc}" width="${bw}" height="${hInc}" rx="3" class="plot-bar-income">
          <title>${p.month} Income: ${moneyText(p.income)}</title>
        </rect>
        <rect x="${cx - bw * 0.5}" y="${h - B - hExp}" width="${bw}" height="${hExp}" rx="3" class="plot-bar-expense">
          <title>${p.month} Expenses: ${moneyText(p.spent)}</title>
        </rect>
        <rect x="${cx + bw * 0.6}" y="${h - B - hSav}" width="${bw}" height="${hSav}" rx="3" class="plot-bar-saving">
          <title>${p.month} Saved: ${moneyText(p.saved)}</title>
        </rect>
        <text x="${cx}" y="${h - 9}" text-anchor="middle" class="plot-label">${esc(p.label)}</text>
      `;
    })
    .join('');

  return `<div class="plot-wrap"><svg class="tracker-plot" viewBox="0 0 ${w} ${h}" role="img" aria-label="6-month cashflow breakdown">${grid}${bars}</svg></div>
  <div class="chart-legend">
    <span><i style="background:var(--positive)"></i>Income</span>
    <span><i style="background:var(--danger)"></i>Expenses</span>
    <span><i style="background:var(--accent-2)"></i>Saved</span>
  </div>`;
}
