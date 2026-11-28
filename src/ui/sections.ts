import type { ModuleDef, RecordItem } from '../types';
import { LESSONS } from '../data/lessons';
import { HOBBY_IDEAS } from '../data/hobbies';
import { MODULE_LIST } from '../data/modules';
import {
  computeDebtPayoffMonths,
  computeFinancials,
  computeHabitStreak,
  computeMonthlyCashflow,
  computeNetWorth,
  computeUpcomingPayments,
  getAmount,
} from '../core/analytics';
import { store } from '../core/store';
import { dateShift, esc, today } from '../core/utils';
import {
  btn,
  cashflowChart,
  compactActions,
  fieldHTML,
  getDisplayTitle,
  linePlot,
  listTable,
  moneyText,
  pageHeader,
  panel,
  progress,
  sectionEmpty,
  strip,
} from './helpers';
import { challengeDayText, renderBudgetBlock, renderFocusWidget } from './dashboard';
import { renderSoundscapePanel } from './soundscapeWidget';
import { renderRecoveryMapShell } from './worldMap';

export const sectionUI = {
  days: 30,
  date: today(),
  note: {} as Record<string, string | null>,
  account: 'All accounts',
  type: 'All types',
  taskFilter: 'Open' as 'Open' | 'Done' | 'All',
  lessonIndex: 0,
  monthOffset: 0,
  hobbyIndex: 0,
};

function trackedRows(mod: ModuleDef): RecordItem[] {
  const start = dateShift(1 - sectionUI.days);
  const end = today();
  return store
    .getRecords(mod.id)
    .filter((r) => {
      const d = String(r.values.Date ?? '');
      return d >= start && d <= end;
    })
    .sort((a, b) => String(a.values.Date ?? '').localeCompare(String(b.values.Date ?? '')));
}

function metricHistory(
  rows: RecordItem[],
  key: string,
  groupByDate = true
): Array<{ date: string; value: number }> {
  if (!groupByDate) {
    return rows
      .filter((r) => r.values[key] !== undefined && Number.isFinite(Number(r.values[key])))
      .map((r) => ({ date: String(r.values.Date), value: Number(r.values[key]) }));
  }
  const byDay: Record<string, number> = {};
  for (const r of rows) {
    const d = String(r.values.Date ?? '');
    if (!d) continue;
    byDay[d] = (byDay[d] ?? 0) + (Number(r.values[key]) || 0);
  }
  return Object.entries(byDay)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, value]) => ({ date, value }));
}

function renderWeekHabit(mod: ModuleDef): string {
  const days = Array.from({ length: 7 }, (_, i) => dateShift(i - 6));
  const records = store.getRecords(mod.id);
  const weeklyChecks = records.reduce(
    (sum, r) => sum + (r.checks ?? []).filter((d) => days.includes(d)).length,
    0
  );
  const doneToday = records.filter((r) => (r.checks ?? []).includes(today())).length;
  const bestStreak = Math.max(0, ...records.map((r) => computeHabitStreak(r.checks)));

  return (
    strip([
      ['This week', weeklyChecks, 'Logged check-ins'],
      ['Today', `${doneToday} / ${records.length}`, 'Habits completed'],
      ['Longest streak', `${bestStreak} days`, 'Consecutive logged days'],
    ]) +
    panel(
      'Your week, one habit at a time',
      `<div class="habit-matrix-scroll">
        <div class="habit-matrix">
          <div class="matrix-header">Habit</div>
          ${days
            .map(
              (d) => `<div class="matrix-header ${d === today() ? 'is-today' : ''}">
                ${new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' })}
                <small>${d.slice(-2)}</small>
              </div>`
            )
            .join('')}
          <div class="matrix-header">Streak</div>
          ${records
            .map(
              (r) => `<div class="matrix-habit">
                <b>${esc(getDisplayTitle(r))}</b>
                <small>${esc(r.values.Frequency || 'Daily')}</small>
                ${compactActions(mod, r)}
              </div>
              ${days
                .map((d) => {
                  const checked = (r.checks ?? []).includes(d);
                  return `<div class="matrix-cell">
                    <button type="button" class="habit-square ${checked ? 'checked' : ''}" data-action="habit-day" data-id="${mod.id}" data-rid="${r.id}" data-date="${d}" aria-label="${esc(getDisplayTitle(r))} on ${d}" aria-pressed="${checked}">${
                      checked ? '✓' : '·'
                    }</button>
                  </div>`;
                })
                .join('')}
              <div class="matrix-streak">${computeHabitStreak(r.checks)}<small>days</small></div>`
            )
            .join('')}
        </div>
      </div>
      <p class="meta">Click any day square to log or undo a check-in. Unique completions award +60 XP.</p>`,
      'Habit matrix'
    )
  );
}

function renderTrackerSection(mod: ModuleDef): string {
  const rows = trackedRows(mod);
  const dayRows = store.getRecords(mod.id).filter((r) => r.values.Date === sectionUI.date);
  const sum = (rs: RecordItem[], k: string) => rs.reduce((n, r) => n + (Number(r.values[k]) || 0), 0);
  const hasDailyPicker = /food|screen/.test(mod.id);

  let top = `<div class="tracker-toolbar">
    <div class="segmented">
      ${[7, 30, 90]
        .map(
          (d) =>
            `<button type="button" data-action="tracker-range" data-days="${d}" class="${
              sectionUI.days === d ? 'selected' : ''
            }">${d} days</button>`
        )
        .join('')}
    </div>
    ${
      hasDailyPicker
        ? `<div class="day-picker">
            ${btn('←', 'tracker-date', 'data-step="-1" aria-label="Previous day"')}
            <input type="date" aria-label="Tracker date" id="trackerDate" value="${sectionUI.date}">
            ${btn('→', 'tracker-date', 'data-step="1" aria-label="Next day"')}
          </div>`
        : '<span class="meta">From your logged measurements</span>'
    }
  </div>`;

  let chart = '';
  let table = '';

  if (mod.kind === 'weight') {
    const vals = rows.map((r) => Number(r.values['Weight kg']));
    const last = vals.at(-1);
    const delta = vals.length > 1 && last !== undefined ? last - vals[0] : null;
    top += strip([
      ['Latest weight', last !== undefined ? `${last} kg` : '—', String(rows.at(-1)?.values.Date || 'No entries')],
      ['Change', delta === null ? '—' : `${delta > 0 ? '+' : ''}${delta.toFixed(1)} kg`, `${sectionUI.days}-day window`],
      ['Measurements', rows.length, 'In period'],
    ]);
    chart = panel('Weight trajectory', linePlot(metricHistory(rows, 'Weight kg', false), 'kg'), 'Body trend');
    table = listTable(mod, [...rows].reverse(), ['Date', 'Weight kg', 'Notes']);
  } else if (mod.id.endsWith('food')) {
    const cal = sum(dayRows, 'Calories');
    const protein = sum(dayRows, 'Protein g');
    top += strip([
      ['Calories', `${cal} kcal`, 'Selected day'],
      ['Protein', `${protein} g`, 'Selected day'],
      ['Meals', dayRows.length, sectionUI.date],
    ]);
    chart = `<div class="nutrition-layout">
      ${panel('Calories over time', linePlot(metricHistory(rows, 'Calories'), 'kcal', true), 'Nutrition')}
      ${panel(
        'Meals on this date',
        dayRows.length
          ? dayRows
              .map(
                (r) => `<div class="meal-row">
                  <span class="meal-icon">◷</span>
                  <div><b>${esc(r.values.Meal)}</b><small>${esc(r.values.Notes || '')}</small></div>
                  <div><b>${Number(r.values.Calories) || 0} kcal</b><small>${Number(r.values['Protein g']) || 0} g protein</small></div>
                  ${compactActions(mod, r)}
                </div>`
              )
              .join('')
          : '<div class="quiet-empty">No meals logged for this date.</div>',
        'Daily log',
        btn('+ Meal', 'log-selected-day', `data-id="${mod.id}"`)
      )}
    </div>`;
  } else if (mod.kind === 'sleep') {
    const hours = sum(rows, 'Hours slept');
    const latest = rows.at(-1);
    top += strip([
      ['Average sleep', rows.length ? `${(hours / rows.length).toFixed(1)} h` : '—', `${sectionUI.days}-day window`],
      ['Last logged', latest ? `${latest.values['Hours slept']} h` : '—', String(latest?.values.Date || 'No entries')],
      ['Bedtime', String(latest?.values.Bedtime || '—'), 'Latest target'],
    ]);
    const routineSteps = String(latest?.values.Routine || 'Dim lights\nPrepare tomorrow\nRead 15 minutes')
      .split(/\n|·/)
      .filter(Boolean);
    chart = `<div class="nutrition-layout">
      ${panel('Hours of sleep', linePlot(metricHistory(rows, 'Hours slept', false), 'hours', true), 'Sleep history')}
      ${panel(
        'Bedtime routine',
        `<div class="bedtime-time">${esc(latest?.values.Bedtime || '22:30')}</div>
        <div class="routine-lines">${routineSteps
          .map((step, i) => `<div><span>${String(i + 1).padStart(2, '0')}</span>${esc(step.trim())}</div>`)
          .join('')}</div>
        ${btn('Edit routine', 'add', `data-id="sleep" ${latest ? `data-rid="${latest.id}"` : ''}`)}`,
        'Wind down'
      )}
    </div>`;
    table = listTable(mod, [...rows].reverse(), ['Date', 'Hours slept', 'Bedtime', 'Wake time']);
  } else if (mod.id === 'training') {
    const volume = rows.reduce(
      (n, r) => n + Number(r.values.Sets || 0) * Number(r.values.Reps || 0) * Number(r.values['Load kg'] || 0),
      0
    );
    top += strip([
      ['Sessions', rows.length, `${sectionUI.days}-day window`],
      ['Duration', `${sum(rows, 'Minutes')} min`, 'Total logged'],
      ['Volume', `${volume.toLocaleString()} kg`, 'Sets × reps × load'],
    ]);
    chart = panel('Training minutes', linePlot(metricHistory(rows, 'Minutes'), 'min', true), 'Workout history');
    table = listTable(mod, [...rows].reverse(), ['Workout', 'Date', 'Minutes', 'Sets', 'Reps', 'Load kg']);
  } else if (mod.id === 'screen') {
    const totalMin = sum(dayRows, 'Minutes');
    const useful = sum(dayRows.filter((r) => r.values.Intent === 'Useful'), 'Minutes');
    const unintentional = totalMin - useful;
    top += strip([
      ['Screen time', `${totalMin} min`, 'Selected day'],
      ['Intentional', `${useful} min`, 'Useful focus'],
      ['Unintentional', `${unintentional} min`, 'Passive drift'],
    ]);
    chart = `<div class="nutrition-layout">
      ${panel('Usage over time', linePlot(metricHistory(rows, 'Minutes'), 'min', true), 'Screen time')}
      ${panel(
        'Breakdown by app',
        dayRows.length
          ? dayRows
              .map(
                (r) => `<div class="app-usage">
                  <div><b>${esc(r.values.App)}</b><span>${r.values.Minutes} min · ${esc(r.values.Intent)}</span></div>
                  ${progress((Number(r.values.Minutes) / Math.max(1, totalMin)) * 100)}
                  ${compactActions(mod, r)}
                </div>`
              )
              .join('')
          : '<p class="quiet-empty">No app usage logged for this date.</p>',
        'Manual log'
      )}
    </div>`;
  } else {
    top += strip([
      ['Outdoor time', `${sum(rows, 'Minutes')} min`, `${sectionUI.days}-day window`],
      ['Outings', rows.length, 'Logged activities'],
    ]);
    chart = panel('Time outside', linePlot(metricHistory(rows, 'Minutes'), 'min', true), 'Outdoor walks');
    table = listTable(mod, [...rows].reverse(), ['Activity', 'Date', 'Minutes', 'Reminder time']);
  }

  return top + chart + (table ? panel('History', table, 'Log', btn('+ Log', 'add', `data-id="${mod.id}"`)) : '');
}

function renderProjectBoard(mod: ModuleDef): string {
  const phase = (r: RecordItem) =>
    Number(r.values['Progress %']) >= 100 ? 2 : Number(r.values['Progress %']) > 0 ? 1 : 0;
  const rows = store.getRecords(mod.id);

  let headerStrip = '';
  if (mod.id === 'business') {
    const expected = rows.reduce((s, r) => s + getAmount(r.values, 'Expected income', 'Expected income EUR'), 0);
    const received = rows.reduce((s, r) => s + getAmount(r.values, 'Received', 'Received EUR'), 0);
    headerStrip = strip([
      ['Expected income', moneyText(expected), 'Active engagements'],
      ['Received', moneyText(received), 'Collected revenue'],
      ['Open pipeline', moneyText(Math.max(0, expected - received)), 'Remaining to collect'],
    ]);
  }

  const columns = ['Planned', 'In progress', 'Completed']
    .map((label, colIdx) => {
      const colItems = rows.filter((r) => phase(r) === colIdx);
      return `<section class="project-column">
        <div class="board-heading"><h2>${label}</h2><span>${colItems.length}</span></div>
        ${
          colItems.length
            ? colItems
                .map((r) => {
                  const pct = Number(r.values['Progress %']) || 0;
                  return `<article class="project-item">
                    <span class="panel-kicker">${esc(r.values.Client || 'Personal project')}</span>
                    <h3>${esc(getDisplayTitle(r))}</h3>
                    <p>${esc(r.values['Next action'] || r.values.Notes || 'Define the next concrete step.')}</p>
                    ${progress(pct)}
                    <div class="project-meta"><span>${pct}%</span><span>${esc(r.values.Deadline || 'No deadline')}</span></div>
                    ${
                      mod.id === 'business'
                        ? `<p class="meta">${moneyText(getAmount(r.values, 'Received', 'Received EUR'))} received / ${moneyText(
                            getAmount(r.values, 'Expected income', 'Expected income EUR')
                          )} expected</p>`
                        : ''
                    }
                    <div class="button-row">
                      ${
                        colIdx < 2
                          ? btn(
                              colIdx === 0 ? 'Start' : 'Mark complete',
                              'project-stage',
                              `data-id="${mod.id}" data-rid="${r.id}" data-progress="${colIdx === 0 ? 15 : 100}"`
                            )
                          : btn('Reopen', 'project-stage', `data-id="${mod.id}" data-rid="${r.id}" data-progress="25"`)
                      }
                      ${compactActions(mod, r)}
                    </div>
                  </article>`;
                })
                .join('')
            : '<p class="quiet-empty">No projects in this stage.</p>'
        }
      </section>`;
    })
    .join('');

  return `${headerStrip}<div class="project-board">${columns}</div>`;
}

function renderCalendarView(mod: ModuleDef): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + sectionUI.monthOffset);
  const year = d.getFullYear();
  const month = d.getMonth();
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (d.getDay() + 6) % 7;
  const rows = store.getRecords(mod.id);

  const calendar = `<section class="panel calendar-panel">
    <div class="panel-head">
      ${btn('←', 'month', 'data-delta="-1" aria-label="Previous month"')}
      <h2>${d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2>
      ${btn('→', 'month', 'data-delta="1" aria-label="Next month"')}
    </div>
    <div class="calendar-week">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<span>${x}</span>`).join('')}</div>
    <div class="calendar-grid">
      ${'<div class="calendar-blank"></div>'.repeat(startOffset)}
      ${Array.from({ length: daysInMonth }, (_, i) => {
        const day = prefix + String(i + 1).padStart(2, '0');
        const events = rows.filter((r) => r.values.Date === day);
        return `<button type="button" class="calendar-day ${day === today() ? 'today' : ''}" data-action="day" data-id="${mod.id}" data-date="${day}">
          <span>${i + 1}</span>
          ${events.slice(0, 2).map((r) => `<small>${esc(getDisplayTitle(r))}</small>`).join('')}
          ${events.length > 2 ? `<small>+${events.length - 2} more</small>` : ''}
        </button>`;
      }).join('')}
    </div>
  </section>`;

  const sorted = [...rows].sort((a, b) =>
    `${a.values.Date || ''}${a.values.Time || ''}`.localeCompare(`${b.values.Date || ''}${b.values.Time || ''}`)
  );
  const agenda = panel(
    'Agenda',
    sorted.length
      ? `<div class="agenda-list">${sorted
          .map(
            (r) => `<div class="appointment">
              <div class="appointment-date">${esc(String(r.values.Date || '').slice(-2))}<small>${esc(
                String(r.values.Date || '').slice(5, 7)
              )}</small></div>
              <div>
                <span class="meta">${esc(r.values.Time || 'All day')} · ${esc(
                  r.values.Type || r.values.Company || 'Event'
                )}</span>
                <h3>${esc(getDisplayTitle(r))}</h3>
                <p>${esc(r.values.Notes || '')}</p>
              </div>
              ${compactActions(mod, r)}
            </div>`
          )
          .join('')}</div>`
      : '<p class="quiet-empty">No events scheduled. Click any calendar day to create one.</p>'
  );

  return calendar + agenda;
}

function renderNotebook(mod: ModuleDef): string {
  const rows = store.getRecords(mod.id);
  const selectedId = sectionUI.note[mod.id] ?? null;
  const activeRec = selectedId ? rows.find((r) => r.id === selectedId) ?? null : null;
  const draftKey = `${mod.id}:${activeRec?.id ?? 'new'}`;
  const values =
    store.db.writingDrafts[draftKey] ??
    activeRec?.values ??
    store.db.drafts[mod.id] ??
    {};

  const sheet = `<form id="recordForm" class="writing-form form" data-id="${mod.id}" data-rid="${activeRec?.id ?? ''}">
    <div class="writing-date">${esc(activeRec?.created || today())} / ${activeRec ? 'Saved page' : 'New page'}</div>
    ${mod.fields
      .map((f) =>
        fieldHTML(
          f,
          values[f.label] ?? (f.type === 'date' ? today() : f.type === 'select' ? f.opts[0] : '')
        )
      )
      .join('')}
    <div class="button-row">
      <button type="submit" class="button primary">${activeRec ? 'Save changes' : 'Save page'}</button>
      ${activeRec ? btn('Delete page', 'delete', `data-id="${mod.id}" data-rid="${activeRec.id}"`) : ''}
    </div>
  </form>`;

  return `<div class="notebook">
    <aside class="notebook-pages">
      <div class="panel-head"><span class="panel-kicker">Pages</span>${btn('+ New', 'new-page', `data-id="${mod.id}"`)}</div>
      ${
        rows.length
          ? rows
              .map((r) => {
                const bodyField = mod.fields.find((f) => f.type === 'textarea')?.label;
                const excerpt = bodyField ? String(r.values[bodyField] ?? '').slice(0, 95) : '';
                return `<button type="button" class="page-tab ${selectedId === r.id ? 'selected' : ''}" data-action="page" data-id="${mod.id}" data-rid="${r.id}">
                  <small>${esc(r.values.Date || r.created)}</small>
                  <b>${esc(getDisplayTitle(r))}</b>
                  <p>${esc(excerpt)}</p>
                </button>`;
              })
              .join('')
          : '<p class="muted">Your pages appear here. Start writing on the right.</p>'
      }
    </aside>
    <section class="notebook-paper">${sheet}</section>
  </div>`;
}

function renderNotesBoard(mod: ModuleDef): string {
  const rows = store.getRecords(mod.id);
  return `<div class="note-board">
    ${rows
      .map(
        (r) => `<article class="note-tile">
          <div class="note-top"><span>${esc(r.values.Type || r.values['When it helps'] || r.created)}</span><span>▱</span></div>
          <h2>${esc(getDisplayTitle(r))}</h2>
          <p>${esc(r.values.Notes || r.values.Thought || '')}</p>
          ${r.values.Revisit ? `<small class="meta">Revisit ${esc(r.values.Revisit)}</small>` : ''}
          ${compactActions(mod, r)}
        </article>`
      )
      .join('')}
    <button type="button" class="note-new" data-action="add" data-id="${mod.id}">
      <span>＋</span>
      <b>${mod.id === 'better' ? 'Add something that helps' : 'Capture a thought'}</b>
    </button>
  </div>`;
}

function renderTasksSection(mod: ModuleDef): string {
  const daily = mod.kind === 'habit';
  const allRows = store.getRecords(mod.id);
  const filtered = daily
    ? allRows
    : allRows.filter((r) =>
        sectionUI.taskFilter === 'All' ? true : sectionUI.taskFilter === 'Done' ? r.done : !r.done
      );
  const titleKey = mod.fields[0]?.label ?? 'Title';
  const heading =
    mod.id === 'ritual'
      ? 'Start sequence'
      : mod.id === 'workspace'
        ? 'Prepare your space'
        : mod.id === 'selfcare'
          ? 'Daily self-care'
          : 'Action list';

  return panel(
    heading,
    `<div class="list-toolbar">
      <div class="segmented">
        ${(daily ? (['All'] as const) : (['Open', 'Done', 'All'] as const))
          .map(
            (t) =>
              `<button type="button" data-action="task-filter" data-value="${t}" class="${
                sectionUI.taskFilter === t ? 'selected' : ''
              }">${t}</button>`
          )
          .join('')}
      </div>
      <span class="meta">${daily ? 'Check off today’s steps' : `${allRows.filter((r) => !r.done).length} open`}</span>
    </div>
    <div class="action-list">
      ${
        filtered.length
          ? filtered
              .map((r, i) => {
                const done = daily ? (r.checks ?? []).includes(today()) : r.done;
                const detail = [
                  r.values.Notes,
                  r.values['Minimum version'],
                  r.values.Keep,
                  r.values.Postpone ? `Postpone: ${r.values.Postpone}` : '',
                  r.values.Effort,
                ]
                  .filter(Boolean)
                  .join(' · ');
                return `<div class="action-row">
                  <button type="button" class="tick ${done ? 'checked' : ''}" data-action="${
                    daily ? 'habit' : 'complete'
                  }" data-id="${mod.id}" data-rid="${r.id}" aria-label="${done ? 'Reopen' : 'Complete'} ${esc(
                    getDisplayTitle(r)
                  )}">${done ? '✓' : mod.id === 'ritual' ? i + 1 : ''}</button>
                  <div class="action-copy">
                    <b class="${done ? 'done' : ''}">${esc(getDisplayTitle(r))}</b>
                    ${detail ? `<small>${esc(detail)}</small>` : ''}
                  </div>
                  ${r.values.Priority ? `<span class="priority">${esc(r.values.Priority)}</span>` : ''}
                  <span class="meta">${esc(
                    r.values.Due || r.values.Date || (r.values.Minutes ? `${r.values.Minutes} min` : '')
                  )}</span>
                  ${compactActions(mod, r)}
                </div>`;
              })
              .join('')
          : '<p class="quiet-empty">No items in this view.</p>'
      }
    </div>
    <form id="inlineTaskForm" class="inline-compose" data-id="${mod.id}">
      <span>＋</span>
      <input name="title" aria-label="${esc(titleKey)}" placeholder="${
        daily ? 'Add a checklist item…' : 'Add a quick action and press Enter…'
      }" required maxlength="300">
      <button type="submit" class="button">Add</button>
    </form>`,
    'Execution'
  );
}

function renderGoalPanel(mod: ModuleDef): string {
  const rows = store.getRecords(mod.id);
  if (!rows.length) {
    return sectionEmpty(
      'Choose a measurable target.',
      'Assign a clear finish line and deadline that matches your pace.',
      mod,
      'Set a target'
    );
  }
  return `<div class="goal-grid">
    ${rows
      .map((r) => {
        const current = Number(r.values.Current) || 0;
        const goal = Number(r.values.Goal) || 0;
        const pct = goal > 0 ? Math.min(100, (current / goal) * 100) : 0;
        return `<section class="goal-card">
          <div class="goal-ring" style="--progress:${pct}%"><span>${Math.round(pct)}<small>%</small></span></div>
          <div>
            <span class="panel-kicker">${esc(r.values.Deadline || 'Your own pace')}</span>
            <h2>${esc(getDisplayTitle(r))}</h2>
            <p class="goal-numbers">${current.toLocaleString()} <span>/ ${goal.toLocaleString()} ${esc(
              r.values.Unit || store.db.profile.currency
            )}</span></p>
            <div class="button-row">
              ${btn('Update progress', 'add', `data-id="${mod.id}" data-rid="${r.id}"`)}
              ${btn('Remove', 'delete', `data-id="${mod.id}" data-rid="${r.id}"`)}
            </div>
          </div>
        </section>`;
      })
      .join('')}
  </div>`;
}

function renderLedger(mod: ModuleDef): string {
  const allTx = store.getRecords(mod.id);
  const f = computeFinancials(allTx);
  const filtered = allTx
    .filter(
      (r) =>
        (sectionUI.account === 'All accounts' || r.values.Account === sectionUI.account) &&
        (sectionUI.type === 'All types' || r.values.Type === sectionUI.type)
    )
    .sort((a, b) => String(b.values.Date ?? '').localeCompare(String(a.values.Date ?? '')));

  return (
    strip([
      ['Monthly income', moneyText(f.income), 'Current month'],
      ['Spent', moneyText(f.spent), 'Expenses'],
      ['Saved', moneyText(f.saved), 'Savings transfers'],
      ['Available', moneyText(f.available), 'After expenses & savings'],
    ]) +
    panel('6-Month cashflow trajectory', cashflowChart(computeMonthlyCashflow(allTx, 6)), 'Multi-month trend') +
    `<div class="cash-layout">
      ${panel(
        'Monthly allocation',
        `<div class="flow-summary">
          <div><span>Expenses</span><b>${moneyText(f.spent)}</b></div>
          ${progress(f.income ? (f.spent / f.income) * 100 : 0)}
          <div><span>Savings</span><b>${moneyText(f.saved)}</b></div>
          ${progress(f.income ? (f.saved / f.income) * 100 : 0)}
          <div><span>Available cash</span><b>${moneyText(f.available)}</b></div>
          ${progress(f.income ? (Math.max(0, f.available) / f.income) * 100 : 0)}
        </div>`,
        'This month'
      )}
      ${panel('Budget watch', renderBudgetBlock(), 'Category limits', btn('Manage', 'nav', 'data-id="budgets"'))}
    </div>` +
    panel(
      'Transaction ledger',
      `<div class="ledger-filters">
        <label>Account
          <select id="ledgerAccount">
            ${['All accounts', 'Personal', 'Business', 'Household']
              .map((a) => `<option ${sectionUI.account === a ? 'selected' : ''}>${a}</option>`)
              .join('')}
          </select>
        </label>
        <label>Type
          <select id="ledgerType">
            ${['All types', 'Expense', 'Income', 'Saving']
              .map((t) => `<option ${sectionUI.type === t ? 'selected' : ''}>${t}</option>`)
              .join('')}
          </select>
        </label>
        ${btn('Import Bank CSV', 'import-bank-csv', '', true)}
        ${btn('Export CSV', 'export-csv')}
      </div>
      ${listTable(mod, filtered, ['Date', 'Description', 'Type', 'Category', 'Account', 'Amount'])}`,
      'Cash in / Cash out'
    )
  );
}

function renderVaultBanner(mod: ModuleDef): string {
  if (!mod.sensitive) return '';
  if (!store.vaultEnabled) {
    return `<div class="vault-banner">
      <div>
        <b>AES-256-GCM Client-Side Encryption available</b>
        <span>Set a Vault passphrase to encrypt ${esc(mod.shortTitle)} records & attachments in IndexedDB using Web Crypto (PBKDF2 + AES-GCM).</span>
      </div>
      ${btn('Enable Vault Encryption', 'vault-setup', '', true)}
    </div>`;
  }
  if (!store.vaultUnlocked) {
    return `<div class="vault-banner">
      <div>
        <b>🔒 Vault is locked</b>
        <span>Records and attachments are encrypted with AES-256-GCM. Unlock with your passphrase to view or add entries.</span>
      </div>
      ${btn('Unlock Vault', 'vault-unlock', '', true)}
    </div>`;
  }
  return `<div class="vault-banner">
    <div>
      <b>🔓 AES-256-GCM Vault unlocked</b>
      <span>New entries and attachments in ${esc(mod.shortTitle)} are automatically encrypted before hitting IndexedDB.</span>
    </div>
    ${btn('Lock Vault now', 'vault-lock')}
  </div>`;
}

function renderFileGallery(mod: ModuleDef): string {
  const banner = renderVaultBanner(mod);
  if (mod.sensitive && store.vaultEnabled && !store.vaultUnlocked) {
    return (
      banner +
      `<div class="section-empty">
        <span>🔒</span>
        <h3>Encrypted with AES-256-GCM</h3>
        <p>${store.getRecords(mod.id).length} protected record(s) stored in IndexedDB. Your passphrase never leaves memory.</p>
        ${btn('Unlock Vault', 'vault-unlock', '', true)}
      </div>`
    );
  }

  const rows = store.getRecords(mod.id);
  if (!rows.length) {
    return (
      banner +
      sectionEmpty(
        mod.id === 'memories' ? 'A private space for memories.' : 'Your documents, safely stored.',
        mod.id === 'memories'
          ? 'Add photos and the stories behind them — stored locally in IndexedDB.'
          : 'Upload receipts, contracts, or statements up to 15 MB per file.',
        mod,
        mod.id === 'memories' ? 'Add a memory' : 'Add a file'
      )
    );
  }

  if (mod.id === 'memories' || mod.id === 'evidence') {
    return (
      banner +
      `<div class="memory-gallery">
        ${rows
          .map((r) => {
            const vals = store.getVisibleValues(r);
            const isImage = r.file?.type?.startsWith('image/');
            return `<figure class="memory-item">
              ${
                isImage
                  ? `<img data-blob-img="${r.id}" data-mod="${mod.id}" alt="${esc(getDisplayTitle(r))}" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7">`
                  : '<div class="file-placeholder">▣</div>'
              }
              <figcaption>
                <small>${esc(vals.Date || r.created)}${r.encrypted ? ' · 🔒 AES-GCM' : ''}</small>
                <h3>${esc(getDisplayTitle(r))}</h3>
                <p>${esc(vals.Caption || vals['Personal record'] || '')}</p>
                ${
                  r.file
                    ? `<a class="file-link" data-blob-dl="${r.id}" data-mod="${mod.id}" href="#" download="${esc(r.file.name)}">↓ ${esc(r.file.name)}</a>`
                    : ''
                }
                ${compactActions(mod, r)}
              </figcaption>
            </figure>`;
          })
          .join('')}
      </div>`
    );
  }

  const cols = mod.id === 'receipts' ? ['Title', 'Date', 'Amount', 'Account'] : ['Title', 'Type', 'Notes'];
  return (
    banner +
    panel(
      'Documents',
      listTable(mod, rows, cols, (r) =>
        `${
          r.file
            ? `<a class="file-link" data-blob-dl="${r.id}" data-mod="${mod.id}" href="#" download="${esc(r.file.name)}">Download</a> `
            : ''
        }${compactActions(mod, r)}`
      ),
      store.vaultEnabled ? 'AES-256-GCM IndexedDB Vault' : 'IndexedDB storage'
    )
  );
}

function renderPlacesPlanner(mod: ModuleDef): string {
  const rows = store.getRecords(mod.id);
  return `<div class="travel-tabs">
    ${(['Wishlist', 'Planned', 'Visited'] as const)
      .map((status) => {
        const items = rows.filter((r) => r.values.Status === status);
        return `<section class="travel-lane">
          <h2>${status}<small>${items.length}</small></h2>
          ${
            items.length
              ? items
                  .map(
                    (r) => `<article class="place-card">
                      <div class="place-label">⌖ ${esc(r.values.Country || (status === 'Visited' ? 'Travel memory' : 'Destination'))}</div>
                      <h3>${esc(r.values.Place)}</h3>
                      <p>${esc(r.values.Notes || 'Add notes or itinerary ideas.')}</p>
                      <div class="meta">${esc([r.values.Start, r.values.End].filter(Boolean).join(' → '))}</div>
                      ${
                        getAmount(r.values, 'Budget', 'Budget EUR') > 0
                          ? `<p class="meta">Budget ${moneyText(getAmount(r.values, 'Budget', 'Budget EUR'))}</p>`
                          : ''
                      }
                      <div class="button-row">
                        ${
                          status !== 'Visited'
                            ? btn(
                                status === 'Wishlist' ? 'Plan trip' : 'Mark visited',
                                'place-status',
                                `data-rid="${r.id}" data-status="${status === 'Wishlist' ? 'Planned' : 'Visited'}"`
                              )
                            : ''
                        }
                        ${compactActions(mod, r)}
                      </div>
                    </article>`
                  )
                  .join('')
              : '<p class="quiet-empty">Click any country on the map above to pin a place here.</p>'
          }
        </section>`;
      })
      .join('')}
  </div>`;
}

function renderLearning(): string {
  const idx = sectionUI.lessonIndex;
  const lesson = LESSONS[idx] ?? LESSONS[0];
  return `<div class="learning-layout">
    <div class="lesson-list">
      ${LESSONS.map(
        (l, i) => `<button type="button" class="lesson-button ${i === idx ? 'selected' : ''}" data-action="lesson" data-index="${i}">
          <span>${String(i + 1).padStart(2, '0')}</span>
          ${esc(l.title)}
          <b>${store.db.lessons.includes(i) ? '✓' : '↗'}</b>
        </button>`
      ).join('')}
    </div>
    ${panel(
      esc(lesson.title),
      `<p class="lesson-copy">${esc(lesson.body)}</p>
      <div class="lesson-question">
        <div class="panel-kicker">Knowledge check · +60 XP once</div>
        <h3>${esc(lesson.question)}</h3>
        ${lesson.options
          .map(
            (opt, i) =>
              `<button type="button" class="answer" data-action="answer" data-index="${i}">${esc(opt)}</button>`
          )
          .join('')}
        <p class="muted" id="answerFeedback">${
          store.db.lessons.includes(idx) ? 'Lesson completed ✓ — you can review it any time.' : ''
        }</p>
      </div>`,
      `Field lesson ${idx + 1} / ${LESSONS.length}`
    )}
  </div>`;
}

function renderChallengePanel(): string {
  const c = store.db.challengeDraft ?? store.db.challenge ?? {
    target: '',
    days: 30,
    start: today(),
    why: '',
    milestones: '',
  };
  const pct = store.db.challenge
    ? (parseInt(challengeDayText(), 10) / (store.db.challenge.days || 30)) * 100
    : 0;

  return `<div class="dashboard-grid">
    ${panel(
      'Define your transformation',
      `<form id="challengeForm" class="form">
        <label>Your big target<input name="target" required maxlength="250" value="${esc(c.target)}" placeholder="What do you want to achieve?"></label>
        <div class="form-pair">
          <label>Duration (7–90 days)<input name="days" required type="number" min="7" max="90" value="${c.days ?? 30}"></label>
          <label>Start date<input name="start" type="date" required value="${esc(c.start || today())}"></label>
        </div>
        <label>Why this matters<textarea name="why">${esc(c.why)}</textarea></label>
        <label>Milestones & execution arc<textarea name="milestones" placeholder="Week 1: establish baseline">${esc(c.milestones)}</textarea></label>
        <div class="button-row">
          <button type="submit" class="button primary">${store.db.challenge ? 'Update' : 'Activate'} plan</button>
          ${btn('Auto-draft milestones', 'draft-plan')}
        </div>
      </form>`,
      'Ghost / Objective'
    )}
    ${panel(
      'Active operation',
      `<div class="challenge-emblem">⌁</div>
      <h2>${esc(c.target || 'Your target comes first.')}</h2>
      <p class="muted">${esc(c.why || 'Choose a meaningful objective with a clear finish line.')}</p>
      <div class="directive-time">${store.db.challenge ? challengeDayText() : '7–90'} <small>days</small></div>
      ${progress(pct)}
      <p class="preserve-lines">${esc(c.milestones || 'Your milestones will appear here.')}</p>
      <div class="button-row">
        ${btn('Weekly adjustments', 'nav', 'data-id="adjustments"')}
        ${btn('Progress evidence', 'nav', 'data-id="evidence"')}
        ${btn('Debrief report', 'nav', 'data-id="report"')}
      </div>`,
      'Target / Plan / Evidence'
    )}
  </div>`;
}

function renderReportPanel(): string {
  const focusMin = store.getRecords('sessions').reduce((s, r) => s + (Number(r.values.Minutes) || 0), 0);
  return panel(
    'Transformation debrief',
    `<div class="report-top">
      <div>
        <div class="panel-kicker">Personal objective</div>
        <h2>${esc(store.db.challenge?.target || 'No active challenge yet')}</h2>
        <p class="muted">${esc(store.db.challenge?.why || 'Create a plan in Transformation plan to begin.')}</p>
      </div>
      <div class="directive-time">${challengeDayText()}</div>
    </div>
    ${strip([
      ['Missions completed', store.getRecords('gmissions').filter((r) => r.done).length, 'Ghost only'],
      ['Focus logged', `${focusMin} min`, 'Recorded sessions'],
      ['Evidence', store.getRecords('evidence').length, 'Saved artifacts'],
    ])}
    <div class="button-row">
      ${btn('Write reflection', 'add', 'data-id="report"')}
      ${btn('Download report (.txt)', 'export-report', '', true)}
      ${btn('Plan your return', 'nav', 'data-id="transition"')}
    </div>`,
    'End-of-challenge report'
  );
}

function renderReserveResult(): string {
  const c = store.db.emergency;
  const target = c.expenses * c.months;
  const gap = Math.max(0, target - c.current);
  const pct = target > 0 ? Math.min(100, (c.current / target) * 100) : 100;
  return (
    strip([
      ['Target reserve', moneyText(target), `${c.months} months of essential costs`],
      ['Still to save', moneyText(gap), `${Math.round(pct)}% funded`],
    ]) + progress(pct)
  );
}

export function renderSectionView(mod: ModuleDef): string {
  const labelMap: Partial<Record<ModuleDef['kind'], string>> = {
    calendar: 'New event',
    files: mod.id === 'memories' ? 'Add memory' : 'Upload file',
    places: 'Add place',
    notes: 'New page',
    check: 'Add action',
    habit: 'Add habit',
    progress: 'New target',
    invoice: 'Create invoice',
    bills: 'Add bill',
    transactions: 'Add transaction',
    weight: 'Log weight',
    sleep: 'Log sleep',
    number: mod.id.endsWith('food') ? 'Log meal' : mod.id === 'training' ? 'Log workout' : 'Add log',
  };
  let actionLabel = labelMap[mod.kind] ?? 'Add';
  if (mod.id === 'projects' || mod.id === 'business') actionLabel = 'New project';

  const hideAdd =
    ['timer', 'calculator', 'learn', 'export', 'challenge', 'report'].includes(mod.kind) ||
    (mod.sensitive && store.vaultEnabled && !store.vaultUnlocked);

  const head = pageHeader(
    esc(mod.title),
    esc(mod.desc),
    hideAdd
      ? ''
      : btn(
          `+ ${actionLabel}`,
          ['rfood', 'gfood', 'screen'].includes(mod.id) ? 'log-selected-day' : 'add',
          `data-id="${mod.id}"`,
          true
        )
  );

  let body = '';

  if (mod.id === 'habits' || mod.id === 'nonnegotiables') {
    body = renderWeekHabit(mod);
  } else if (
    mod.kind === 'weight' ||
    mod.kind === 'sleep' ||
    ['rfood', 'gfood', 'training', 'screen', 'outdoor'].includes(mod.id)
  ) {
    body = renderTrackerSection(mod);
  } else if (mod.id === 'projects' || mod.id === 'business') {
    body = renderProjectBoard(mod);
  } else if (mod.kind === 'calendar') {
    body = renderCalendarView(mod);
  } else if (mod.id === 'notes' || mod.id === 'better' || mod.id === 'distractions') {
    body = renderNotesBoard(mod);
  } else if (mod.id === 'exceptions') {
    body = panel(
      'Emergency contact exceptions',
      listTable(mod, store.getRecords(mod.id), ['Name', 'Contact', 'Reason']),
      'Allowed contacts'
    );
  } else if (mod.kind === 'notes') {
    body = renderNotebook(mod);
  } else if (mod.kind === 'check' || mod.kind === 'habit') {
    const pre =
      mod.id === 'transition'
        ? panel(
            'Bring the useful parts with you',
            `<p class="muted">Review your debrief, carry one anchor habit forward, and switch back to Chamber when ready.</p>${btn(
              'Switch to Chamber',
              'mode',
              'data-mode="chamber"',
              true
            )}`
          )
        : '';
    body =
      pre +
      (mod.id === 'refunds'
        ? panel(
            'Pending reimbursements',
            listTable(mod, store.getRecords(mod.id), ['Claim', 'Amount', 'Due', 'From'], (r) =>
              btn(r.done ? 'Received ✓' : 'Mark received', 'complete', `data-id="${mod.id}" data-rid="${r.id}"`) +
              compactActions(mod, r)
            )
          )
        : renderTasksSection(mod));
  } else if (mod.kind === 'progress') {
    body = renderGoalPanel(mod);
  } else if (mod.kind === 'transactions') {
    body = renderLedger(mod);
  } else if (mod.kind === 'places') {
    body = renderRecoveryMapShell() + renderPlacesPlanner(mod);
  } else if (mod.kind === 'files') {
    body = renderFileGallery(mod);
  } else if (mod.kind === 'bills') {
    const rows = store.getRecords(mod.id);
    const monthlyEq = rows.reduce((sum, r) => {
      const amt = getAmount(r.values, 'Amount', 'Amount EUR');
      if (r.values.Frequency === 'Yearly') return sum + amt / 12;
      if (r.values.Frequency === 'One-time') return sum;
      return sum + amt;
    }, 0);
    body =
      strip([
        ['Monthly recurring', moneyText(monthlyEq), 'Normalized monthly cost'],
        ['Tracked bills', rows.length, 'Active subscriptions'],
        ['Unpaid', rows.filter((r) => !r.done).length, 'Current cycle'],
      ]) +
      panel(
        'Bills & subscriptions',
        listTable(mod, rows, ['Bill', 'Amount', 'Frequency', 'Due', 'Account', 'Previous price'], (r) => {
          const cur = getAmount(r.values, 'Amount', 'Amount EUR');
          const prev = getAmount(r.values, 'Previous price', 'Previous price EUR');
          const delta = prev > 0 && cur !== prev ? `<span class="status-pill">${cur > prev ? '+' : ''}${moneyText(cur - prev)}</span>` : '';
          return `${delta}${btn(
            r.done ? 'Paid ✓' : 'Mark paid',
            'complete',
            `data-id="${mod.id}" data-rid="${r.id}"`
          )} ${compactActions(mod, r)}`;
        }),
        'Renewal desk'
      );
  } else if (mod.kind === 'invoice') {
    const rows = store.getRecords(mod.id);
    const unpaid = rows.filter((r) => !r.done);
    const overdue = unpaid.filter((r) => r.values.Due && String(r.values.Due) < today());
    body =
      strip([
        ['Outstanding', moneyText(unpaid.reduce((s, r) => s + getAmount(r.values, 'Amount', 'Amount EUR'), 0)), 'Unpaid invoices'],
        ['Overdue', overdue.length, 'Needs follow-up'],
        ['Paid', rows.filter((r) => r.done).length, 'Filed'],
      ]) +
      panel(
        'Client invoices',
        listTable(mod, rows, ['Invoice number', 'Client', 'Amount', 'Issued', 'Due'], (r) => {
          const status = r.done ? 'Paid' : String(r.values.Due || '') < today() ? 'Overdue' : 'Unpaid';
          return `<span class="status-pill">${status}</span> ${btn('Print / PDF', 'invoice', `data-rid="${r.id}"`)} ${btn(
            r.done ? 'Paid ✓' : 'Mark paid',
            'complete',
            `data-id="${mod.id}" data-rid="${r.id}"`
          )} ${compactActions(mod, r)}`;
        }),
        'Invoice desk'
      );
  } else if (mod.kind === 'debt') {
    const rows = store.getRecords(mod.id);
    const totalBal = rows.reduce((s, r) => s + getAmount(r.values, 'Balance', 'Balance EUR'), 0);
    const totalPay = rows.reduce((s, r) => s + getAmount(r.values, 'Monthly payment', 'Monthly payment EUR'), 0);
    body =
      strip([
        ['Total balance', moneyText(totalBal), 'Outstanding principal'],
        ['Monthly repayments', moneyText(totalPay), 'Scheduled outflow'],
      ]) +
      `<div class="debt-accounts">
        ${
          rows.length
            ? rows
                .map((r) => {
                  const bal = getAmount(r.values, 'Balance', 'Balance EUR');
                  const pay = getAmount(r.values, 'Monthly payment', 'Monthly payment EUR');
                  const apr = Number(r.values['APR %'] || 0);
                  const months = computeDebtPayoffMonths(bal, pay, apr);
                  const est = Number.isFinite(months)
                    ? `${months} month(s) to payoff at current payment`
                    : 'Payment too low to cover interest';
                  return `<div class="debt-account">
                    <div>
                      <span class="panel-kicker">${esc(r.values.Debt)}</span>
                      <h2>${moneyText(bal)}</h2>
                      <p class="meta">${apr}% APR · ${moneyText(pay)}/mo · ${est}</p>
                    </div>
                    ${btn('Record repayment', 'repay', `data-rid="${r.id}"`, true)}
                    ${compactActions(mod, r)}
                  </div>`;
                })
                .join('')
            : sectionEmpty('Add balances to repay.', 'Track APR payoff timelines and record repayments directly.', mod, 'Add a debt')
        }
      </div>`;
  } else if (mod.kind === 'wishlist') {
    const rows = store.getRecords(mod.id);
    body = `<div class="wishlist-grid">
      ${
        rows.length
          ? rows
              .map((r) => {
                const added = new Date(`${r.values.Added || today()}T00:00:00`).getTime();
                const elapsed = Math.max(0, Math.floor((Date.now() - added) / 86400000));
                const wait = Number(r.values['Wait days']) || 0;
                const left = Math.max(0, wait - elapsed);
                return `<article class="wish-card">
                  <span class="panel-kicker">${left ? 'Cooling-off period' : 'Ready to decide'}</span>
                  <h2>${esc(getDisplayTitle(r))}</h2>
                  <div class="wish-price">${moneyText(getAmount(r.values, 'Price', 'Price EUR'))}</div>
                  <p>${esc(r.values.Reason || 'Why does this deserve space in your life?')}</p>
                  <div class="waiting-strip">
                    ${progress(wait > 0 ? (elapsed / wait) * 100 : 100)}
                    <span>${left ? `${left} day(s) remaining` : 'Waiting period complete'}</span>
                  </div>
                  ${compactActions(mod, r)}
                </article>`;
              })
              .join('')
          : sectionEmpty('Give nonessential purchases space.', 'Log the price, reason, and cooling-off window before buying.', mod, 'Add item')
      }
    </div>`;
  } else if (mod.kind === 'budget') {
    body =
      panel('This month’s spending vs. limits', renderBudgetBlock(), 'Live comparison') +
      panel(
        'Budget settings',
        listTable(mod, store.getRecords(mod.id), ['Category', 'Monthly limit', 'Account', 'Household members'])
      );
  } else if (mod.kind === 'networth') {
    const nw = computeNetWorth(store.getRecords(mod.id));
    body =
      strip([
        ['Total assets', moneyText(nw.assets), 'Recorded value'],
        ['Liabilities', moneyText(nw.liabilities), 'Recorded debt'],
        ['Net worth', moneyText(nw.netWorth), 'Assets minus liabilities'],
      ]) +
      panel('Balance sheet', listTable(mod, store.getRecords(mod.id), ['Name', 'Type', 'Value', 'Account']));
  } else if (mod.kind === 'payments') {
    const upcoming = computeUpcomingPayments(store.db.records);
    body =
      panel(
        'Unified payment timeline',
        upcoming.length
          ? upcoming
              .map(
                (p) => `<button type="button" class="payment-row" data-action="nav" data-id="${p.moduleId}">
                  <div><b>${esc(p.title)}</b><small>${esc(p.type)}</small></div>
                  <span>${moneyText(p.amount)}<small class="${p.overdue ? 'danger' : ''}">${
                    p.overdue ? 'Overdue · ' : ''
                  }${esc(p.date)}</small></span>
                </button>`
              )
              .join('')
          : '<p class="muted">No upcoming payments scheduled.</p>'
      ) +
      (store.getRecords(mod.id).length
        ? panel('Manual payment entries', listTable(mod, store.getRecords(mod.id), ['Payment', 'Date', 'Amount']))
        : '');
  } else if (mod.kind === 'calculator') {
    const c = store.db.emergency;
    body = panel(
      'Emergency reserve target',
      `<form id="reserveForm" class="form">
        <div class="form-pair">
          <label>Essential monthly expenses (${store.db.profile.currency})<input name="expenses" type="number" min="0" required value="${c.expenses}"></label>
          <label>Months to cover<input name="months" type="number" min="1" max="120" required value="${c.months}"></label>
        </div>
        <label>Current liquid reserve (${store.db.profile.currency})<input name="current" type="number" min="0" required value="${c.current}"></label>
        <button type="submit" class="button primary">Calculate & save</button>
      </form>
      <div id="reserveResult" style="margin-top:16px">${renderReserveResult()}</div>`
    );
  } else if (mod.kind === 'learn') {
    body = renderLearning();
  } else if (mod.kind === 'challenge') {
    body = renderChallengePanel();
  } else if (mod.kind === 'timer') {
    body = `<div class="dashboard-grid">
      ${renderFocusWidget()}
      ${panel(
        'Session settings',
        `<form id="timerForm" class="form">
          <label>Focus minutes<input name="focus" type="number" min="1" max="180" required value="${store.db.focusMinutes}"></label>
          <label>Break minutes<input name="break" type="number" min="1" max="60" required value="${store.db.breakMinutes}"></label>
          <button type="submit" class="button primary">Apply settings</button>
        </form>
        <p class="muted" style="margin-top:14px">Completing a focus block automatically logs a session, awards +60 XP, plays a subtle harmonic chime, and sends a browser notification if enabled.</p>
        <div class="button-row">${btn('Log session manually', 'add', 'data-id="sessions"')}</div>`
      )}
    </div>${renderSoundscapePanel()}`;
  } else if (mod.kind === 'breathing') {
    body =
      `<div class="dashboard-grid">
        ${panel(
          'Guided cadence',
          `<div class="breath-area">
            <div class="breath-orb" id="breathOrb"><span id="breathLabel">Ready</span></div>
            <p class="muted">4-second inhale · 4-second exhale. Pause whenever comfortable.</p>
            <div class="button-row">
              ${btn('Begin / pause', 'breath', '', true)}
              ${btn('Finish & log', 'breath-log')}
            </div>
          </div>`
        )}
        ${renderSoundscapePanel()}
      </div>` +
      (store.getRecords(mod.id).length
        ? panel('Past sessions', listTable(mod, store.getRecords(mod.id), ['Session', 'Date', 'Minutes']))
        : '');
  } else if (mod.kind === 'hobby') {
    const idea = HOBBY_IDEAS[sectionUI.hobbyIndex % HOBBY_IDEAS.length];
    body =
      panel(
        'Try something tactile',
        `<div class="hobby-suggestion">
          <span class="mode-emblem">✦</span>
          <div>
            <h3 id="hobbyName">${esc(idea.title)}</h3>
            <p id="hobbyDesc" class="muted">${esc(idea.desc)}</p>
          </div>
        </div>
        <div class="button-row">
          ${btn('Another idea', 'hobby-next')}
          ${btn('Save to shelf', 'hobby-save', '', true)}
        </div>`,
        'Discovery deck'
      ) +
      `<div class="hobby-shelf">
        ${store
          .getRecords(mod.id)
          .map(
            (r) => `<article>
              <span class="panel-kicker">${esc(r.values.Status)}</span>
              <h3>${esc(r.values.Activity)}</h3>
              <p>${esc(r.values.Notes || '')}</p>
              ${compactActions(mod, r)}
            </article>`
          )
          .join('')}
      </div>`;
  } else if (mod.kind === 'blocking') {
    body =
      panel(
        'Ghost Focus Guard',
        `<div class="shield-line">
          <span class="mode-emblem">⌖</span>
          <div>
            <h3>In-app isolation active</h3>
            <p class="muted">While inside Ghost mode, Chamber/Recovery/Capital reminders are suppressed and ⌘K search scopes strictly to Ghost.</p>
          </div>
        </div>
        <div class="notice">
          <span>Browsers cannot block other OS apps directly. Export your custom blocklist below as a standard <code>/etc/hosts</code> or blocker import file.</span>
          ${btn('Export hosts blocklist', 'export-hosts', '', true)}
        </div>
        ${btn('Emergency exceptions', 'nav', 'data-id="exceptions"')}`
      ) +
      panel('Your distraction blocklist', listTable(mod, store.getRecords(mod.id), ['Website or app', 'Reason']));
  } else if (mod.kind === 'report') {
    body = renderReportPanel() + renderNotebook(mod);
  } else if (mod.kind === 'review') {
    const weekAgo = dateShift(-7);
    const modeMods = MODULE_LIST.filter((m) => m.m === mod.m);
    const completedWeek = modeMods
      .flatMap((m) => store.getRecords(m.id))
      .filter((r) => r.done && (r.completedAt ?? '') >= weekAgo).length;
    const f = computeFinancials(store.getRecords('transactions'));
    const summaryStrip =
      mod.m === 'capital'
        ? strip([
            ['Income', moneyText(f.income), 'This month'],
            ['Spent', moneyText(f.spent), 'This month'],
            ['Saved', moneyText(f.saved), 'This month'],
          ])
        : strip([
            ['Completed', completedWeek, 'Last 7 days'],
            ['Check-ins', Object.keys(store.db.checkins).filter((d) => d >= weekAgo).length, 'Last 7 days'],
            [
              'Habit checks',
              modeMods
                .flatMap((m) => store.getRecords(m.id))
                .reduce((n, r) => n + (r.checks ?? []).filter((d) => d >= weekAgo).length, 0),
              'Last 7 days',
            ],
          ]);
    body = summaryStrip + renderNotebook(mod);
  } else if (mod.kind === 'price') {
    const rows = [...store.getRecords(mod.id)].sort((a, b) =>
      String(a.values.Date ?? '').localeCompare(String(b.values.Date ?? ''))
    );
    const maxVal = Math.max(1, ...rows.map((r) => getAmount(r.values, 'Price', 'Price EUR')));
    const bars = rows.length
      ? panel(
          'Price observations',
          `<div class="trend-bars">
            ${rows
              .slice(-12)
              .map((r) => {
                const price = getAmount(r.values, 'Price', 'Price EUR');
                return `<div>
                  <span>${moneyText(price)}</span>
                  <i style="height:${Math.max(5, (price / maxVal) * 90)}px"></i>
                  <small>${esc(String(r.values.Date || '').slice(5))}</small>
                  <small>${esc(r.values.Item)}</small>
                </div>`;
              })
              .join('')}
          </div>`
        )
      : '';
    body = bars + panel('Purchase price ledger', listTable(mod, store.getRecords(mod.id), ['Item', 'Date', 'Price', 'Store']));
  } else if (mod.kind === 'export') {
    body = panel(
      'Data portability & bank import',
      `<p class="muted">Import real bank statement CSVs directly into Money Flow, export formula-injection-safe Capital CSVs, or download a complete JSON backup of all four modes.</p>
      <div class="button-row">
        ${btn('Import Bank CSV', 'import-bank-csv', '', true)}
        ${btn('Export Capital CSV', 'export-csv')}
        ${btn('Export Full JSON Backup', 'export-json')}
      </div>
      <form id="importForm" class="form">
        <label>Restore a Vantage JSON backup (v3 or v4)
          <input id="importFile" type="file" accept="application/json,.json" required>
        </label>
        <button type="submit" class="button">Validate & review backup</button>
      </form>`
    );
  } else if (mod.id === 'annual') {
    const rows = store.getRecords(mod.id);
    const total = rows.reduce((s, r) => s + getAmount(r.values, 'Amount', 'Amount EUR'), 0);
    body =
      strip([
        ['Annual total', moneyText(total), 'Planned yearly costs'],
        ['Monthly sinking fund', moneyText(total / 12), 'Annual total ÷ 12'],
      ]) + panel('Annual expense schedule', listTable(mod, rows, ['Expense', 'Amount', 'Due', 'Account']));
  }

  return `${head}<div class="section-surface section-${mod.kind}" data-section="${mod.id}">${body}</div>`;
}

export async function hydrateRenderedBlobs(): Promise<void> {
  const images = document.querySelectorAll<HTMLImageElement>('img[data-blob-img]');
  for (const img of images) {
    const rid = img.dataset.blobImg;
    const modId = img.dataset.mod;
    if (!rid || !modId) continue;
    const rec = store.getRecords(modId).find((r) => r.id === rid);
    if (!rec?.file) continue;
    const url = await store.resolveAttachmentUrl(rec.file);
    if (url) img.src = url;
  }

  const links = document.querySelectorAll<HTMLAnchorElement>('a[data-blob-dl]');
  for (const link of links) {
    const rid = link.dataset.blobDl;
    const modId = link.dataset.mod;
    if (!rid || !modId) continue;
    const rec = store.getRecords(modId).find((r) => r.id === rid);
    if (!rec?.file) continue;
    const url = await store.resolveAttachmentUrl(rec.file);
    if (url) link.href = url;
  }
}
