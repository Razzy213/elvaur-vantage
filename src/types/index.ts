export type ModeId = 'chamber' | 'recovery' | 'capital' | 'ghost';

export type CurrencyCode = 'EUR' | 'USD' | 'CHF' | 'GBP';

export type FieldType =
  | 'text'
  | 'textarea'
  | 'select'
  | 'number'
  | 'date'
  | 'time'
  | 'month'
  | 'file'
  | 'latitude'
  | 'longitude';

export type ModuleKind =
  | 'check'
  | 'calendar'
  | 'habit'
  | 'notes'
  | 'number'
  | 'weight'
  | 'sleep'
  | 'files'
  | 'learn'
  | 'progress'
  | 'timer'
  | 'challenge'
  | 'calculator'
  | 'transactions'
  | 'budget'
  | 'networth'
  | 'bills'
  | 'debt'
  | 'payments'
  | 'wishlist'
  | 'price'
  | 'invoice'
  | 'review'
  | 'export'
  | 'places'
  | 'breathing'
  | 'hobby'
  | 'blocking'
  | 'report';

export interface FieldDef {
  label: string;
  type: FieldType;
  opts: string[];
}

export interface ModuleDef {
  m: ModeId;
  id: string;
  title: string;
  shortTitle: string;
  group: string;
  kind: ModuleKind;
  desc: string;
  fields: FieldDef[];
  sensitive?: boolean;
}

export interface ModeMeta {
  id: ModeId;
  name: string;
  icon: string;
  level: number;
  tag: string;
  heroTitle: string;
  heroDesc: string;
}

export interface FileAttachment {
  blobId?: string;
  name: string;
  type: string;
  size: number;
  data?: string; // legacy or inline export data URL
  encrypted?: boolean;
}

export interface EncryptedPayload {
  iv: string; // base64
  ciphertext: string; // base64
}

export interface RecordItem {
  id: string;
  values: Record<string, string | number>;
  file?: FileAttachment;
  encrypted?: boolean;
  encryptedValues?: EncryptedPayload;
  done: boolean;
  created: string;
  completedAt?: string;
  checks?: string[];
  payments?: Array<{ date: string; amount: number }>;
  demo?: boolean;
}

export interface CheckInEntry {
  mood: number;
  energy: number;
  saved: boolean;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  provider?: string;
}

export interface TransformationChallenge {
  target: string;
  days: number;
  start: string;
  why: string;
  milestones: string;
}

export interface FocusTimerState {
  remaining: number;
  running: boolean;
  end: number;
  phase: 'focus' | 'break';
}

export interface EmergencyConfig {
  expenses: number;
  months: number;
  current: number;
}

export type AIProviderType = 'local' | 'gemini' | 'openai' | 'ollama';

export interface AIProviderConfig {
  provider: AIProviderType;
  apiKey: string;
  model: string;
  endpoint: string;
}

export interface VaultMeta {
  enabled: boolean;
  salt: string; // base64
  verifier: EncryptedPayload;
}

export interface UserProfile {
  name: string;
  currency: CurrencyCode;
  strictClearance: boolean;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  onboardingDone: boolean;
}

export interface VantageDB {
  version: 4;
  profile: UserProfile;
  ai: AIProviderConfig;
  vault: VaultMeta | null;
  mode: ModeId;
  xp: number;
  unlocked: ModeId[];
  records: Record<string, RecordItem[]>;
  views: Partial<Record<ModeId, string>>;
  widgets: Partial<Record<ModeId, string[]>>;
  navGroups: Record<string, boolean>;
  drafts: Record<string, Record<string, string>>;
  writingDrafts: Record<string, Record<string, string>>;
  checkins: Record<string, CheckInEntry>;
  chats: Partial<Record<ModeId, ChatMessage[]>>;
  challenge: TransformationChallenge | null;
  challengeDraft?: Partial<TransformationChallenge>;
  emergency: EmergencyConfig;
  focusMinutes: number;
  breakMinutes: number;
  timer: FocusTimerState;
  lessons: number[];
  awarded: string[];
  notified: string[];
}

export interface WorldCountry {
  id: string;
  name: string;
  d: string;
  lat: number;
  lon: number;
}

export interface LessonItem {
  title: string;
  body: string;
  question: string;
  options: string[];
  answerIndex: number;
}

export interface FinancialSummary {
  income: number;
  spent: number;
  saved: number;
  flow: number;
  available: number;
}

export interface MonthlyCashflowPoint {
  month: string; // YYYY-MM
  label: string;
  income: number;
  spent: number;
  saved: number;
}

export interface BudgetStatus {
  id: string;
  category: string;
  account: string;
  limit: number;
  spent: number;
  remaining: number;
  overrun: number;
  percent: number;
}

export interface UpcomingPayment {
  date: string;
  title: string;
  amount: number;
  moduleId: string;
  type: string;
  overdue: boolean;
}
