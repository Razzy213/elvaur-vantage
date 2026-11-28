import type { AIProviderType, CurrencyCode, RecordItem, WorldCountry } from '../types';
import { MODES } from '../data/modes';
import { MODULE_LIST, MODULES } from '../data/modules';
import { encryptJSON } from '../core/crypto';
import { getAmount } from '../core/analytics';
import { requestNotificationPermission } from '../core/notifications';
import { getStorageEstimate } from '../core/storage';
import { store } from '../core/store';
import { esc, today, uid } from '../core/utils';
import { btn, fieldHTML, getDisplayTitle, moneyText } from './helpers';
import { showToast } from './toast';
import { getLoadedCountries } from './worldMap';

let drawerReturnEl: HTMLElement | null = null;

export function isDrawerOpen(): boolean {
  return document.getElementById('drawer')?.classList.contains('open') ?? false;
}

export function openDrawer(title: string, html: string): void {
  drawerReturnEl = document.activeElement as HTMLElement | null;
  const eyebrow = document.getElementById('drawerEyebrow');
  const content = document.getElementById('drawerContent');
  const drawer = document.getElementById('drawer');
  const backdrop = document.getElementById('drawerBackdrop');
  const shell = document.querySelector<HTMLElement>('.shell');
  const mobileNav = document.getElementById('mobileNav');
  const mobileHead = document.querySelector<HTMLElement>('.mobile-head');

  if (eyebrow) eyebrow.textContent = title;
  if (content) content.innerHTML = html;
  drawer?.classList.add('open');
  backdrop?.classList.add('open');
  drawer?.setAttribute('aria-hidden', 'false');
  if (shell) shell.inert = true;
  if (mobileNav) mobileNav.inert = true;
  if (mobileHead) mobileHead.inert = true;
  document.getElementById('drawerClose')?.focus();
}

export function closeDrawer(): void {
  const drawer = document.getElementById('drawer');
  const backdrop = document.getElementById('drawerBackdrop');
  const shell = document.querySelector<HTMLElement>('.shell');
  const mobileNav = document.getElementById('mobileNav');
  const mobileHead = document.querySelector<HTMLElement>('.mobile-head');

  drawer?.classList.remove('open');
  backdrop?.classList.remove('open');
  drawer?.setAttribute('aria-hidden', 'true');
  if (shell) shell.inert = false;
  if (mobileNav) mobileNav.inert = false;
  if (mobileHead) mobileHead.inert = false;
  if (drawerReturnEl?.isConnected) drawerReturnEl.focus();
}

export function openRecordEditor(moduleId: string, recordId?: string): void {
  const mod = MODULES[moduleId];
  if (!mod) return;

  if (mod.sensitive && store.vaultEnabled && !store.vaultUnlocked) {
    openVaultUnlockDrawer();
    return;
  }

  const existing = recordId ? store.getRecords(moduleId).find((r) => r.id === recordId) : undefined;
  const draft = store.db.drafts[moduleId] ?? {};
  const values = existing ? store.getVisibleValues(existing) : draft;

  openDrawer(
    mod.title,
    `<h2>${existing ? 'Edit entry' : 'New entry'}</h2>
    <p>${esc(mod.desc)}</p>
    <form id="recordForm" class="form" data-id="${mod.id}" data-rid="${recordId ?? ''}">
      ${mod.fields
        .map((f) =>
          fieldHTML(
            f,
            values[f.label] ?? (f.type === 'date' ? today() : f.type === 'select' ? f.opts[0] : '')
          )
        )
        .join('')}
      <button type="submit" class="button primary">${existing ? 'Save changes' : 'Save entry'}</button>
      <p class="meta">${
        mod.sensitive && store.vaultEnabled
          ? '🔒 Automatically encrypted with AES-256-GCM before saving to IndexedDB.'
          : 'Persisted locally in IndexedDB. Form drafts auto-save while open.'
      }</p>
    </form>`
  );

  const form = document.getElementById('recordForm') as HTMLFormElement | null;
  const firstInput = form?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
    'input:not([type=file]), textarea'
  );
  if (firstInput) firstInput.required = true;

  form?.addEventListener('input', () => {
    if (!recordId) {
      const entries = [...new FormData(form)].filter(([, v]) => typeof v === 'string') as Array<[string, string]>;
      store.db.drafts[moduleId] = Object.fromEntries(entries);
      store.persist();
    }
  });
}

export function openMapPinEditor(
  country: WorldCountry | null,
  lat: number,
  lon: number,
  recordId?: string
): void {
  openRecordEditor('vacation', recordId);
  const form = document.getElementById('recordForm') as HTMLFormElement | null;
  if (!form) return;

  if (!recordId) {
    const setVal = (fieldName: string, val: string) => {
      const el = form.elements.namedItem(fieldName) as HTMLInputElement | HTMLSelectElement | null;
      if (el) el.value = val;
    };
    setVal('Place', country?.name || 'New destination');
    setVal('Country', country?.name || '');
    setVal('Status', 'Visited');
    setVal('Latitude', lat.toFixed(3));
    setVal('Longitude', lon.toFixed(3));
  }

  const countryInput = form.elements.namedItem('Country') as HTMLInputElement | null;
  if (countryInput) {
    countryInput.setAttribute('list', 'countryNames');
    const dl = document.createElement('datalist');
    dl.id = 'countryNames';
    dl.innerHTML = getLoadedCountries()
      .map((c) => `<option value="${esc(c.name)}"></option>`)
      .join('');
    form.append(dl);
  }
}

export async function saveRecordFromForm(form: HTMLFormElement, onDone: () => void): Promise<void> {
  const modId = form.dataset.id;
  if (!modId) return;
  const mod = MODULES[modId];
  if (!mod) return;

  const rid = form.dataset.rid || '';
  const list = store.getRecords(mod.id);
  const existing = rid ? list.find((r) => r.id === rid) : undefined;
  const fd = new FormData(form);
  const values: Record<string, string | number> = {};
  let attachment = existing?.file;
  const shouldEncrypt = Boolean(mod.sensitive && store.vaultEnabled && store.vaultKey);

  for (const f of mod.fields) {
    const raw = fd.get(f.label);
    if (f.type === 'file') {
      if (raw instanceof File && raw.size > 0) {
        if (raw.size > 15_000_000) {
          showToast('Please choose a file smaller than 15 MB.');
          return;
        }
        if (attachment?.blobId) {
          await store.purgeOrphanBlob(attachment.blobId);
        }
        attachment = await store.storeAttachment(raw, shouldEncrypt);
      }
    } else {
      values[f.label] = typeof raw === 'string' ? raw.trim() : '';
    }
  }

  for (const f of mod.fields) {
    const str = String(values[f.label] ?? '');
    const num = Number(str);
    if ((f.type === 'latitude' || f.type === 'longitude') && str !== '') {
      const max = f.type === 'latitude' ? 90 : 180;
      if (!Number.isFinite(num) || Math.abs(num) > max) {
        showToast('Please enter valid map coordinates.');
        return;
      }
    }
    if (f.type === 'number' && str !== '') {
      if (!Number.isFinite(num) || num < 0) {
        showToast(`Please enter a valid positive number for ${f.label}.`);
        return;
      }
      if (f.label === 'Progress %' && num > 100) {
        showToast('Progress must be between 0 and 100.');
        return;
      }
      if (f.label === 'Hours slept' && num > 24) {
        showToast('Sleep hours must be between 0 and 24.');
        return;
      }
    }
  }

  const recordId = existing?.id ?? uid();
  let encryptedValues = existing?.encryptedValues;
  let storedValues = values;

  if (shouldEncrypt && store.vaultKey) {
    encryptedValues = await encryptJSON(values, store.vaultKey);
    store.decryptedCache.set(recordId, { ...values });
    storedValues = {};
  }

  if (existing) {
    existing.values = storedValues;
    existing.encrypted = shouldEncrypt;
    existing.encryptedValues = encryptedValues;
    existing.file = attachment;
    existing.demo = false;
  } else {
    const next: RecordItem = {
      id: recordId,
      values: storedValues,
      encrypted: shouldEncrypt,
      encryptedValues,
      file: attachment,
      done: false,
      created: today(),
    };
    list.unshift(next);
  }

  delete store.db.drafts[mod.id];
  delete store.db.writingDrafts[`${mod.id}:${rid || 'new'}`];
  await store.persistNow();
  closeDrawer();
  onDone();
  showToast(shouldEncrypt ? `🔒 Encrypted & saved · ${mod.shortTitle}` : `Entry saved · ${mod.shortTitle}`);
}

export function openQuickAddDrawer(): void {
  const mode = store.mode;
  const available = MODULE_LIST.filter(
    (x) =>
      x.m === mode &&
      !['calculator', 'timer', 'learn', 'export', 'report', 'challenge'].includes(x.kind)
  );
  openDrawer(
    'Quick add',
    `<h2>Capture the next move.</h2>
    <p>Choose a module in ${MODES[mode].name}. Press ⌘K anytime to jump across all modes.</p>
    <label class="picker-label">Filter modules<input id="quickFilter" placeholder="Task, note, meal, expense…"></label>
    <div class="quick-list">
      ${available
        .map((x) => `<button type="button" data-action="add" data-id="${x.id}">${esc(x.title)} <span>＋</span></button>`)
        .join('')}
    </div>`
  );

  const filter = document.getElementById('quickFilter') as HTMLInputElement | null;
  filter?.focus();
  filter?.addEventListener('input', () => {
    const q = filter.value.toLowerCase();
    document.querySelectorAll<HTMLButtonElement>('.quick-list button').forEach((b) => {
      b.hidden = !b.textContent?.toLowerCase().includes(q);
    });
  });
}

export function openWidgetPicker(onDone: () => void): void {
  const mode = store.mode;
  const active = store.db.widgets[mode] ?? ['missions', 'handler', 'habits', 'agenda', 'checkin', 'modes'];
  const options: Array<[string, string]> = [
    ['missions', mode === 'capital' ? '6-Month cashflow' : 'Priority queue / Missions'],
    ['handler', 'The Handler (Intelligence)'],
    ['habits', mode === 'ghost' ? 'Focus timer' : mode === 'capital' ? 'Budget watch' : 'Daily habits'],
    ['agenda', mode === 'recovery' ? 'Sleep runway' : mode === 'ghost' ? 'Focus guard' : mode === 'capital' ? 'Upcoming payments' : 'Calendar'],
    ['checkin', mode === 'chamber' ? 'Readiness ring' : 'Mood & energy check-in'],
    ['modes', mode === 'ghost' ? 'Return to Chamber' : 'Mode deck'],
  ];

  openDrawer(
    'Customize command deck',
    `<h2>Prioritize your dashboard.</h2>
    <form id="widgetsForm" class="form">
      ${options
        .map(
          ([id, label]) =>
            `<label class="check-label"><input type="checkbox" name="widget" value="${id}" ${
              active.includes(id) ? 'checked' : ''
            }>${esc(label)}</label>`
        )
        .join('')}
      <button type="submit" class="button primary">Save layout</button>
    </form>`
  );

  const form = document.getElementById('widgetsForm') as HTMLFormElement | null;
  if (form) {
    form.onsubmit = (e) => {
      e.preventDefault();
      store.db.widgets[mode] = new FormData(form).getAll('widget').map(String);
      store.persist();
      closeDrawer();
      onDone();
      showToast('Command deck layout updated');
    };
  }
}

export function openInvoicePreview(recordId: string): void {
  const r = store.getRecords('invoices').find((item) => item.id === recordId);
  if (!r) return;
  const v = r.values;
  openDrawer(
    'Invoice preview',
    `<div id="invoicePrint">
      <div class="eyebrow">INVOICE</div>
      <h2>${esc(v['Invoice number'] || 'DRAFT')}</h2>
      <p><strong>From:</strong> ${esc(v['From / business'])}<br><strong>Bill to:</strong> ${esc(v.Client)}</p>
      <hr style="border:0;border-top:1px solid var(--line);margin:16px 0">
      <p>${esc(v.Description)}</p>
      <h2>${moneyText(getAmount(v, 'Amount', 'Amount EUR'), 2)}</h2>
      <p>Issued: ${esc(v.Issued)}<br>Due: ${esc(v.Due)}</p>
      <p>${esc(v['Notes / payment details'])}</p>
      <p>Status: <strong>${r.done ? 'Paid' : 'Unpaid'}</strong></p>
    </div>
    <p class="muted print-hide">Clean print sheet ready — use your browser's Save as PDF option.</p>
    <div class="button-row print-hide">${btn('Print / Save PDF', 'print', '', true)}</div>`
  );
}

export function openRepaymentDrawer(recordId: string, onDone: () => void): void {
  const r = store.getRecords('debt').find((item) => item.id === recordId);
  if (!r) return;
  const bal = getAmount(r.values, 'Balance', 'Balance EUR');
  const planned = getAmount(r.values, 'Monthly payment', 'Monthly payment EUR');

  openDrawer(
    'Record repayment',
    `<h2>${esc(getDisplayTitle(r))}</h2>
    <p>Current balance: ${moneyText(bal, 2)}</p>
    <form class="form" id="repayForm">
      <label>Amount repaid (${store.db.profile.currency})
        <input name="amount" type="number" min="0.01" max="${bal}" step="0.01" required value="${Math.min(planned || bal, bal)}">
      </label>
      <button type="submit" class="button primary">Apply repayment</button>
    </form>`
  );

  const form = document.getElementById('repayForm') as HTMLFormElement | null;
  if (form) {
    form.onsubmit = (e) => {
      e.preventDefault();
      const amount = Number(new FormData(form).get('amount'));
      if (!Number.isFinite(amount) || amount <= 0 || amount > bal) return;
      const nextBal = Math.round((bal - amount) * 100) / 100;
      r.values.Balance = nextBal;
      delete r.values['Balance EUR'];
      r.payments = r.payments ?? [];
      r.payments.push({ date: today(), amount });
      store.earnXP(`repay-${r.id}-${today()}`);
      store.persist();
      closeDrawer();
      onDone();
      showToast(`Repayment logged · New balance ${moneyText(nextBal, 2)}`);
    };
  }
}

export function openVaultSetupDrawer(onDone?: () => void): void {
  openDrawer(
    'AES-256-GCM Vault Setup',
    `<h2>Encrypt your private vault.</h2>
    <p>Derives a 256-bit AES-GCM key locally using <strong>PBKDF2-SHA256 (150,000 iterations)</strong> via the browser's Web Crypto API. Your passphrase is never stored or transmitted.</p>
    <form id="vaultSetupForm" class="form">
      <label>Choose Vault passphrase (min. 6 characters)
        <input name="passphrase" type="password" minlength="6" required autocomplete="new-password">
      </label>
      <label>Confirm passphrase
        <input name="confirm" type="password" minlength="6" required autocomplete="new-password">
      </label>
      <button type="submit" class="button primary">Enable AES-256 Encryption</button>
    </form>`
  );

  const form = document.getElementById('vaultSetupForm') as HTMLFormElement | null;
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const p1 = String(fd.get('passphrase') ?? '');
      const p2 = String(fd.get('confirm') ?? '');
      if (p1 !== p2) {
        showToast('Passphrases do not match.');
        return;
      }
      await store.setupVault(p1);
      closeDrawer();
      onDone?.();
      showToast('🔒 AES-256-GCM Vault enabled & unlocked');
    };
  }
}

export function openVaultUnlockDrawer(onDone?: () => void): void {
  openDrawer(
    'Unlock AES-256 Vault',
    `<h2>Enter Vault passphrase.</h2>
    <p>Decrypts your protected Vault documents and Private Memories in memory for this session.</p>
    <form id="vaultUnlockForm" class="form">
      <label>Vault passphrase
        <input name="passphrase" type="password" required autocomplete="current-password">
      </label>
      <button type="submit" class="button primary">Unlock Vault</button>
    </form>`
  );

  const form = document.getElementById('vaultUnlockForm') as HTMLFormElement | null;
  if (form) {
    form.onsubmit = async (e) => {
      e.preventDefault();
      const pass = String(new FormData(form).get('passphrase') ?? '');
      const ok = await store.unlockVault(pass);
      if (!ok) {
        showToast('Incorrect passphrase. Vault remains locked.');
        return;
      }
      closeDrawer();
      onDone?.();
      showToast('🔓 Vault unlocked for this session');
    };
  }
}

export function openSettingsDrawer(onDone: () => void, focusSection?: string): void {
  const p = store.db.profile;
  const ai = store.db.ai;

  openDrawer(
    'Workspace settings',
    `<h2>Profile, AI & Privacy</h2>
    <p>Everything runs 100% locally in your browser via IndexedDB. Customize your identity, currency, BYOK AI Handler, and vault security.</p>

    <form id="profileForm" class="form">
      <div class="form-pair">
        <label>Operative name
          <input name="name" maxlength="60" required value="${esc(p.name)}">
        </label>
        <label>Currency
          <select name="currency">
            ${(['EUR', 'USD', 'CHF', 'GBP'] as CurrencyCode[])
              .map((c) => `<option value="${c}" ${p.currency === c ? 'selected' : ''}>${c}</option>`)
              .join('')}
          </select>
        </label>
      </div>
      <label class="check-label">
        <input type="checkbox" name="soundEnabled" ${p.soundEnabled ? 'checked' : ''}>
        Harmonic Web Audio chimes (focus timer & level-ups)
      </label>
      <label class="check-label">
        <input type="checkbox" name="strictClearance" ${p.strictClearance ? 'checked' : ''}>
        Strict XP Clearance gating (lock Recovery/Capital/Ghost until level reached)
      </label>
      <div class="button-row">
        <button type="submit" class="button primary">Save profile</button>
        ${btn(
          p.notificationsEnabled ? 'Notifications active ✓' : 'Enable browser alerts',
          'enable-notifications'
        )}
      </div>
    </form>

    <section class="settings-section" id="settingsAI">
      <h3>The Handler · AI Engine (BYOK)</h3>
      <p>Use the zero-dependency Local Intelligence Engine, or connect your own Gemini, OpenAI, or local Ollama model. Keys stay strictly inside your browser's IndexedDB.</p>
      <form id="aiConfigForm" class="form">
        <label>Provider
          <select name="provider">
            <option value="local" ${ai.provider === 'local' ? 'selected' : ''}>Local Intelligence Engine (Offline)</option>
            <option value="gemini" ${ai.provider === 'gemini' ? 'selected' : ''}>Google Gemini (BYOK)</option>
            <option value="openai" ${ai.provider === 'openai' ? 'selected' : ''}>OpenAI Compatible (BYOK)</option>
            <option value="ollama" ${ai.provider === 'ollama' ? 'selected' : ''}>Ollama Local Server</option>
          </select>
        </label>
        <label>API Key (optional for Local / Ollama)
          <input name="apiKey" type="password" value="${esc(ai.apiKey)}" placeholder="AIza… or sk-…">
        </label>
        <div class="form-pair">
          <label>Model override
            <input name="model" value="${esc(ai.model)}" placeholder="gemini-2.0-flash / gpt-4o-mini">
          </label>
          <label>Endpoint override
            <input name="endpoint" value="${esc(ai.endpoint)}" placeholder="Optional custom URL">
          </label>
        </div>
        <button type="submit" class="button">Save AI configuration</button>
      </form>
    </section>

    <section class="settings-section">
      <h3>Vault & Storage</h3>
      <p id="storageStats" class="meta">Checking IndexedDB quota…</p>
      <div class="button-row">
        ${
          !store.vaultEnabled
            ? btn('Setup AES-256 Vault', 'vault-setup', '', true)
            : store.vaultUnlocked
              ? btn('Lock Vault', 'vault-lock')
              : btn('Unlock Vault', 'vault-unlock', '', true)
        }
        ${btn('Start fresh (clear sample data)', 'reset-clean')}
        ${btn('Reload sample workspace', 'reset-demo')}
      </div>
    </section>`
  );

  void getStorageEstimate().then((est) => {
    const el = document.getElementById('storageStats');
    if (!el) return;
    const usedMB = (est.usedBytes / (1024 * 1024)).toFixed(2);
    const quotaGB = est.quotaBytes ? (est.quotaBytes / (1024 * 1024 * 1024)).toFixed(1) : '—';
    el.textContent = `Engine: ${est.engine} · Used: ${usedMB} MB of ${quotaGB} GB quota · Vault: ${
      store.vaultEnabled ? (store.vaultUnlocked ? 'AES-256 Unlocked' : 'AES-256 Locked') : 'Unencrypted'
    }`;
  });

  if (focusSection === 'ai') {
    document.getElementById('settingsAI')?.scrollIntoView({ behavior: 'smooth' });
  }

  const profileForm = document.getElementById('profileForm') as HTMLFormElement | null;
  if (profileForm) {
    profileForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(profileForm);
      store.db.profile.name = String(fd.get('name') || 'Vesper').trim() || 'Vesper';
      store.db.profile.currency = (fd.get('currency') as CurrencyCode) || 'EUR';
      store.db.profile.soundEnabled = fd.get('soundEnabled') === 'on';
      store.db.profile.strictClearance = fd.get('strictClearance') === 'on';
      store.persist();
      closeDrawer();
      onDone();
      showToast('Profile settings saved');
    };
  }

  const aiForm = document.getElementById('aiConfigForm') as HTMLFormElement | null;
  if (aiForm) {
    aiForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(aiForm);
      store.db.ai = {
        provider: (fd.get('provider') as AIProviderType) || 'local',
        apiKey: String(fd.get('apiKey') || '').trim(),
        model: String(fd.get('model') || '').trim(),
        endpoint: String(fd.get('endpoint') || '').trim(),
      };
      store.persist();
      closeDrawer();
      onDone();
      showToast(`Handler configured · ${store.db.ai.provider.toUpperCase()}`);
    };
  }

  const notifBtn = document.querySelector('[data-action="enable-notifications"]');
  notifBtn?.addEventListener('click', async () => {
    const res = await requestNotificationPermission();
    if (res === 'granted') {
      store.db.profile.notificationsEnabled = true;
      store.persist();
      showToast('Browser notifications enabled for reminders & focus timer');
      openSettingsDrawer(onDone);
    } else {
      showToast(`Notifications status: ${res}`);
    }
  });
}
