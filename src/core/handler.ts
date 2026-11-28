import type { VantageDB } from '../types';
import {
  computeBudgetStatuses,
  computeFinancials,
  computeHabitStreak,
  computeNetWorth,
  computeReadinessScore,
  computeUpcomingPayments,
} from './analytics';
import { getRecordTitle } from '../data/modules';
import { MODES } from '../data/modes';
import { formatMoney, today } from './utils';

export function buildLocalHandlerReply(query: string, db: VantageDB): string {
  const q = query.toLowerCase().trim();
  const mode = db.mode;
  const currency = db.profile.currency;
  const money = (n: number) => formatMoney(n, currency);
  const f = computeFinancials(db.records.transactions ?? []);
  const budgets = computeBudgetStatuses(db.records.budgets ?? [], db.records.transactions ?? []);
  const payments = computeUpcomingPayments(db.records);
  const overdue = payments.filter((p) => p.overdue);
  const overruns = budgets.filter((b) => b.overrun > 0);
  const nw = computeNetWorth(db.records.networth ?? []);

  // Savings goal calculation works in any mode
  if (/save\s+\d+/.test(q)) {
    const nums = q.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    if (nums.length >= 2 && nums[1] > 0) {
      const perMonth = nums[0] / nums[1];
      const feasibility =
        f.available >= perMonth
          ? `Your current available monthly cash (${money(f.available)}) covers this target.`
          : `You are ${money(perMonth - Math.max(0, f.available))}/mo short based on this month's available cash (${money(f.available)}).`;
      return `To save ${money(nums[0])} over ${nums[1]} months, set aside ${money(perMonth)} per month (excluding interest). ${feasibility}`;
    }
  }

  if (mode === 'capital') {
    if (/net\s*worth|asset|liab/.test(q)) {
      return `Net worth snapshot: ${money(nw.netWorth)} (${money(nw.assets)} assets minus ${money(nw.liabilities)} liabilities). Savings rate this month is ${f.income > 0 ? Math.round((f.saved / f.income) * 100) : 0}%.`;
    }
    if (/overdue|bill|due|payment/.test(q)) {
      if (overdue.length) {
        return `You have ${overdue.length} overdue item(s): ${overdue.slice(0, 3).map((p) => `${p.title} (${money(p.amount)}, due ${p.date})`).join('; ')}. Open Payment calendar to resolve them.`;
      }
      const next = payments[0];
      return next
        ? `No overdue payments. Next scheduled item is “${next.title}” (${money(next.amount)}) on ${next.date}.`
        : 'Your payment horizon is clear — no unpaid bills or invoices recorded.';
    }
    if (/spend|budget|flow|money|review|income|summary/.test(q)) {
      const budgetNote = overruns.length
        ? `Alert: ${overruns.map((b) => `${b.category} is ${money(b.overrun)} over limit`).join(', ')}.`
        : 'All tracked categories are currently within budget.';
      const savingsRate = f.income > 0 ? Math.round((f.saved / f.income) * 100) : 0;
      return `Monthly snapshot — Income: ${money(f.income)}, Expenses: ${money(f.spent)}, Saved: ${money(f.saved)} (${savingsRate}% rate), Available: ${money(f.available)}. ${budgetNote}`;
    }
    return `Capital standing: ${money(f.available)} available this month · Net worth ${money(nw.netWorth)} · ${payments.length} upcoming payment(s). Ask for a “budget review”, “overdue bills”, “net worth”, or “save 2400 in 6 months”.`;
  }

  if (mode === 'recovery') {
    const sleepRows = (db.records.sleep ?? []).slice(-7);
    const avgSleep = sleepRows.length
      ? (sleepRows.reduce((s, r) => s + Number(r.values['Hours slept'] ?? 0), 0) / sleepRows.length).toFixed(1)
      : null;
    const trips = (db.records.vacation ?? []).filter((r) => r.values.Status === 'Visited');

    if (/sleep|bed|night|tired/.test(q)) {
      return `${avgSleep ? `Your recent sleep average is ${avgSleep}h across ${sleepRows.length} entries. ` : ''}Anchor tonight's bedtime early, dim screens 45 minutes prior, and keep your wind-down routine to three calm steps.`;
    }
    if (/travel|map|trip|vacation|atlas/.test(q)) {
      return `You have ${trips.length} visited destination(s) pinned on your Recovery Travel Atlas. Open World travel atlas to click anywhere on the map and plan your next escape.`;
    }
    if (/hobb|idea|bored|activity/.test(q)) {
      return 'Step away from screens for 15 minutes: try a sketchbook walk, cook one tactile recipe, or listen to a full album front to back. Open Hobby discovery to cycle ideas.';
    }
    return `Recovery brief: ${avgSleep ? `Avg sleep ${avgSleep}h · ` : ''}${(db.records.rmissions ?? []).filter((r) => !r.done).length} gentle mission(s) open. Protect one restorative block before adding new obligations.`;
  }

  if (mode === 'ghost') {
    const target = db.challenge?.target || 'your active transformation';
    const focusTotal = (db.records.sessions ?? []).reduce((s, r) => s + Number(r.values.Minutes ?? 0), 0);
    const openMissions = (db.records.gmissions ?? []).filter((r) => !r.done);

    if (/minimum|tired|overwhelm|difficult/.test(q)) {
      return `Minimum-day floor for “${target}”: execute 5 minutes of “${openMissions[0] ? getRecordTitle(openMissions[0]) : 'your lead action'}”, log one line in Session log, and protect tonight's sleep. Never break continuity twice.`;
    }
    return `Ghost protocol for “${target}”: ${openMissions.length} mission(s) remaining · ${focusTotal} min logged. Next lead action: “${openMissions[0] ? getRecordTitle(openMissions[0]) : 'Define your mission'}”. Run a ${db.focusMinutes}-minute focus block now.`;
  }

  // Chamber mode
  const openTasks = (db.records.tasks ?? []).filter((r) => !r.done);
  const highTasks = openTasks.filter((r) => r.values.Priority === 'High');
  const leadTask = highTasks[0] ?? openTasks[0];
  const todayEvents = (db.records.calendar ?? []).filter((r) => r.values.Date === today());
  const topStreak = Math.max(0, ...(db.records.habits ?? []).map((h) => computeHabitStreak(h.checks)));
  const readiness = computeReadinessScore(db);

  if (/overwhelm|stress|tired/.test(q)) {
    return `Readiness is at ${readiness.score}%. Strip today down to one essential move: ${leadTask ? `“${getRecordTitle(leadTask)}”` : 'pick a single 20-minute win'}. Move non-urgent items to tomorrow or switch to Recovery mode for a lighter workspace.`;
  }
  if (/streak|habit/.test(q)) {
    const todayDone = (db.records.habits ?? []).filter((h) => (h.checks ?? []).includes(today())).length;
    return `Habits today: ${todayDone}/${(db.records.habits ?? []).length} completed. Your longest active streak is ${topStreak} day(s). Lock in one quick check-in to keep the chain alive.`;
  }
  if (/note|idea/.test(q)) {
    return 'Press ⌘K (or Ctrl+K) from anywhere to search notes or jump straight to Quick notes & ideas.';
  }

  const parts = [
    `Readiness ${readiness.score}% · ${openTasks.length} open task(s)${highTasks.length ? ` (${highTasks.length} high priority)` : ''}.`,
    leadTask ? `Lead action: “${getRecordTitle(leadTask)}”.` : 'Your priority queue is clear.',
    todayEvents.length
      ? `Next on schedule: “${getRecordTitle(todayEvents[0])}” at ${todayEvents[0].values.Time || 'today'}.`
      : 'No meetings blocking your calendar today.',
    overruns.length ? `Capital flag: ${overruns[0].category} budget exceeded by ${money(overruns[0].overrun)}.` : '',
  ].filter(Boolean);

  return parts.join(' ');
}

function buildContextPrompt(db: VantageDB): string {
  const mode = db.mode;
  const f = computeFinancials(db.records.transactions ?? []);
  const openTasks = (db.records.tasks ?? [])
    .filter((r) => !r.done)
    .slice(0, 5)
    .map((r) => `- ${getRecordTitle(r)} (${r.values.Priority || 'Normal'})`)
    .join('\n');
  const budgets = computeBudgetStatuses(db.records.budgets ?? [], db.records.transactions ?? [])
    .map((b) => `- ${b.category}: ${b.spent}/${b.limit} ${db.profile.currency}`)
    .join('\n');

  return [
    `You are "The Handler", a concise, calm executive advisor inside ELVAUR VANTAGE.`,
    `User: ${db.profile.name}. Active mode: ${MODES[mode].name} (${MODES[mode].tag}). Date: ${today()}.`,
    `Open tasks:\n${openTasks || '- None'}`,
    `Monthly finances (${db.profile.currency}): Income ${f.income}, Spent ${f.spent}, Saved ${f.saved}, Available ${f.available}.`,
    `Budgets:\n${budgets || '- None'}`,
    db.challenge ? `Active Ghost Challenge: ${db.challenge.target} (${db.challenge.days} days).` : '',
    `Respond in 2–4 crisp, actionable sentences without fluff.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export async function askHandler(
  query: string,
  db: VantageDB
): Promise<{ text: string; providerLabel: string }> {
  const ai = db.ai;

  if (ai.provider === 'local' || (!ai.apiKey && ai.provider !== 'ollama')) {
    return {
      text: buildLocalHandlerReply(query, db),
      providerLabel: 'Local Intelligence',
    };
  }

  const systemPrompt = buildContextPrompt(db);

  try {
    if (ai.provider === 'gemini') {
      const model = ai.model || 'gemini-2.0-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(ai.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: query }] }],
        }),
      });
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (text) return { text, providerLabel: `Gemini (${model})` };
    }

    if (ai.provider === 'openai') {
      const model = ai.model || 'gpt-4o-mini';
      const endpoint = (ai.endpoint || 'https://api.openai.com/v1/chat/completions').trim();
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ai.apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: query },
          ],
          max_tokens: 300,
        }),
      });
      if (!res.ok) throw new Error(`OpenAI HTTP ${res.status}`);
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = json.choices?.[0]?.message?.content?.trim();
      if (text) return { text, providerLabel: `OpenAI (${model})` };
    }

    if (ai.provider === 'ollama') {
      const model = ai.model || 'llama3.2';
      const endpoint = (ai.endpoint || 'http://localhost:11434/api/chat').trim();
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: query },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
      const json = (await res.json()) as { message?: { content?: string } };
      const text = json.message?.content?.trim();
      if (text) return { text, providerLabel: `Ollama (${model})` };
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Network error';
    return {
      text: `${buildLocalHandlerReply(query, db)}\n\n(Fallback to Local Intelligence — ${ai.provider} unreachable: ${reason})`,
      providerLabel: 'Local Fallback',
    };
  }

  return {
    text: buildLocalHandlerReply(query, db),
    providerLabel: 'Local Intelligence',
  };
}
