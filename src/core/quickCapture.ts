import type { ModeId } from '../types';
import { dateShift, today } from './utils';

export interface ParsedQuickCapture {
  kind: 'transaction' | 'task' | 'note' | 'habit' | 'sleep' | 'weight' | 'meal';
  mode: ModeId;
  moduleId: string;
  title: string;
  summary: string;
  badge: string;
  values: Record<string, string | number>;
}

const CATEGORY_MAP: Record<string, string> = {
  home: 'Home',
  rent: 'Home',
  utilities: 'Home',
  electricity: 'Home',
  food: 'Food',
  groceries: 'Food',
  grocery: 'Food',
  coffee: 'Food',
  lunch: 'Food',
  dinner: 'Food',
  restaurant: 'Food',
  transport: 'Transport',
  train: 'Transport',
  transit: 'Transport',
  uber: 'Transport',
  fuel: 'Transport',
  flight: 'Transport',
  shopping: 'Shopping',
  clothes: 'Shopping',
  tech: 'Shopping',
  sub: 'Subscription',
  subscription: 'Subscription',
  saas: 'Subscription',
  salary: 'Salary',
  payroll: 'Salary',
  business: 'Business',
  client: 'Business',
  freelance: 'Business',
  invoice: 'Business',
  other: 'Other',
};

const ACCOUNT_MAP: Record<string, string> = {
  personal: 'Personal',
  business: 'Business',
  household: 'Household',
  shared: 'Household',
};

function parseAmountToken(raw: string): number | null {
  const cleaned = raw.replace(/[€$£\s]/g, '').replace(/^(eur|usd|chf|gbp)/i, '').replace(/(eur|usd|chf|gbp)$/i, '');
  if (!cleaned) return null;
  // Handle European decimal comma (e.g. 18,50 or 1.250,50)
  const normalized =
    cleaned.includes(',') && cleaned.includes('.')
      ? cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '')
      : cleaned.includes(',')
        ? cleaned.replace(',', '.')
        : cleaned;
  const num = Number(normalized);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : null;
}

function extractNaturalDate(tokens: string[], refDate: string): { date: string; rest: string[] } {
  const rest: string[] = [];
  let chosen = refDate;

  for (const tok of tokens) {
    const low = tok.toLowerCase();
    if (low === 'today') {
      chosen = refDate;
    } else if (low === 'tomorrow' || low === 'tmrw') {
      chosen = dateShift(1, refDate);
    } else if (low === 'yesterday') {
      chosen = dateShift(-1, refDate);
    } else if (/^\+\d+d$/i.test(low)) {
      chosen = dateShift(Number(low.slice(1, -1)), refDate);
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(low)) {
      chosen = low;
    } else {
      rest.push(tok);
    }
  }

  return { date: chosen, rest };
}

export function parseQuickCapture(
  rawInput: string,
  referenceDate: string = today(),
  activeMode: ModeId = 'chamber'
): ParsedQuickCapture | null {
  const input = rawInput.trim();
  if (!input || input.length < 4) return null;

  const parts = input.split(/\s+/);
  const head = parts[0].toLowerCase();
  const tail = parts.slice(1);
  if (!tail.length) return null;

  // 1. Transactions: spent / paid / expense / income / earned / saved
  const txTypeMap: Record<string, 'Expense' | 'Income' | 'Saving'> = {
    spent: 'Expense',
    spend: 'Expense',
    paid: 'Expense',
    expense: 'Expense',
    bought: 'Expense',
    income: 'Income',
    earned: 'Income',
    received: 'Income',
    saved: 'Saving',
    save: 'Saving',
    saving: 'Saving',
  };

  if (head in txTypeMap) {
    const txType = txTypeMap[head];
    let amount: number | null = null;
    const remaining: string[] = [];

    for (const tok of tail) {
      if (amount === null) {
        const parsed = parseAmountToken(tok);
        if (parsed !== null) {
          amount = parsed;
          continue;
        }
      }
      remaining.push(tok);
    }

    if (amount === null) return null;

    const { date, rest: afterDate } = extractNaturalDate(remaining, referenceDate);
    let category = txType === 'Income' ? 'Salary' : 'Other';
    let account = 'Personal';
    const descTokens: string[] = [];

    for (const tok of afterDate) {
      const low = tok.toLowerCase();
      if (low in ACCOUNT_MAP && account === 'Personal' && (low === 'household' || low === 'shared' || (low === 'business' && descTokens.length > 0))) {
        account = ACCOUNT_MAP[low];
        continue;
      }
      if (low in CATEGORY_MAP) {
        category = CATEGORY_MAP[low];
        if (low === 'business') account = 'Business';
        // Keep descriptive words like "groceries", "coffee", "train" in description too if they're specific
        if (!['home', 'food', 'transport', 'shopping', 'subscription', 'sub', 'other'].includes(low)) {
          descTokens.push(tok);
        }
        continue;
      }
      descTokens.push(tok);
    }

    const description =
      descTokens.join(' ').trim() ||
      (txType === 'Saving' ? 'Savings transfer' : category !== 'Other' ? category : `${txType} entry`);

    const capitalizedDesc = description.charAt(0).toUpperCase() + description.slice(1);

    return {
      kind: 'transaction',
      mode: 'capital',
      moduleId: 'transactions',
      title: `Log ${txType}: ${capitalizedDesc}`,
      summary: `${amount} · ${category} · ${account} · ${date}`,
      badge: `Capital / ${txType}`,
      values: {
        Description: capitalizedDesc,
        Type: txType,
        Amount: amount,
        Date: date,
        Category: category,
        Account: account,
        Notes: 'Captured via ⌘K Quick Capture',
      },
    };
  }

  // 2. Tasks / Missions: task / todo / mission
  if (head === 'task' || head === 'todo' || head === 'mission') {
    const { date, rest: afterDate } = extractNaturalDate(tail, referenceDate);
    let priority = 'Medium';
    const titleTokens: string[] = [];

    for (const tok of afterDate) {
      const low = tok.toLowerCase().replace(/^[!#]/, '');
      if (low === 'high' || low === 'urgent' || low === 'p1') {
        priority = 'High';
      } else if (low === 'medium' || low === 'med' || low === 'p2') {
        priority = 'Medium';
      } else if (low === 'low' || low === 'p3') {
        priority = 'Low';
      } else {
        titleTokens.push(tok);
      }
    }

    const titleText = titleTokens.join(' ').trim();
    if (!titleText) return null;

    const targetMode: ModeId =
      head === 'mission'
        ? activeMode === 'ghost'
          ? 'ghost'
          : activeMode === 'recovery'
            ? 'recovery'
            : 'chamber'
        : activeMode === 'ghost'
          ? 'ghost'
          : 'chamber';

    const moduleId =
      targetMode === 'ghost' ? 'gmissions' : targetMode === 'recovery' ? 'rmissions' : 'tasks';
    const fieldName = moduleId === 'tasks' ? 'Task' : 'Mission';
    const normalizedPriority =
      moduleId === 'gmissions'
        ? priority === 'High'
          ? 'Essential'
          : 'Supporting'
        : moduleId === 'rmissions'
          ? priority === 'High'
            ? 'Essential'
            : 'Gentle'
          : priority;

    return {
      kind: 'task',
      mode: targetMode,
      moduleId,
      title: `Add ${fieldName}: ${titleText}`,
      summary: `Priority: ${normalizedPriority} · Due: ${date}`,
      badge: `${targetMode === 'ghost' ? 'Ghost' : targetMode === 'recovery' ? 'Recovery' : 'Chamber'} / ${fieldName}`,
      values: {
        [fieldName]: titleText,
        Priority: normalizedPriority,
        Due: date,
        Notes: '',
      },
    };
  }

  // 3. Notes / Ideas: note / idea
  if (head === 'note' || head === 'idea') {
    const body = tail.join(' ').trim();
    if (!body) return null;
    const colonIdx = body.indexOf(':');
    const title = colonIdx > 0 && colonIdx < 60 ? body.slice(0, colonIdx).trim() : body.slice(0, 56);
    const notes = colonIdx > 0 && colonIdx < 60 ? body.slice(colonIdx + 1).trim() : body;
    const noteType = head === 'idea' ? 'Idea' : 'Note';

    return {
      kind: 'note',
      mode: 'chamber',
      moduleId: 'notes',
      title: `Save ${noteType}: ${title}`,
      summary: notes.length > 70 ? `${notes.slice(0, 70)}…` : notes,
      badge: `Chamber / ${noteType}`,
      values: {
        Title: title,
        Type: noteType,
        Notes: notes,
      },
    };
  }

  // 4. Habits: habit <name> [daily|weekdays|weekly]
  if (head === 'habit') {
    let freq = 'Daily';
    const nameTokens: string[] = [];
    for (const tok of tail) {
      const low = tok.toLowerCase();
      if (low === 'daily') freq = 'Daily';
      else if (low === 'weekdays' || low === 'weekday') freq = 'Weekdays';
      else if (low === 'weekly') freq = 'Weekly';
      else nameTokens.push(tok);
    }
    const habitName = nameTokens.join(' ').trim();
    if (!habitName) return null;

    return {
      kind: 'habit',
      mode: 'chamber',
      moduleId: 'habits',
      title: `Create Habit: ${habitName}`,
      summary: `Frequency: ${freq}`,
      badge: 'Chamber / Habit',
      values: {
        Habit: habitName,
        Frequency: freq,
        Notes: '',
      },
    };
  }

  // 5. Sleep: sleep 7.5 [date]
  if (head === 'sleep') {
    const hours = parseAmountToken(tail[0].replace(/h(ours?)?$/i, ''));
    if (hours === null || hours > 24) return null;
    const { date } = extractNaturalDate(tail.slice(1), referenceDate);
    return {
      kind: 'sleep',
      mode: 'recovery',
      moduleId: 'sleep',
      title: `Log Sleep: ${hours} hours`,
      summary: `Date: ${date}`,
      badge: 'Recovery / Sleep',
      values: {
        Date: date,
        'Hours slept': hours,
        Bedtime: '22:30',
        'Wake time': '06:30',
        Routine: '',
      },
    };
  }

  // 6. Weight: weight 74.2 [date]
  if (head === 'weight') {
    const kg = parseAmountToken(tail[0].replace(/kg$/i, ''));
    if (kg === null || kg > 400) return null;
    const { date } = extractNaturalDate(tail.slice(1), referenceDate);
    const targetMode: ModeId = activeMode === 'ghost' ? 'ghost' : 'recovery';
    const moduleId = targetMode === 'ghost' ? 'gweight' : 'rweight';
    return {
      kind: 'weight',
      mode: targetMode,
      moduleId,
      title: `Log Weight: ${kg} kg`,
      summary: `Date: ${date}`,
      badge: `${targetMode === 'ghost' ? 'Ghost' : 'Recovery'} / Weight`,
      values: {
        Date: date,
        'Weight kg': kg,
        Notes: '',
      },
    };
  }

  // 7. Meal: meal 580kcal 40g salmon bowl
  if (head === 'meal') {
    let calories = 0;
    let protein = 0;
    const nameTokens: string[] = [];

    for (const tok of tail) {
      const calMatch = tok.match(/^(\d+)(?:kcal|cal)?$/i);
      const protMatch = tok.match(/^(\d+)g$/i);
      if (protMatch && protein === 0) {
        protein = Number(protMatch[1]);
      } else if (calMatch && calories === 0) {
        calories = Number(calMatch[1]);
      } else {
        nameTokens.push(tok);
      }
    }

    const mealName = nameTokens.join(' ').trim();
    if (!mealName) return null;
    const targetMode: ModeId = activeMode === 'ghost' ? 'ghost' : 'recovery';
    const moduleId = targetMode === 'ghost' ? 'gfood' : 'rfood';

    return {
      kind: 'meal',
      mode: targetMode,
      moduleId,
      title: `Log Meal: ${mealName}`,
      summary: `${calories} kcal · ${protein} g protein · ${referenceDate}`,
      badge: `${targetMode === 'ghost' ? 'Ghost' : 'Recovery'} / Meal`,
      values: {
        Meal: mealName,
        Date: referenceDate,
        Calories: calories,
        'Protein g': protein,
        Notes: '',
      },
    };
  }

  return null;
}
