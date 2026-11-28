import { describe, expect, it } from 'vitest';
import { parseQuickCapture } from '../src/core/quickCapture';

describe('Natural-Language Quick Capture Parser', () => {
  it('parses expenses with decimal comma, currency symbols, category & date', () => {
    const res = parseQuickCapture('spent €18,50 food organic groceries yesterday', '2026-11-28');
    expect(res).not.toBeNull();
    expect(res?.moduleId).toBe('transactions');
    expect(res?.values).toMatchObject({
      Type: 'Expense',
      Amount: 18.5,
      Category: 'Food',
      Account: 'Personal',
      Date: '2026-11-27',
    });
    expect(String(res?.values.Description)).toContain('Organic groceries');
  });

  it('parses business income and savings transfers cleanly', () => {
    const inc = parseQuickCapture('income 1250 business Nordic Studio sprint', '2026-11-28');
    expect(inc?.values).toMatchObject({
      Type: 'Income',
      Amount: 1250,
      Category: 'Business',
      Account: 'Business',
    });

    const sav = parseQuickCapture('saved 500 emergency reserve', '2026-11-28');
    expect(sav?.values).toMatchObject({
      Type: 'Saving',
      Amount: 500,
    });
  });

  it('parses tasks with priority tags and relative dates (+3d / tomorrow)', () => {
    const task = parseQuickCapture('task ship quarterly roadmap high tomorrow', '2026-11-28');
    expect(task?.moduleId).toBe('tasks');
    expect(task?.values).toMatchObject({
      Task: 'ship quarterly roadmap',
      Priority: 'High',
      Due: '2026-11-29',
    });

    const ghostMission = parseQuickCapture('mission publish benchmarks +3d high', '2026-11-28', 'ghost');
    expect(ghostMission?.moduleId).toBe('gmissions');
    expect(ghostMission?.values).toMatchObject({
      Mission: 'publish benchmarks',
      Priority: 'Essential',
      Due: '2026-12-01',
    });
  });

  it('parses notes, habits, sleep, weight, and meals', () => {
    const note = parseQuickCapture('idea Quiet mornings: leave phone outside bedroom', '2026-11-28');
    expect(note?.moduleId).toBe('notes');
    expect(note?.values).toMatchObject({ Title: 'Quiet mornings', Type: 'Idea' });

    const habit = parseQuickCapture('habit Read 20 pages weekdays', '2026-11-28');
    expect(habit?.moduleId).toBe('habits');
    expect(habit?.values).toMatchObject({ Habit: 'Read 20 pages', Frequency: 'Weekdays' });

    const sleep = parseQuickCapture('sleep 7.5h yesterday', '2026-11-28');
    expect(sleep?.moduleId).toBe('sleep');
    expect(sleep?.values).toMatchObject({ 'Hours slept': 7.5, Date: '2026-11-27' });

    const weight = parseQuickCapture('weight 74.2kg', '2026-11-28');
    expect(weight?.moduleId).toBe('rweight');
    expect(weight?.values['Weight kg']).toBe(74.2);

    const meal = parseQuickCapture('meal 580kcal 42g salmon quinoa bowl', '2026-11-28');
    expect(meal?.moduleId).toBe('rfood');
    expect(meal?.values).toMatchObject({ Calories: 580, 'Protein g': 42, Meal: 'salmon quinoa bowl' });
  });

  it('returns null for normal search queries that are not capture commands', () => {
    expect(parseQuickCapture('world atlas', '2026-11-28')).toBeNull();
    expect(parseQuickCapture('vault', '2026-11-28')).toBeNull();
  });
});
