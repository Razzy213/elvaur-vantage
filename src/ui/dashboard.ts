import { MODES, MODE_ORDER, getRankTitle } from '../data/modes';
import { MODULE_LIST } from '../data/modules';
import {
  computeBudgetStatuses,
  computeFinancials,
  computeMonthlyCashflow,
  computeReadinessScore,
  computeUpcomingPayments,
} from '../core/analytics';
import { store } from '../core/store';
import { esc, today } from '../core/utils';
import {
  btn,
  cashflowChart,
  getDisplayTitle,
  moneyText,
  pageHeader,
  panel,
  progress,
  strip,
} from './helpers';

export function formatTimerDigits(): string {
  const t = store.db.timer;
  const remaining = t.running ? Math.max(0, Math.ceil((t.end - Date.now()) / 1000)) : t.remaining;
  return `${String(Math.floor(remaining / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;
}

export function challengeDayText(): string {
  const c = store.db.challenge;
  if (!c) return 'Not set';
  const elapsed = Math.floor((Date.now() - new Date(`${c.start}T00:00:00`).getTime()) / 86400000) + 1;
  const clamped = Math.min(c.days, Math.max(1, elapsed));
  return `${clamped} / ${c.days}`;
}

export function renderBudgetBlock(): string {
  const statuses = computeBudgetStatuses(
    store.getRecords('budgets'),
    store.getRecords('transactions')
  );
  if (!statuses.length) {
    return '<p class="muted">Add a monthly category budget to monitor spending alerts.</p>';
  }
  return statuses
    .map(
      (b) => `<div class="budget-row">
        <div><b>${esc(b.category)}</b><span>${moneyText(b.spent)} / ${moneyText(b.limit)}</span></div>
        ${progress(b.percent)}
        <small class="${b.overrun > 0 ? 'danger' : 'muted'}">${esc(b.account)} · ${
          b.overrun > 0 ? `${moneyText(b.overrun)} over budget` : `${moneyText(b.remaining)} remaining`
        }</small>
      </div>`
    )
    .join('');
}

export function renderFocusWidget(): string {
  const t = store.db.timer;
  return panel(
    'Protected focus',
    `<div class="focus-face">
      <span class="meta">${t.phase === 'break' ? 'Scheduled break' : 'Focus interval'}</span>
      <div id="timerDisplay" class="timer-digits">${formatTimerDigits()}</div>
      <p class="muted">${esc(store.db.challenge?.target || 'One task. A clear finish line.')}</p>
    </div>
    <div class="button-row">
      ${btn(t.running ? 'Pause' : 'Start', 'timer-toggle', '', true)}
      ${btn('Reset', 'timer-reset')}
      ${btn('Configure', 'nav', 'data-id="focus"')}
    </div>`,
    'Focus channel'
  );
}

function renderTasksWidget(moduleId: string): string {
  const rows = store.getRecords(moduleId).slice(0, 4);
  const title = store.mode === 'chamber' ? 'Priority queue' : 'Today’s missions';
  const body = rows.length
    ? rows
        .map(
          (r) => `<div class="task-row">
            <button type="button" class="tick ${r.done ? 'checked' : ''}" data-action="complete" data-id="${moduleId}" data-rid="${r.id}" aria-label="${
              r.done ? 'Reopen' : 'Complete'
            } ${esc(getDisplayTitle(r))}">${r.done ? '✓' : ''}</button>
            <div>
              <div class="task-title ${r.done ? 'done' : ''}">${esc(getDisplayTitle(r))}</div>
              <div class="meta">${esc(r.values.Priority || 'Personal')} · ${
                r.values.Due === today() ? 'Today' : esc(r.values.Due || 'Any time')
              }</div>
            </div>
            <span class="xp">${r.done ? 'Filed' : '+60 XP'}</span>
          </div>`
        )
        .join('')
    : '<p class="muted">No open items. Define your next move.</p>';

  return panel(title, body, 'Execution', btn('+ Add', 'add', `data-id="${moduleId}"`));
}

function renderReadinessWidget(): string {
  const r = computeReadinessScore(store.db);
  return panel(
    'Daily readiness',
    `<div class="readiness">
      <div class="readiness-ring" style="--value:${r.score}"><b>${r.score}%</b></div>
      <div class="signal-list">
        <div class="signal"><span>Sleep</span>${progress(r.sleepPct)}<b>${r.sleepPct}%</b></div>
        <div class="signal"><span>Habits</span>${progress(r.habitsPct)}<b>${r.habitsPct}%</b></div>
        <div class="signal"><span>Energy</span>${progress(r.energyPct)}<b>${r.energyPct}%</b></div>
      </div>
    </div>`,
    'Composite telemetry'
  );
}

function renderCheckinWidget(): string {
  const c = store.db.checkins[today()] ?? { mood: 3, energy: 3, saved: false };
  const moodNames = ['', 'Low', 'Quiet', 'Steady', 'Good', 'Great'];
  return panel(
    'How are you arriving today?',
    `<div class="check-grid">
      <label>Mood <span id="moodValue">${moodNames[c.mood] ?? 'Steady'}</span>
        <input aria-label="Mood" id="mood" type="range" min="1" max="5" value="${c.mood}">
      </label>
      <label>Energy <span id="energyValue">${c.energy}/5</span>
        <input aria-label="Energy" id="energy" type="range" min="1" max="5" value="${c.energy}">
      </label>
    </div>
    ${btn(c.saved ? 'Update check-in' : 'Save check-in', 'checkin')}`,
    'Daily check-in'
  );
}

function renderHandlerWidget(): string {
  const mode = store.mode;
  const chat = store.db.chats[mode] ?? [];
  const ai = store.db.ai;
  const providerLabel =
    ai.provider === 'local'
      ? 'Local Intelligence Engine'
      : ai.apiKey || ai.provider === 'ollama'
        ? `BYOK · ${ai.provider.toUpperCase()}`
        : 'Local Engine (no API key set)';

  const defaultBrief: Record<string, string> = {
    chamber:
      'Let’s make room for what matters. Ask for a live priority brief, habit streak check, or type a savings calculation.',
    recovery:
      'There is space to slow down. Ask for a sleep check, travel atlas overview, or an off-screen reset idea.',
    capital:
      'Your numbers tell a live story. Ask for a budget review, overdue payments check, net worth, or “save 2400 in 6 months”.',
    ghost:
      'One target, one observable action. Ask for a focus sprint plan or a 5-minute minimum-day protocol.',
  };

  const chips =
    mode === 'capital'
      ? ['Budget review', 'Overdue bills', 'Net worth', 'Save 2400 in 6 months']
      : mode === 'ghost'
        ? ['Focus sprint', 'Minimum day']
        : mode === 'recovery'
          ? ['Sleep check', 'Travel atlas', 'Hobby idea']
          : ['Plan my day', 'Habit streaks', 'I feel overwhelmed'];

  return panel(
    'The Handler',
    `<div class="ai-mark">
      <div class="ai-mark-left">
        <span class="handler-orb">◈</span>
        <span class="meta">${esc(providerLabel)}</span>
      </div>
      ${btn('Configure AI', 'settings', 'data-tab="ai"')}
    </div>
    <div class="chat" id="chat" aria-live="polite">
      ${
        chat.length
          ? chat
              .slice(-6)
              .map(
                (msg) => `<div class="chat-msg ${msg.role}">
                  <span class="meta">${msg.role === 'user' ? esc(store.db.profile.name) : `Handler${msg.provider ? ` · ${esc(msg.provider)}` : ''}`}</span>
                  <p>${esc(msg.text)}</p>
                </div>`
              )
              .join('')
          : `<p class="handler-brief">${defaultBrief[mode]}</p>`
      }
    </div>
    <div class="prompt-chips">
      ${chips.map((c) => `<button type="button" data-action="prompt" data-text="${esc(c)}">${esc(c)}</button>`).join('')}
    </div>
    <form id="aiForm" class="handler-input">
      <input name="message" required maxlength="1500" aria-label="Message the Handler" placeholder="Ask your Handler…">
      <button type="submit" aria-label="Send message">↗</button>
    </form>`,
    `Intelligence / ${MODES[mode].name}`
  );
}

function renderModesWidget(): string {
  return panel(
    'Change the pace',
    `<div class="mode-deck">
      ${MODE_ORDER.map((m) => {
        const meta = MODES[m];
        const active = store.mode === m;
        const canEnter = store.canEnterMode(m);
        return `<button type="button" data-action="mode" data-mode="${m}" class="mode-tile ${active ? 'selected' : ''}">
          <span class="mode-emblem">${meta.icon}</span>
          <div>
            <b>${meta.name}</b>
            <p>${esc(meta.tag)}</p>
            <small>${active ? 'Current mode' : canEnter ? 'Enter mode' : `Clearance L${meta.level}`}</small>
          </div>
        </button>`;
      }).join('')}
    </div>`,
    'Four modes / One continuous journey'
  );
}

function renderCalendarWidget(): string {
  const rows = store
    .getRecords('calendar')
    .filter((r) => String(r.values.Date || '') >= today())
    .sort((a, b) =>
      `${a.values.Date || ''}${a.values.Time || ''}`.localeCompare(`${b.values.Date || ''}${b.values.Time || ''}`)
    )
    .slice(0, 3);

  const body = rows.length
    ? rows
        .map(
          (r) => `<div class="agenda-row">
            <b>${esc(r.values.Time || 'All day')}</b>
            <div>${esc(getDisplayTitle(r))}<small>${esc(r.values.Date)} · ${esc(r.values.Type)}</small></div>
          </div>`
        )
        .join('')
    : '<p class="muted">A clear schedule. Add something worth protecting.</p>';

  return panel('On the horizon', body, 'Calendar', btn('Open', 'nav', 'data-id="calendar"'));
}

function renderHabitWidget(moduleId: string): string {
  const rows = store.getRecords(moduleId).slice(0, 4);
  const body = rows.length
    ? rows
        .map((r) => {
          const checked = (r.checks ?? []).includes(today());
          return `<div class="habit-row">
            <span>${esc(getDisplayTitle(r))}</span>
            <button type="button" class="tick ${checked ? 'checked' : ''}" data-action="habit" data-id="${moduleId}" data-rid="${r.id}" aria-label="Toggle ${esc(getDisplayTitle(r))}">${
              checked ? '✓' : '+'
            }</button>
          </div>`;
        })
        .join('')
    : '<p class="muted">No habits tracked yet.</p>';
  return panel('Small actions. Lasting rhythm.', body, 'Daily habits', btn('Open', 'nav', `data-id="${moduleId}"`));
}

export function renderDashboard(): string {
  const mode = store.mode;
  const meta = MODES[mode];
  const modeModules = MODULE_LIST.filter((m) => m.m === mode);
  const totalDone = modeModules.reduce(
    (sum, mod) => sum + store.getRecords(mod.id).filter((r) => r.done).length,
    0
  );
  const financials = computeFinancials(store.getRecords('transactions'));
  const widgets = store.db.widgets[mode] ?? ['missions', 'handler', 'habits', 'agenda', 'checkin', 'modes'];

  const dateLine = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const asideTitle =
    mode === 'ghost'
      ? esc(store.db.challenge?.target || 'Define your big target')
      : mode === 'recovery'
        ? 'Make today a little lighter'
        : mode === 'capital'
          ? 'Know where this month stands'
          : 'Make space for your priorities';

  let html = `<section class="command-hero">
    <div class="hero-copy">
      <div class="eyebrow">${esc(dateLine)} / ${esc(store.db.profile.name.toUpperCase())}</div>
      <h1 class="hero-title">${meta.heroTitle}</h1>
      <p>${esc(meta.heroDesc)}</p>
    </div>
    <div class="hero-aside">
      <div class="panel-kicker">${mode === 'ghost' ? 'Active transformation' : 'Next move'}</div>
      <div class="directive-title">${asideTitle}</div>
      <div class="button-row">
        ${
          mode === 'ghost'
            ? btn('Build the plan', 'nav', 'data-id="challenge"', true)
            : btn('+ Quick add', 'quick', '', true)
        }
        ${btn('Widgets', 'widgets')}
        ${btn('Settings', 'settings')}
      </div>
    </div>
  </section>`;

  if (mode === 'capital') {
    html += strip([
      ['Monthly income', moneyText(financials.income), 'Recorded this month'],
      ['Money spent', moneyText(financials.spent), 'Recorded expenses'],
      ['Money saved', moneyText(financials.saved), 'Savings transfers'],
      ['Available cash', moneyText(financials.available), 'After expenses & savings'],
    ]);
  } else {
    const habitChecksToday = modeModules
      .flatMap((m) => store.getRecords(m.id))
      .filter((r) => (r.checks ?? []).includes(today())).length;

    html += strip([
      ['Clearance', `Level ${store.level}`, `${300 - (store.db.xp % 300)} XP to next level`],
      ['Missions completed', totalDone, 'In this mode'],
      [
        mode === 'ghost' ? 'Challenge day' : 'Daily energy',
        mode === 'ghost' ? challengeDayText() : `${store.db.checkins[today()]?.energy ?? '—'}/5`,
        mode === 'ghost' ? 'Transformation arc' : 'Latest check-in',
      ],
      ['Habit check-ins', habitChecksToday, 'Completed today'],
    ]);
  }

  const primaryTaskId = mode === 'chamber' ? 'tasks' : mode === 'recovery' ? 'rmissions' : 'gmissions';
  const cards: string[] = [];

  if (widgets.includes('missions')) {
    cards.push(
      mode === 'capital'
        ? panel(
            '6-Month cashflow',
            cashflowChart(computeMonthlyCashflow(store.getRecords('transactions'), 6)),
            'Trend',
            btn('Ledger', 'nav', 'data-id="transactions"')
          )
        : renderTasksWidget(primaryTaskId)
    );
  }

  if (widgets.includes('handler')) {
    cards.push(renderHandlerWidget());
  }

  if (widgets.includes('habits')) {
    if (mode === 'capital') {
      cards.push(
        panel('Monthly budget watch', renderBudgetBlock(), 'Resource control', btn('Manage', 'nav', 'data-id="budgets"'))
      );
    } else if (mode === 'ghost') {
      cards.push(renderFocusWidget());
    } else {
      cards.push(renderHabitWidget(mode === 'recovery' ? 'selfcare' : 'habits'));
    }
  }

  if (widgets.includes('agenda')) {
    if (mode === 'chamber') {
      cards.push(renderCalendarWidget());
    } else if (mode === 'recovery') {
      const latestSleep = store.getRecords('sleep').at(-1);
      cards.push(
        panel(
          'Tonight’s runway',
          `<div class="runway">
            <span class="directive-time">${esc(latestSleep?.values.Bedtime || '22:30')}</span>
            <p class="muted">${esc(latestSleep?.values.Routine || 'Choose your own calm wind-down routine.')}</p>
          </div>
          <div class="button-row">${btn('Log sleep', 'add', 'data-id="sleep"')}${btn('Open travel atlas', 'nav', 'data-id="vacation"')}</div>`,
          'Sleep & exploration'
        )
      );
    } else if (mode === 'capital') {
      const upcoming = computeUpcomingPayments(store.db.records).slice(0, 4);
      cards.push(
        panel(
          'Payments on the horizon',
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
            : '<p class="muted">No upcoming payments scheduled.</p>',
          'Payment calendar',
          btn('Open', 'nav', 'data-id="payments"')
        )
      );
    } else {
      cards.push(
        panel(
          'Focus isolation active',
          `<p class="muted">Cross-mode alerts and non-Ghost command search are silenced while Ghost is active.</p>
          <div class="button-row">
            ${btn('Focus guard', 'nav', 'data-id="blocking"')}
            ${btn('Minimum day', 'nav', 'data-id="minimum"')}
          </div>`,
          'Ghost protocol'
        )
      );
    }
  }

  if (widgets.includes('checkin')) {
    cards.push(mode === 'chamber' ? renderReadinessWidget() : renderCheckinWidget());
  }

  if (widgets.includes('modes')) {
    if (mode === 'chamber') {
      cards.push(renderCheckinWidget());
    }
    cards.push(
      mode === 'ghost'
        ? panel(
            'Return on your terms',
            `<p class="muted">Your Chamber, Recovery, and Capital records stay safely preserved in IndexedDB while you focus.</p>
            <div class="button-row">${btn('Transition plan', 'nav', 'data-id="transition"')}${btn('Return to Chamber', 'mode', 'data-mode="chamber"')}</div>`,
            'Continuity'
          )
        : renderModesWidget()
    );
  }

  const leftCol = cards.filter((_, i) => i % 2 === 0).join('');
  const rightCol = cards.filter((_, i) => i % 2 === 1).join('');

  html += `<div class="layout"><div class="stack">${leftCol}</div><div class="stack">${rightCol}</div></div>`;
  return html;
}

export function renderClearanceView(): string {
  const lvl = store.level;
  const rank = getRankTitle(lvl);
  const xp = store.db.xp;
  const strict = store.db.profile.strictClearance;

  return (
    pageHeader(
      'Clearance & progression.',
      'Earn +60 XP for every unique task, habit check-in, focus sprint, or Academy lesson. Every 300 XP raises your clearance tier.'
    ) +
    panel(
      esc(store.db.profile.name),
      `<div class="clearance-summary">
        <span class="clearance-level">${String(lvl).padStart(2, '0')}</span>
        <div>
          <div class="eyebrow">Current standing</div>
          <h2>${esc(rank)}</h2>
          <p class="muted">${xp.toLocaleString()} XP · ${300 - (xp % 300)} XP until Level ${lvl + 1}</p>
          ${progress((xp % 300) / 3)}
        </div>
      </div>`
    ) +
    `<div class="clearance-grid">
      ${MODE_ORDER.map((m) => {
        const meta = MODES[m];
        const reached = store.isClearanceReached(m);
        return `<article class="clearance-card ${store.mode === m ? 'selected' : ''}">
          <span class="mode-emblem">${meta.icon}</span>
          <div class="panel-kicker">Tier ${String(meta.level).padStart(2, '0')}</div>
          <h2>${meta.name}</h2>
          <p>${esc(meta.tag)}</p>
          ${progress((lvl / meta.level) * 100)}
          <div class="button-row">
            <span class="badge">${
              reached
                ? 'Clearance earned'
                : strict
                  ? `${meta.level - lvl} levels away`
                  : 'Explorer access open'
            }</span>
            ${btn(
              store.mode === m ? 'Active mode' : 'Enter mode',
              'mode',
              `data-mode="${m}"`,
              store.mode !== m
            )}
          </div>
        </article>`;
      }).join('')}
    </div>` +
    panel(
      'Progression mode',
      `<p class="muted">By default, all four modes are open in <strong>Explorer Access</strong> so you can evaluate the entire workspace immediately. Enable <strong>Strict Clearance Mode</strong> if you prefer earning XP to gate higher modes.</p>
      <div class="button-row">
        ${btn(
          strict ? 'Disable strict gating (Explorer Access)' : 'Enable strict XP gating',
          'toggle-strict',
          '',
          !strict
        )}
      </div>`,
      'Workspace rule'
    )
  );
}
