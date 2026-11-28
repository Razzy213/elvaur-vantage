import type { FieldDef, FieldType, ModeId, ModuleDef, ModuleKind, RecordItem } from '../types';
import { dateShift, monthShift, today, uid } from '../core/utils';

export interface ModuleSeedSpec {
  values: Record<string, string | number | undefined>;
  done?: boolean;
  checks?: string[];
  completedAt?: string;
}

interface ModuleSpec {
  m: ModeId;
  id: string;
  title: string;
  shortTitle: string;
  group: string;
  kind: ModuleKind;
  desc: string;
  fields: string;
  sensitive?: boolean;
  seeds?: () => ModuleSeedSpec[];
}

function parseFields(raw: string): FieldDef[] {
  return raw
    .split('|')
    .filter(Boolean)
    .map((entry) => {
      const [label, type = 'text', opts = ''] = entry.split('~');
      return {
        label,
        type: type as FieldType,
        opts: opts.split(';').filter(Boolean),
      };
    });
}

const SPECS: ModuleSpec[] = [
  // ======================== CHAMBER (8) ========================
  {
    m: 'chamber',
    id: 'tasks',
    title: 'To-do & priorities',
    shortTitle: 'To-do & priorities',
    group: 'Plan',
    kind: 'check',
    desc: 'Choose the next useful action and keep execution focused.',
    fields: 'Task|Priority~select~High;Medium;Low|Due~date|Notes~textarea',
    seeds: () => [
      { values: { Task: 'Finalize quarterly architecture & roadmap', Priority: 'High', Due: today(), Notes: 'Review open milestones, bundle performance, and next sprint goals.' } },
      { values: { Task: 'Organize encrypted vault & monthly receipts', Priority: 'High', Due: today(), Notes: 'Import bank CSV statement and verify category budgets.' } },
      { values: { Task: 'Review quarterly budget allocations', Priority: 'Medium', Due: dateShift(1) } },
      { values: { Task: 'Clear desk and reset tomorrow’s workspace', Priority: 'Low', Due: today() }, done: true, completedAt: today() },
    ],
  },
  {
    m: 'chamber',
    id: 'calendar',
    title: 'Calendar & reminders',
    shortTitle: 'Calendar & reminders',
    group: 'Plan',
    kind: 'calendar',
    desc: 'Events, appointments, and reminders in one schedule with native browser alerts.',
    fields: 'Event|Date~date|Time~time|Type~select~Appointment;Event;Reminder|Remind minutes before~number|Notes~textarea',
    seeds: () => [
      { values: { Event: 'Quarterly architecture review', Date: today(), Time: '16:00', Type: 'Appointment', 'Remind minutes before': 15, Notes: 'Review priorities and weekly pacing.' } },
      { values: { Event: 'Evening decompression walk', Date: today(), Time: '18:30', Type: 'Reminder', 'Remind minutes before': 10 } },
      { values: { Event: 'Weekly planning session', Date: dateShift(2), Time: '10:00', Type: 'Event', 'Remind minutes before': 30 } },
    ],
  },
  {
    m: 'chamber',
    id: 'projects',
    title: 'Projects & deadlines',
    shortTitle: 'Projects',
    group: 'Plan',
    kind: 'progress',
    desc: 'Break larger objectives into visible stages across a three-column board.',
    fields: 'Project|Deadline~date|Progress %~number|Next action|Notes~textarea',
    seeds: () => [
      { values: { Project: 'Elvaur Vantage v4 Release', Deadline: dateShift(14), 'Progress %': 72, 'Next action': 'Finalize PWA offline caching & encrypted vault tests', Notes: 'Zero-framework TypeScript showcase.' } },
      { values: { Project: 'Personal Systems Playbook', Deadline: dateShift(45), 'Progress %': 0, 'Next action': 'Draft chapter outline on deep work protocols' } },
      { values: { Project: 'Home Desk Ergonomics Upgrade', Deadline: dateShift(-5), 'Progress %': 100, 'Next action': 'Complete' }, done: true, completedAt: dateShift(-5) },
    ],
  },
  {
    m: 'chamber',
    id: 'habits',
    title: 'Habit tracker',
    shortTitle: 'Habit tracker',
    group: 'Daily',
    kind: 'habit',
    desc: 'Build a steady rhythm, one daily check-in and streak at a time.',
    fields: 'Habit|Frequency~select~Daily;Weekdays;Weekly|Notes~textarea',
    seeds: () => [
      { values: { Habit: 'Deep work block (45 min)', Frequency: 'Daily' }, checks: [dateShift(-4), dateShift(-3), dateShift(-2), dateShift(-1), today()] },
      { values: { Habit: 'Read 15 pages', Frequency: 'Daily' }, checks: [dateShift(-3), dateShift(-2), dateShift(-1)] },
      { values: { Habit: 'Move for 25 minutes', Frequency: 'Daily' }, checks: [dateShift(-2), dateShift(-1), today()] },
      { values: { Habit: 'Plan tomorrow’s top 3', Frequency: 'Weekdays' }, checks: [dateShift(-1)] },
    ],
  },
  {
    m: 'chamber',
    id: 'notes',
    title: 'Quick notes & ideas',
    shortTitle: 'Notes & ideas',
    group: 'Reflect',
    kind: 'notes',
    desc: 'Capture thoughts instantly and surface them via ⌘K Command Palette.',
    fields: 'Title|Type~select~Note;Idea|Notes~textarea',
    seeds: () => [
      { values: { Title: 'A quieter morning protocol', Type: 'Idea', Notes: 'Leave the phone outside the bedroom, open Chamber, and pick one priority before checking messages.' } },
      { values: { Title: 'Local-first privacy thesis', Type: 'Note', Notes: 'IndexedDB + Web Crypto AES-256-GCM gives users full data sovereignty with zero server latency.' } },
    ],
  },
  {
    m: 'chamber',
    id: 'journal',
    title: 'Personal journal',
    shortTitle: 'Personal journal',
    group: 'Reflect',
    kind: 'notes',
    desc: 'A calm writing surface with automatic draft preservation in IndexedDB.',
    fields: 'Title|Date~date|Reflection~textarea',
    seeds: () => [
      { values: { Title: 'Clarity over velocity', Date: today(), Reflection: 'Focusing on fewer, higher-leverage deliverables produced twice the progress with half the mental friction.' } },
    ],
  },
  {
    m: 'chamber',
    id: 'screen',
    title: 'Screen-time overview',
    shortTitle: 'Screen time',
    group: 'Daily',
    kind: 'number',
    desc: 'Manually log app usage to contrast intentional vs. unintentional screen time.',
    fields: 'App|Date~date|Minutes~number|Intent~select~Useful;Unintentional|Notes~textarea',
    seeds: () => [
      { values: { App: 'Code & Documentation', Date: today(), Minutes: 95, Intent: 'Useful' } },
      { values: { App: 'Reading', Date: today(), Minutes: 35, Intent: 'Useful' } },
      { values: { App: 'Social Feeds', Date: today(), Minutes: 28, Intent: 'Unintentional' } },
      { values: { App: 'Reading', Date: dateShift(-1), Minutes: 40, Intent: 'Useful' } },
      { values: { App: 'Social Feeds', Date: dateShift(-1), Minutes: 45, Intent: 'Unintentional' } },
    ],
  },
  {
    m: 'chamber',
    id: 'review',
    title: 'Weekly progress summary',
    shortTitle: 'Weekly review',
    group: 'Reflect',
    kind: 'review',
    desc: 'Synthesize weekly completions, habits, and strategic adjustments.',
    fields: 'Week of~date|Wins~textarea|Lessons~textarea|Next week~textarea',
  },

  // ======================== RECOVERY (16) ========================
  {
    m: 'recovery',
    id: 'rmissions',
    title: 'Recovery missions',
    shortTitle: 'Missions',
    group: 'Restore',
    kind: 'check',
    desc: 'Keep the next step small, deliberate, and restorative.',
    fields: 'Mission|Priority~select~Gentle;Essential|Due~date|Notes~textarea',
    seeds: () => [
      { values: { Mission: 'Take a 20-minute walk without headphones', Priority: 'Gentle', Due: today() } },
      { values: { Mission: 'Dim screens 45 minutes before bed', Priority: 'Essential', Due: today() } },
    ],
  },
  {
    m: 'recovery',
    id: 'vacation',
    title: 'Vacation & world atlas',
    shortTitle: 'World travel atlas',
    group: 'Explore',
    kind: 'places',
    desc: 'Pin places directly on the interactive Natural Earth map and organize trips by stage.',
    fields: 'Place|Status~select~Wishlist;Planned;Visited|Country|Latitude~latitude|Longitude~longitude|Start~date|End~date|Budget~number|Notes~textarea',
    seeds: () => [
      { values: { Place: 'Lisbon Coast', Status: 'Visited', Country: 'Portugal', Latitude: 38.722, Longitude: -9.139, Start: dateShift(-90), End: dateShift(-83), Budget: 950, Notes: 'Golden-hour tram rides, slow coffee mornings, ocean cliffs.' } },
      { values: { Place: 'Kyoto & Arashiyama', Status: 'Planned', Country: 'Japan', Latitude: 35.012, Longitude: 135.768, Start: dateShift(65), End: dateShift(77), Budget: 2600, Notes: 'Early temple walks, tea houses, unhurried rail travel.' } },
      { values: { Place: 'Reykjavik & South Ring', Status: 'Wishlist', Country: 'Iceland', Latitude: 64.147, Longitude: -21.943, Budget: 1900, Notes: 'Thermal lagoons, dramatic coastline, northern lights.' } },
    ],
  },
  {
    m: 'recovery',
    id: 'rfood',
    title: 'Food tracker',
    shortTitle: 'Food tracker',
    group: 'Restore',
    kind: 'number',
    desc: 'A simple, non-prescriptive meal and protein log.',
    fields: 'Meal|Date~date|Calories~number|Protein g~number|Notes~textarea',
    seeds: () => [
      { values: { Meal: 'Oats, berries & almonds', Date: today(), Calories: 460, 'Protein g': 18 } },
      { values: { Meal: 'Roasted salmon & quinoa bowl', Date: today(), Calories: 640, 'Protein g': 42 } },
    ],
  },
  {
    m: 'recovery',
    id: 'rweight',
    title: 'Weight tracker',
    shortTitle: 'Weight tracker',
    group: 'Restore',
    kind: 'weight',
    desc: 'Record measurements and inspect multi-week trends.',
    fields: 'Date~date|Weight kg~number|Notes~textarea',
    seeds: () => [
      { values: { Date: dateShift(-14), 'Weight kg': 75.4 } },
      { values: { Date: dateShift(-7), 'Weight kg': 75.1 } },
      { values: { Date: today(), 'Weight kg': 74.8 } },
    ],
  },
  {
    m: 'recovery',
    id: 'rtargets',
    title: 'Weekly targets',
    shortTitle: 'Weekly targets',
    group: 'Restore',
    kind: 'progress',
    desc: 'Define gentle, measurable weekly recovery targets.',
    fields: 'Target|Deadline~date|Current~number|Goal~number|Unit|Notes~textarea',
    seeds: () => [
      { values: { Target: 'Outdoor walking minutes', Deadline: dateShift(4), Current: 115, Goal: 180, Unit: 'min' } },
    ],
  },
  {
    m: 'recovery',
    id: 'sleep',
    title: 'Sleep & bedtime routine',
    shortTitle: 'Sleep & bedtime',
    group: 'Restore',
    kind: 'sleep',
    desc: 'Log sleep duration and refine a repeatable evening runway.',
    fields: 'Date~date|Hours slept~number|Bedtime~time|Wake time~time|Routine~textarea',
    seeds: () => [
      { values: { Date: dateShift(-3), 'Hours slept': 7.2, Bedtime: '23:00', 'Wake time': '06:15', Routine: 'Dim lights · herbal tea · 15 min reading' } },
      { values: { Date: dateShift(-2), 'Hours slept': 7.8, Bedtime: '22:30', 'Wake time': '06:20', Routine: 'Dim lights · prepare tomorrow · read' } },
      { values: { Date: dateShift(-1), 'Hours slept': 7.5, Bedtime: '22:40', 'Wake time': '06:10', Routine: 'Dim lights · stretch · read' } },
      { values: { Date: today(), 'Hours slept': 8.0, Bedtime: '22:30', 'Wake time': '06:30', Routine: 'Dim lights · prepare tomorrow · read' } },
    ],
  },
  {
    m: 'recovery',
    id: 'rest',
    title: 'Rest-day planning',
    shortTitle: 'Rest-day planner',
    group: 'Restore',
    kind: 'check',
    desc: 'Design a lighter day intentionally by choosing what to keep and postpone.',
    fields: 'Plan|Date~date|Keep~textarea|Postpone~textarea',
  },
  {
    m: 'recovery',
    id: 'breathing',
    title: 'Breathing & relaxation',
    shortTitle: 'Breathing studio',
    group: 'Restore',
    kind: 'breathing',
    desc: 'Guided paced breathing orb with automatic duration logging.',
    fields: 'Session|Date~date|Minutes~number|Notes~textarea',
  },
  {
    m: 'recovery',
    id: 'gratitude',
    title: 'Gratitude journal',
    shortTitle: 'Gratitude journal',
    group: 'Reflect',
    kind: 'notes',
    desc: 'Notice moments and details worth appreciating today.',
    fields: 'Title|Date~date|Gratitude~textarea',
  },
  {
    m: 'recovery',
    id: 'hobbies',
    title: 'Hobby discovery',
    shortTitle: 'Hobby discovery',
    group: 'Explore',
    kind: 'hobby',
    desc: 'Browse tactile off-screen ideas and track activities you enjoy.',
    fields: 'Activity|Status~select~Curious;Trying;Love it|Next date~date|Notes~textarea',
  },
  {
    m: 'recovery',
    id: 'selfcare',
    title: 'Self-care checklist',
    shortTitle: 'Self-care checklist',
    group: 'Restore',
    kind: 'habit',
    desc: 'Small daily actions that sustain energy and calm.',
    fields: 'Habit|Frequency~select~Daily;Weekly|Notes~textarea',
    seeds: () => [
      { values: { Habit: 'Take an unhurried lunch away from screens', Frequency: 'Daily' }, checks: [today()] },
      { values: { Habit: 'Get natural daylight before noon', Frequency: 'Daily' }, checks: [dateShift(-1), today()] },
    ],
  },
  {
    m: 'recovery',
    id: 'outdoor',
    title: 'Outdoor time & walks',
    shortTitle: 'Outdoor time',
    group: 'Explore',
    kind: 'number',
    desc: 'Log time outdoors and set walking reminders.',
    fields: 'Activity|Date~date|Minutes~number|Reminder time~time|Notes~textarea',
    seeds: () => [
      { values: { Activity: 'Park loop walk', Date: dateShift(-1), Minutes: 35 } },
      { values: { Activity: 'Morning sunlight stroll', Date: today(), Minutes: 25 } },
    ],
  },
  {
    m: 'recovery',
    id: 'memories',
    title: 'Private photo memories',
    shortTitle: 'Photo memories',
    group: 'Reflect',
    kind: 'files',
    sensitive: true,
    desc: 'Stored locally in IndexedDB with optional AES-256-GCM encryption via your Vault passphrase.',
    fields: 'Title|Date~date|Caption~textarea|Photo~file',
  },
  {
    m: 'recovery',
    id: 'social',
    title: 'Social recharge',
    shortTitle: 'Social recharge',
    group: 'Explore',
    kind: 'calendar',
    desc: 'Protect time alone and meaningful time with people you care about.',
    fields: 'Event|Date~date|Time~time|Company~select~Time alone;Loved ones|Notes~textarea',
  },
  {
    m: 'recovery',
    id: 'better',
    title: 'Things that help',
    shortTitle: 'Things that help',
    group: 'Reflect',
    kind: 'notes',
    desc: 'Keep your personal playbook of reliable resets close at hand.',
    fields: 'Title|When it helps|Notes~textarea',
    seeds: () => [
      { values: { Title: 'A walk without headphones', 'When it helps': 'After a noisy afternoon', Notes: 'Take the familiar route with zero goals.' } },
    ],
  },
  {
    m: 'recovery',
    id: 'return',
    title: 'Return to routine',
    shortTitle: 'Return to routine',
    group: 'Restore',
    kind: 'check',
    desc: 'Reintroduce commitments gradually at a sustainable effort level.',
    fields: 'Step|Date~date|Effort~select~Minimum;Light;Normal|Notes~textarea',
  },

  // ======================== CAPITAL (21) ========================
  {
    m: 'capital',
    id: 'transactions',
    title: 'Money flow',
    shortTitle: 'Money flow',
    group: 'Money',
    kind: 'transactions',
    desc: 'Track income, spending, and savings transfers with a 6-month cashflow timeline.',
    fields: 'Description|Type~select~Expense;Income;Saving|Amount~number|Date~date|Category~select~Home;Food;Transport;Shopping;Subscription;Salary;Business;Other|Account~select~Personal;Business;Household|Notes~textarea',
    seeds: () => {
      const m0 = today();
      const m1 = `${monthShift(-1)}-14`;
      const m2 = `${monthShift(-2)}-14`;
      const m3 = `${monthShift(-3)}-14`;
      const m4 = `${monthShift(-4)}-14`;
      const m5 = `${monthShift(-5)}-14`;
      return [
        { values: { Description: 'Monthly salary', Type: 'Income', Amount: 3600, Date: m0, Category: 'Salary', Account: 'Personal' } },
        { values: { Description: 'Client design sprint', Type: 'Income', Amount: 950, Date: m0, Category: 'Business', Account: 'Business' } },
        { values: { Description: 'Apartment & utilities', Type: 'Expense', Amount: 1120, Date: m0, Category: 'Home', Account: 'Personal' } },
        { values: { Description: 'Groceries & markets', Type: 'Expense', Amount: 310, Date: m0, Category: 'Food', Account: 'Personal' } },
        { values: { Description: 'Transit pass', Type: 'Expense', Amount: 58, Date: m0, Category: 'Transport', Account: 'Personal' } },
        { values: { Description: 'Emergency reserve transfer', Type: 'Saving', Amount: 750, Date: m0, Category: 'Other', Account: 'Personal' } },
        // Previous months for rich 6-month cashflow chart
        { values: { Description: 'Monthly salary', Type: 'Income', Amount: 3600, Date: m1, Category: 'Salary', Account: 'Personal' } },
        { values: { Description: 'Living expenses', Type: 'Expense', Amount: 1680, Date: m1, Category: 'Home', Account: 'Personal' } },
        { values: { Description: 'Index & reserve transfer', Type: 'Saving', Amount: 650, Date: m1, Category: 'Other', Account: 'Personal' } },
        { values: { Description: 'Salary + freelance', Type: 'Income', Amount: 4100, Date: m2, Category: 'Salary', Account: 'Personal' } },
        { values: { Description: 'Living & travel', Type: 'Expense', Amount: 1940, Date: m2, Category: 'Home', Account: 'Personal' } },
        { values: { Description: 'Reserve transfer', Type: 'Saving', Amount: 800, Date: m2, Category: 'Other', Account: 'Personal' } },
        { values: { Description: 'Monthly salary', Type: 'Income', Amount: 3450, Date: m3, Category: 'Salary', Account: 'Personal' } },
        { values: { Description: 'Monthly expenses', Type: 'Expense', Amount: 1720, Date: m3, Category: 'Home', Account: 'Personal' } },
        { values: { Description: 'Reserve transfer', Type: 'Saving', Amount: 550, Date: m3, Category: 'Other', Account: 'Personal' } },
        { values: { Description: 'Monthly salary', Type: 'Income', Amount: 3450, Date: m4, Category: 'Salary', Account: 'Personal' } },
        { values: { Description: 'Monthly expenses', Type: 'Expense', Amount: 1850, Date: m4, Category: 'Home', Account: 'Personal' } },
        { values: { Description: 'Reserve transfer', Type: 'Saving', Amount: 500, Date: m4, Category: 'Other', Account: 'Personal' } },
        { values: { Description: 'Monthly salary', Type: 'Income', Amount: 3400, Date: m5, Category: 'Salary', Account: 'Personal' } },
        { values: { Description: 'Monthly expenses', Type: 'Expense', Amount: 1790, Date: m5, Category: 'Home', Account: 'Personal' } },
        { values: { Description: 'Reserve transfer', Type: 'Saving', Amount: 520, Date: m5, Category: 'Other', Account: 'Personal' } },
      ];
    },
  },
  {
    m: 'capital',
    id: 'budgets',
    title: 'Budgets & overspend alerts',
    shortTitle: 'Budgets & alerts',
    group: 'Money',
    kind: 'budget',
    desc: 'Set monthly category caps per account; alerts calculate automatically from Money flow.',
    fields: 'Category~select~Home;Food;Transport;Shopping;Subscription;Other|Monthly limit~number|Account~select~Personal;Business;Household|Household members|Notes~textarea',
    seeds: () => [
      { values: { Category: 'Food', 'Monthly limit': 350, Account: 'Personal' } },
      { values: { Category: 'Home', 'Monthly limit': 1100, Account: 'Personal' } },
      { values: { Category: 'Transport', 'Monthly limit': 100, Account: 'Personal' } },
    ],
  },
  {
    m: 'capital',
    id: 'networth',
    title: 'Net worth',
    shortTitle: 'Net worth',
    group: 'Money',
    kind: 'networth',
    desc: 'Track assets against liabilities for a live balance-sheet snapshot.',
    fields: 'Name|Type~select~Asset;Liability|Value~number|Account~select~Personal;Business|Notes~textarea',
    seeds: () => [
      { values: { Name: 'Liquid cash reserve', Type: 'Asset', Value: 9400, Account: 'Personal' } },
      { values: { Name: 'Global ETF portfolio', Type: 'Asset', Value: 14800, Account: 'Personal' } },
      { values: { Name: 'Education loan', Type: 'Liability', Value: 2200, Account: 'Personal' } },
    ],
  },
  {
    m: 'capital',
    id: 'bills',
    title: 'Bills & subscriptions',
    shortTitle: 'Bills & subscriptions',
    group: 'Money',
    kind: 'bills',
    desc: 'Monitor recurring renewals and detect subscription price hikes.',
    fields: 'Bill|Amount~number|Due~date|Frequency~select~Monthly;Yearly;One-time|Account~select~Personal;Business;Household|Previous price~number|Notes~textarea',
    seeds: () => [
      { values: { Bill: 'Cloud & domain infrastructure', Amount: 24, Due: dateShift(3), Frequency: 'Monthly', Account: 'Business', 'Previous price': 19 } },
      { values: { Bill: 'Fiber internet', Amount: 42, Due: dateShift(8), Frequency: 'Monthly', Account: 'Personal', 'Previous price': 42 } },
    ],
  },
  {
    m: 'capital',
    id: 'savings',
    title: 'Savings & goals',
    shortTitle: 'Savings & goals',
    group: 'Goals',
    kind: 'progress',
    desc: 'Assign each reserve target a clear finish line and deadline.',
    fields: 'Target|Current~number|Goal~number|Deadline~date|Unit|Notes~textarea',
    seeds: () => [
      { values: { Target: '6-Month Emergency Reserve', Current: 9400, Goal: 12000, Deadline: dateShift(180), Unit: 'EUR' } },
      { values: { Target: 'Kyoto Travel Fund', Current: 1650, Goal: 2600, Deadline: dateShift(65), Unit: 'EUR' } },
    ],
  },
  {
    m: 'capital',
    id: 'ctargets',
    title: 'Capital targets',
    shortTitle: 'Targets',
    group: 'Goals',
    kind: 'progress',
    desc: 'Define measurable financial milestones beyond savings.',
    fields: 'Target|Current~number|Goal~number|Unit|Deadline~date|Notes~textarea',
  },
  {
    m: 'capital',
    id: 'business',
    title: 'Business management & income',
    shortTitle: 'Business board',
    group: 'Business',
    kind: 'progress',
    desc: 'Track client engagements, expected revenue, and delivery stages.',
    fields: 'Project|Client|Expected income~number|Received~number|Deadline~date|Progress %~number|Notes~textarea',
    seeds: () => [
      { values: { Project: 'Design System Audit', Client: 'Nordic Studio', 'Expected income': 2400, Received: 1200, Deadline: dateShift(20), 'Progress %': 55 } },
    ],
  },
  {
    m: 'capital',
    id: 'psychology',
    title: 'Money psychology',
    shortTitle: 'Money psychology',
    group: 'Learn',
    kind: 'notes',
    desc: 'Reflect on spending triggers, emotions, and deliberate alternatives.',
    fields: 'Title|Trigger|Feeling|Alternative action|Reflection~textarea',
  },
  {
    m: 'capital',
    id: 'learning',
    title: 'Money academy',
    shortTitle: 'Money academy',
    group: 'Learn',
    kind: 'learn',
    desc: 'Ten concise personal-finance lessons with interactive knowledge checks.',
    fields: 'Title|Notes~textarea',
  },
  {
    m: 'capital',
    id: 'debt',
    title: 'Debt repayment',
    shortTitle: 'Debt repayment',
    group: 'Goals',
    kind: 'debt',
    desc: 'Calculate APR-adjusted payoff timelines and log repayments directly.',
    fields: 'Debt|Balance~number|Monthly payment~number|APR %~number|Due~date|Notes~textarea',
    seeds: () => [
      { values: { Debt: 'Education loan', Balance: 2200, 'Monthly payment': 250, 'APR %': 3.5, Due: dateShift(12) } },
    ],
  },
  {
    m: 'capital',
    id: 'emergency',
    title: 'Emergency fund calculator',
    shortTitle: 'Emergency fund',
    group: 'Goals',
    kind: 'calculator',
    desc: 'Size your liquid runway based on essential monthly living costs.',
    fields: 'Title|Notes~textarea',
  },
  {
    m: 'capital',
    id: 'receipts',
    title: 'Receipt archive',
    shortTitle: 'Receipts',
    group: 'Money',
    kind: 'files',
    desc: 'Store high-resolution receipt images or PDFs directly in IndexedDB.',
    fields: 'Title|Date~date|Amount~number|Account~select~Personal;Business;Household|Receipt~file|Notes~textarea',
  },
  {
    m: 'capital',
    id: 'payments',
    title: 'Upcoming payment calendar',
    shortTitle: 'Payment calendar',
    group: 'Money',
    kind: 'payments',
    desc: 'Unified timeline aggregating bills, debt payments, annual expenses, and open invoices.',
    fields: 'Payment|Date~date|Amount~number|Notes~textarea',
  },
  {
    m: 'capital',
    id: 'annual',
    title: 'Annual expense planning',
    shortTitle: 'Annual planning',
    group: 'Money',
    kind: 'number',
    desc: 'Amortize yearly bills into a clear monthly sinking-fund target.',
    fields: 'Expense|Amount~number|Due~date|Account~select~Personal;Business;Household|Notes~textarea',
    seeds: () => [
      { values: { Expense: 'Annual insurance & liability', Amount: 480, Due: dateShift(120), Account: 'Personal' } },
    ],
  },
  {
    m: 'capital',
    id: 'wishlist',
    title: 'Purchase wishlist & cooling-off',
    shortTitle: 'Purchase wishlist',
    group: 'Money',
    kind: 'wishlist',
    desc: 'Enforce a deliberate cooling-off countdown before optional purchases.',
    fields: 'Item|Price~number|Added~date|Wait days~number|Reason~textarea',
    seeds: () => [
      { values: { Item: 'Mechanical split keyboard', Price: 290, Added: dateShift(-10), 'Wait days': 14, Reason: 'Improves wrist ergonomics for long coding blocks.' } },
    ],
  },
  {
    m: 'capital',
    id: 'refunds',
    title: 'Refunds & reimbursements',
    shortTitle: 'Refunds',
    group: 'Money',
    kind: 'check',
    desc: 'Track pending refunds and expense reimbursements until received.',
    fields: 'Claim|Amount~number|Due~date|From|Notes~textarea',
  },
  {
    m: 'capital',
    id: 'prices',
    title: 'Recurring price history',
    shortTitle: 'Price history',
    group: 'Money',
    kind: 'price',
    desc: 'Compare repeat purchases over time to spot inflation creep.',
    fields: 'Item|Date~date|Price~number|Store|Notes~textarea',
  },
  {
    m: 'capital',
    id: 'invoices',
    title: 'Invoices & print sheets',
    shortTitle: 'Invoices',
    group: 'Business',
    kind: 'invoice',
    desc: 'Generate clean printable PDF invoices and track overdue balances.',
    fields: 'Invoice number|From / business|Client|Description|Amount~number|Issued~date|Due~date|Notes / payment details~textarea',
    seeds: () => [
      { values: { 'Invoice number': 'INV-2026-041', 'From / business': 'Elvaur Studio', Client: 'Nordic Studio GmbH', Description: 'Phase 1 Architecture & UI System', Amount: 1200, Issued: dateShift(-10), Due: dateShift(5), 'Notes / payment details': 'IBAN: DE89 3704 0044 0532 0130 00 · Net 15' } },
    ],
  },
  {
    m: 'capital',
    id: 'vault',
    title: 'Encrypted document vault',
    shortTitle: 'Encrypted vault',
    group: 'Business',
    kind: 'files',
    sensitive: true,
    desc: 'Client-side AES-256-GCM encrypted document storage powered by the Web Crypto API & IndexedDB.',
    fields: 'Title|Type~select~Statement;Contract;Tax;Identity;Other|Document~file|Notes~textarea',
  },
  {
    m: 'capital',
    id: 'creview',
    title: 'Monthly financial review',
    shortTitle: 'Monthly review',
    group: 'Money',
    kind: 'review',
    desc: 'Audit monthly cashflow, savings rate, and next month’s capital allocation.',
    fields: 'Month~month|Wins~textarea|Changes~textarea|Next month~textarea',
  },
  {
    m: 'capital',
    id: 'export',
    title: 'Data export & backup',
    shortTitle: 'Data export',
    group: 'Money',
    kind: 'export',
    desc: 'Export formula-safe Capital CSVs or full validated JSON backups.',
    fields: 'Title|Notes~textarea',
  },

  // ======================== GHOST (19) ========================
  {
    m: 'ghost',
    id: 'gmissions',
    title: 'Missions',
    shortTitle: 'Missions',
    group: 'Mission',
    kind: 'check',
    desc: 'Only the high-signal actions that advance your active transformation.',
    fields: 'Mission|Priority~select~Essential;Supporting|Due~date|Evidence~textarea',
    seeds: () => [
      { values: { Mission: 'Complete two uninterrupted 45-minute build blocks', Priority: 'Essential', Due: today() } },
      { values: { Mission: 'Document verifiable daily output in Session log', Priority: 'Supporting', Due: today() } },
    ],
  },
  {
    m: 'ghost',
    id: 'challenge',
    title: 'Transformation plan · 7–90 days',
    shortTitle: 'Transformation plan',
    group: 'Mission',
    kind: 'challenge',
    desc: 'Define one non-negotiable objective, timeframe, and milestone arc.',
    fields: 'Title|Notes~textarea',
  },
  {
    m: 'ghost',
    id: 'gtargets',
    title: 'Targets',
    shortTitle: 'Targets',
    group: 'Mission',
    kind: 'progress',
    desc: 'Quantifiable sprint benchmarks for your Ghost protocol.',
    fields: 'Target|Deadline~date|Current~number|Goal~number|Unit|Notes~textarea',
    seeds: () => [
      { values: { Target: 'Deep focus hours logged', Deadline: dateShift(21), Current: 18, Goal: 40, Unit: 'hours' } },
    ],
  },
  {
    m: 'ghost',
    id: 'training',
    title: 'Training tracker',
    shortTitle: 'Training tracker',
    group: 'Training',
    kind: 'number',
    desc: 'Track workout duration and computed training volume (sets × reps × load).',
    fields: 'Workout|Date~date|Minutes~number|Sets~number|Reps~number|Load kg~number|Notes~textarea',
    seeds: () => [
      { values: { Workout: 'Upper strength compound', Date: dateShift(-2), Minutes: 50, Sets: 12, Reps: 8, 'Load kg': 65 } },
      { values: { Workout: 'Zone-2 conditioning run', Date: dateShift(-1), Minutes: 40, Sets: 1, Reps: 1, 'Load kg': 0 } },
    ],
  },
  {
    m: 'ghost',
    id: 'gfood',
    title: 'Fuel log',
    shortTitle: 'Fuel log',
    group: 'Training',
    kind: 'number',
    desc: 'Track nutrition consistency during a focus sprint.',
    fields: 'Meal|Date~date|Calories~number|Protein g~number|Notes~textarea',
  },
  {
    m: 'ghost',
    id: 'gweight',
    title: 'Body metrics',
    shortTitle: 'Weight tracker',
    group: 'Training',
    kind: 'weight',
    desc: 'Log measurements and visualize your trajectory.',
    fields: 'Date~date|Weight kg~number|Notes~textarea',
  },
  {
    m: 'ghost',
    id: 'focus',
    title: 'Focus timer & breaks',
    shortTitle: 'Focus timer',
    group: 'Focus',
    kind: 'timer',
    desc: 'Pomodoro engine with Web Audio harmonic chimes, browser notifications, and auto-logging.',
    fields: 'Title|Notes~textarea',
  },
  {
    m: 'ghost',
    id: 'nonnegotiables',
    title: 'Daily non-negotiables',
    shortTitle: 'Non-negotiables',
    group: 'Mission',
    kind: 'habit',
    desc: 'Set realistic daily floors with fallback minimum versions.',
    fields: 'Habit|Frequency~select~Daily;Weekdays|Minimum version|Notes~textarea',
    seeds: () => [
      { values: { Habit: 'One uninterrupted focus sprint', Frequency: 'Daily', 'Minimum version': '10 quiet minutes' }, checks: [dateShift(-2), dateShift(-1), today()] },
      { values: { Habit: 'Write tomorrow’s single lead domino', Frequency: 'Daily', 'Minimum version': 'One bullet line' }, checks: [dateShift(-1)] },
    ],
  },
  {
    m: 'ghost',
    id: 'sessions',
    title: 'Session log',
    shortTitle: 'Session log',
    group: 'Focus',
    kind: 'notes',
    desc: 'Record verifiable output completed during every focus block.',
    fields: 'Title|Date~date|Minutes~number|Completed~textarea|Next action',
    seeds: () => [
      { values: { Title: 'Core storage & crypto engine', Date: today(), Minutes: 45, Completed: 'Built IndexedDB blob store and AES-256-GCM encryption module.', 'Next action': 'Write unit tests for round-trip encryption.' } },
    ],
  },
  {
    m: 'ghost',
    id: 'distractions',
    title: 'Distraction parking lot',
    shortTitle: 'Distraction log',
    group: 'Focus',
    kind: 'notes',
    desc: 'Offload intrusive thoughts immediately and revisit them after the block.',
    fields: 'Title|Thought~textarea|Revisit~date',
  },
  {
    m: 'ghost',
    id: 'ritual',
    title: 'Start-of-session ritual',
    shortTitle: 'Start ritual',
    group: 'Focus',
    kind: 'habit',
    desc: 'A crisp 3-step launch sequence that cues deep concentration.',
    fields: 'Habit|Order~number|Notes~textarea',
    seeds: () => [
      { values: { Habit: 'Close unrelated browser tabs', Order: 1 } },
      { values: { Habit: 'Write the single observable outcome', Order: 2 } },
      { values: { Habit: 'Start the focus timer', Order: 3 } },
    ],
  },
  {
    m: 'ghost',
    id: 'workspace',
    title: 'Workspace checklist',
    shortTitle: 'Workspace setup',
    group: 'Focus',
    kind: 'habit',
    desc: 'Prepare your physical environment before starting the clock.',
    fields: 'Habit|Notes~textarea',
    seeds: () => [
      { values: { Habit: 'Clear desk surface' } },
      { values: { Habit: 'Water bottle within reach' } },
      { values: { Habit: 'Phone on Focus mode in another room' } },
    ],
  },
  {
    m: 'ghost',
    id: 'blocking',
    title: 'Focus guard & blocklist',
    shortTitle: 'Focus guard',
    group: 'Focus',
    kind: 'blocking',
    desc: 'Isolates cross-mode alerts inside Vantage and exports a clean hosts/blocker list for OS tools.',
    fields: 'Website or app|Reason|Notes~textarea',
    seeds: () => [
      { values: { 'Website or app': 'x.com', Reason: 'Context switching during deep build hours' } },
      { values: { 'Website or app': 'reddit.com', Reason: 'Infinite scrolling trap' } },
    ],
  },
  {
    m: 'ghost',
    id: 'minimum',
    title: 'Minimum-day protocol',
    shortTitle: 'Minimum-day plan',
    group: 'Mission',
    kind: 'check',
    desc: 'Keep momentum alive on low-energy days with a five-minute floor.',
    fields: 'Action|Minutes~number|Notes~textarea',
    seeds: () => [
      { values: { Action: 'Complete the first 5 minutes of the lead task', Minutes: 5 } },
      { values: { Action: 'Log one sentence in the Session log', Minutes: 2 } },
    ],
  },
  {
    m: 'ghost',
    id: 'adjustments',
    title: 'Weekly plan adjustments',
    shortTitle: 'Weekly adjustments',
    group: 'Mission',
    kind: 'notes',
    desc: 'Keep the destination fixed while adapting weekly workload.',
    fields: 'Week of~date|What worked~textarea|What to change~textarea|Next step~textarea',
  },
  {
    m: 'ghost',
    id: 'evidence',
    title: 'Progress evidence',
    shortTitle: 'Progress evidence',
    group: 'Mission',
    kind: 'files',
    desc: 'Attach screenshots, milestones, or files proving tangible progress.',
    fields: 'Title|Date~date|Personal record~textarea|Evidence~file',
  },
  {
    m: 'ghost',
    id: 'exceptions',
    title: 'Emergency contact exceptions',
    shortTitle: 'Emergency contacts',
    group: 'Focus',
    kind: 'notes',
    desc: 'Reference list of contacts to whitelist in your OS Focus / Do Not Disturb settings.',
    fields: 'Name|Contact|Reason|Notes~textarea',
  },
  {
    m: 'ghost',
    id: 'report',
    title: 'End-of-challenge debrief',
    shortTitle: 'Challenge report',
    group: 'Mission',
    kind: 'report',
    desc: 'Review completed missions, focus minutes, evidence, and export a structured debrief.',
    fields: 'Title|What changed~textarea|Lessons~textarea|Next chapter~textarea',
  },
  {
    m: 'ghost',
    id: 'transition',
    title: 'Return to Chamber',
    shortTitle: 'Return to Chamber',
    group: 'Mission',
    kind: 'check',
    desc: 'Plan a gradual re-entry while keeping your strongest sprint habit.',
    fields: 'Step|Date~date|Notes~textarea',
    seeds: () => [
      { values: { Step: 'Export Challenge debrief and keep one anchor habit' } },
      { values: { Step: 'Reopen messaging in a single scheduled window' } },
      { values: { Step: 'Plan a calm first day back in Chamber' } },
    ],
  },
];

export const MODULES: Record<string, ModuleDef> = {};
export const MODULE_LIST: ModuleDef[] = [];

for (const spec of SPECS) {
  const def: ModuleDef = {
    m: spec.m,
    id: spec.id,
    title: spec.title,
    shortTitle: spec.shortTitle,
    group: spec.group,
    kind: spec.kind,
    desc: spec.desc,
    fields: parseFields(spec.fields),
    sensitive: spec.sensitive,
  };
  MODULES[def.id] = def;
  MODULE_LIST.push(def);
}

export function buildSeedRecords(includeDemo: boolean): Record<string, RecordItem[]> {
  const out: Record<string, RecordItem[]> = {};
  for (const spec of SPECS) {
    if (includeDemo && spec.seeds) {
      out[spec.id] = spec.seeds().map((seed) => {
        const cleanValues: Record<string, string | number> = {};
        for (const [k, v] of Object.entries(seed.values)) {
          if (v !== undefined) cleanValues[k] = v;
        }
        return {
          id: uid(),
          values: cleanValues,
          done: Boolean(seed.done),
          created: today(),
          completedAt: seed.completedAt,
          checks: seed.checks ? [...seed.checks] : undefined,
          demo: true,
        };
      });
    } else {
      out[spec.id] = [];
    }
  }
  return out;
}

export function getRecordTitle(record: RecordItem): string {
  if (record.encrypted) return 'Encrypted Vault Entry';
  const first = Object.values(record.values)[0];
  return first !== undefined && String(first).trim() ? String(first) : 'Untitled';
}
