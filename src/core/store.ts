import type { ModeId, RecordItem, VantageDB } from '../types';
import { MODES } from '../data/modes';
import { MODULES, buildSeedRecords } from '../data/modules';
import {
  clearAllBlobs,
  deleteBlob,
  getBlob,
  loadPersistedState,
  saveBlob,
  savePersistedState,
} from './storage';
import {
  bytesToBase64,
  base64ToBytes,
  createVaultMeta,
  decryptJSON,
  decryptString,
  encryptJSON,
  encryptString,
  verifyVaultPassphrase,
} from './crypto';
import { playHarmonicChime } from './notifications';
import { today, uid } from './utils';

export function createDefaultDB(includeDemo = true): VantageDB {
  return {
    version: 4,
    profile: {
      name: 'Vesper',
      currency: 'EUR',
      strictClearance: false,
      notificationsEnabled: false,
      soundEnabled: true,
      onboardingDone: true,
    },
    ai: {
      provider: 'local',
      apiKey: '',
      model: '',
      endpoint: '',
    },
    vault: null,
    mode: 'chamber',
    xp: 240,
    unlocked: ['chamber'],
    records: buildSeedRecords(includeDemo),
    views: {},
    widgets: {},
    navGroups: {},
    drafts: {},
    writingDrafts: {},
    checkins: includeDemo ? { [today()]: { mood: 4, energy: 4, saved: true } } : {},
    chats: {},
    challenge: includeDemo
      ? {
          target: 'Ship a calm, high-craft personal system',
          days: 30,
          start: today(),
          why: 'Build sustainable daily clarity across deep work, health, and financial independence.',
          milestones:
            'Week 1: Establish morning command baseline & daily non-negotiables\nWeek 2: Audit cashflow, budgets & recurring subscriptions\nWeek 3: Log 20+ hours of uninterrupted focus blocks\nWeek 4: Review evidence, export debrief & lock in key habits',
        }
      : null,
    emergency: { expenses: 1850, months: 6, current: 9400 },
    focusMinutes: 25,
    breakMinutes: 5,
    timer: { remaining: 1500, running: false, end: 0, phase: 'focus' },
    lessons: [],
    awarded: [],
    notified: [],
  };
}

function hydrateState(raw: unknown): VantageDB {
  const fresh = createDefaultDB(true);
  if (!raw || typeof raw !== 'object') return fresh;
  const src = raw as Partial<VantageDB> & Record<string, unknown>;

  const db: VantageDB = {
    ...fresh,
    version: 4,
    mode: typeof src.mode === 'string' && src.mode in MODES ? (src.mode as ModeId) : 'chamber',
    xp: typeof src.xp === 'number' && Number.isFinite(src.xp) ? Math.max(0, src.xp) : fresh.xp,
    unlocked: Array.isArray(src.unlocked)
      ? (src.unlocked.filter((m): m is ModeId => typeof m === 'string' && m in MODES))
      : fresh.unlocked,
    profile: { ...fresh.profile, ...(src.profile && typeof src.profile === 'object' ? src.profile : {}) },
    ai: { ...fresh.ai, ...(src.ai && typeof src.ai === 'object' ? src.ai : {}) },
    vault: src.vault && typeof src.vault === 'object' ? (src.vault as VantageDB['vault']) : null,
    views: src.views && typeof src.views === 'object' ? (src.views as VantageDB['views']) : {},
    widgets: src.widgets && typeof src.widgets === 'object' ? (src.widgets as VantageDB['widgets']) : {},
    navGroups: src.navGroups && typeof src.navGroups === 'object' ? (src.navGroups as Record<string, boolean>) : {},
    drafts: src.drafts && typeof src.drafts === 'object' ? (src.drafts as VantageDB['drafts']) : {},
    writingDrafts:
      src.writingDrafts && typeof src.writingDrafts === 'object'
        ? (src.writingDrafts as VantageDB['writingDrafts'])
        : {},
    checkins: src.checkins && typeof src.checkins === 'object' ? (src.checkins as VantageDB['checkins']) : {},
    chats: src.chats && typeof src.chats === 'object' ? (src.chats as VantageDB['chats']) : {},
    challenge: src.challenge !== undefined ? (src.challenge as VantageDB['challenge']) : fresh.challenge,
    challengeDraft: src.challengeDraft as VantageDB['challengeDraft'],
    emergency:
      src.emergency && typeof src.emergency === 'object'
        ? (src.emergency as VantageDB['emergency'])
        : fresh.emergency,
    focusMinutes: typeof src.focusMinutes === 'number' && src.focusMinutes > 0 ? src.focusMinutes : 25,
    breakMinutes: typeof src.breakMinutes === 'number' && src.breakMinutes > 0 ? src.breakMinutes : 5,
    timer: src.timer && typeof src.timer === 'object' ? (src.timer as VantageDB['timer']) : fresh.timer,
    lessons: Array.isArray(src.lessons) ? (src.lessons as number[]) : [],
    awarded: Array.isArray(src.awarded) ? (src.awarded as string[]) : [],
    notified: Array.isArray(src.notified) ? (src.notified as string[]) : [],
    records: {},
  };

  const rawRecords = (src.records && typeof src.records === 'object' ? src.records : {}) as Record<
    string,
    RecordItem[]
  >;
  for (const id of Object.keys(MODULES)) {
    db.records[id] = Array.isArray(rawRecords[id]) ? rawRecords[id] : fresh.records[id] ?? [];
  }

  return db;
}

class VantageStore {
  db: VantageDB = createDefaultDB(true);
  view = 'dashboard';
  storageEngine: 'idb' | 'localStorage' | 'memory' = 'idb';
  vaultKey: CryptoKey | null = null;
  decryptedCache = new Map<string, Record<string, string | number>>();
  blobUrls = new Map<string, string>();
  lastDeleted: { moduleId: string; record: RecordItem; index: number } | null = null;
  private saveTimer: number | null = null;

  async init(): Promise<void> {
    const loaded = await loadPersistedState();
    this.db = hydrateState(loaded.state);
    this.view = this.db.views[this.db.mode] || 'dashboard';
    if (this.view.startsWith('group:') || (this.view !== 'dashboard' && this.view !== 'clearance' && !MODULES[this.view])) {
      this.view = 'dashboard';
    }
    await this.persistNow();
  }

  persist(): void {
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      void this.persistNow();
    }, 80);
  }

  async persistNow(): Promise<void> {
    this.storageEngine = await savePersistedState(this.db);
  }

  get mode(): ModeId {
    return this.db.mode;
  }

  get level(): number {
    return Math.floor(this.db.xp / 300) + 1;
  }

  isClearanceReached(m: ModeId): boolean {
    return this.level >= MODES[m].level || this.db.unlocked.includes(m);
  }

  canEnterMode(m: ModeId): boolean {
    if (!this.db.profile.strictClearance) return true;
    return this.isClearanceReached(m);
  }

  getRecords(moduleId: string): RecordItem[] {
    if (!this.db.records[moduleId]) this.db.records[moduleId] = [];
    return this.db.records[moduleId];
  }

  earnXP(awardKey: string, points = 60): { earned: boolean; leveledUp: boolean; newLevel: number } {
    if (this.db.awarded.includes(awardKey)) {
      return { earned: false, leveledUp: false, newLevel: this.level };
    }
    const before = this.level;
    this.db.awarded.push(awardKey);
    this.db.xp += points;
    const after = this.level;
    const leveledUp = after > before;
    if (leveledUp && this.db.profile.soundEnabled) {
      playHarmonicChime('level-up');
    }
    this.persist();
    return { earned: true, leveledUp, newLevel: after };
  }

  deleteRecord(moduleId: string, recordId: string): RecordItem | null {
    const list = this.getRecords(moduleId);
    const idx = list.findIndex((r) => r.id === recordId);
    if (idx === -1) return null;
    const [removed] = list.splice(idx, 1);
    this.lastDeleted = { moduleId, record: removed, index: idx };
    this.decryptedCache.delete(recordId);
    this.persist();
    return removed;
  }

  undoLastDelete(): boolean {
    if (!this.lastDeleted) return false;
    const { moduleId, record, index } = this.lastDeleted;
    const list = this.getRecords(moduleId);
    list.splice(Math.min(index, list.length), 0, record);
    this.lastDeleted = null;
    this.persist();
    return true;
  }

  async purgeOrphanBlob(blobId?: string): Promise<void> {
    if (!blobId) return;
    const url = this.blobUrls.get(blobId);
    if (url) {
      URL.revokeObjectURL(url);
      this.blobUrls.delete(blobId);
    }
    await deleteBlob(blobId);
  }

  async storeAttachment(file: File, encryptWithVault: boolean): Promise<{
    blobId: string;
    name: string;
    type: string;
    size: number;
    encrypted: boolean;
  }> {
    const blobId = `blob-${uid()}`;
    if (encryptWithVault && this.vaultKey) {
      const buf = new Uint8Array(await file.arrayBuffer());
      const b64 = bytesToBase64(buf);
      const encryptedPayload = await encryptString(b64, this.vaultKey);
      await saveBlob({
        id: blobId,
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        encrypted: true,
        encryptedPayload,
      });
      return { blobId, name: file.name, type: file.type, size: file.size, encrypted: true };
    }

    await saveBlob({
      id: blobId,
      name: file.name,
      type: file.type || 'application/octet-stream',
      size: file.size,
      encrypted: false,
      blob: file,
    });
    return { blobId, name: file.name, type: file.type, size: file.size, encrypted: false };
  }

  async resolveAttachmentUrl(attachment: RecordItem['file']): Promise<string | null> {
    if (!attachment) return null;
    if (attachment.data) return attachment.data;
    if (!attachment.blobId) return null;

    const cached = this.blobUrls.get(attachment.blobId);
    if (cached) return cached;

    const stored = await getBlob(attachment.blobId);
    if (!stored) return null;

    if (stored.encrypted) {
      if (!this.vaultKey || !stored.encryptedPayload) return null;
      try {
        const b64 = await decryptString(stored.encryptedPayload, this.vaultKey);
        const bytes = base64ToBytes(b64);
        const blob = new Blob([bytes], { type: stored.type || 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        this.blobUrls.set(attachment.blobId, url);
        return url;
      } catch {
        return null;
      }
    }

    if (stored.blob) {
      const url = URL.createObjectURL(stored.blob);
      this.blobUrls.set(attachment.blobId, url);
      return url;
    }
    return null;
  }

  get vaultEnabled(): boolean {
    return Boolean(this.db.vault?.enabled);
  }

  get vaultUnlocked(): boolean {
    return !this.vaultEnabled || this.vaultKey !== null;
  }

  async setupVault(passphrase: string): Promise<void> {
    const { meta, key } = await createVaultMeta(passphrase);
    this.db.vault = meta;
    this.vaultKey = key;
    // Encrypt existing sensitive records in vault & memories
    for (const modId of ['vault', 'memories']) {
      for (const rec of this.getRecords(modId)) {
        if (!rec.encrypted) {
          rec.encryptedValues = await encryptJSON(rec.values, key);
          this.decryptedCache.set(rec.id, { ...rec.values });
          rec.values = {};
          rec.encrypted = true;
        }
      }
    }
    await this.persistNow();
  }

  async unlockVault(passphrase: string): Promise<boolean> {
    if (!this.db.vault) return true;
    const key = await verifyVaultPassphrase(passphrase, this.db.vault);
    if (!key) return false;
    this.vaultKey = key;
    await this.decryptAllSensitive();
    return true;
  }

  lockVault(): void {
    this.vaultKey = null;
    this.decryptedCache.clear();
    // Revoke decrypted blob URLs so no plaintext remains in memory
    for (const url of this.blobUrls.values()) {
      URL.revokeObjectURL(url);
    }
    this.blobUrls.clear();
  }

  async decryptAllSensitive(): Promise<void> {
    if (!this.vaultKey) return;
    for (const modId of ['vault', 'memories']) {
      for (const rec of this.getRecords(modId)) {
        if (rec.encrypted && rec.encryptedValues) {
          try {
            const plain = await decryptJSON<Record<string, string | number>>(rec.encryptedValues, this.vaultKey);
            this.decryptedCache.set(rec.id, plain);
          } catch {
            // ignore corrupted item
          }
        }
      }
    }
  }

  getVisibleValues(record: RecordItem): Record<string, string | number> {
    if (!record.encrypted) return record.values;
    return this.decryptedCache.get(record.id) ?? {};
  }

  async resetWorkspace(includeDemo: boolean): Promise<void> {
    const profile = { ...this.db.profile };
    const ai = { ...this.db.ai };
    this.lockVault();
    await clearAllBlobs();
    this.db = createDefaultDB(includeDemo);
    this.db.profile = profile;
    this.db.ai = ai;
    this.view = 'dashboard';
    await this.persistNow();
  }
}

export const store = new VantageStore();
