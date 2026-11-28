import './styles/tokens.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/map.css';

import type { ModeId } from './types';
import { MODES } from './data/modes';
import { HOBBY_IDEAS } from './data/hobbies';
import { LESSONS } from './data/lessons';
import { MODULES, getRecordTitle } from './data/modules';
import {
  buildCapitalCSV,
  computeUpcomingPayments,
  validateBackupPayload,
} from './core/analytics';
import { askHandler } from './core/handler';
import { playHarmonicChime, sendBrowserNotification } from './core/notifications';
import type { ParsedQuickCapture } from './core/quickCapture';
import { soundscapes } from './core/soundscapes';
import { store } from './core/store';
import { dateShift, downloadFile, today, uid } from './core/utils';
import { closePalette, initPaletteListeners, isPaletteOpen, openPalette } from './ui/commandPalette';
import { openBankCSVImportDrawer } from './ui/csvImportDrawer';
import { challengeDayText, formatTimerDigits, renderClearanceView, renderDashboard } from './ui/dashboard';
import {
  closeDrawer,
  isDrawerOpen,
  openDrawer,
  openInvoicePreview,
  openMapPinEditor,
  openQuickAddDrawer,
  openRecordEditor,
  openRepaymentDrawer,
  openSettingsDrawer,
  openVaultSetupDrawer,
  openVaultUnlockDrawer,
  openWidgetPicker,
  saveRecordFromForm,
} from './ui/drawer';
import { btn } from './ui/helpers';
import { renderNav, updateClock } from './ui/nav';
import { hydrateRenderedBlobs, renderSectionView, sectionUI } from './ui/sections';
import { bindSoundscapeWidget, handleSoundscapeAction } from './ui/soundscapeWidget';
import { showToast } from './ui/toast';
import { bindRecoveryMap, handleMapAction } from './ui/worldMap';

let breathRunning = false;
let breathStart = 0;
let breathElapsed = 0;
let breathTimer: number | null = null;

function stopBreathing(): void {
  if (!breathRunning) return;
  breathElapsed += Date.now() - breathStart;
  breathRunning = false;
  if (breathTimer !== null) {
    window.clearInterval(breathTimer);
    breathTimer = null;
  }
}

function activateMode(nextMode: ModeId): void {
  if (!store.canEnterMode(nextMode)) {
    const meta = MODES[nextMode];
    openDrawer(
      'Clearance required',
      `<span class="mode-emblem">${meta.icon}</span>
      <h2>${meta.name} unlocks at Level ${meta.level}.</h2>
      <p>You are currently Level ${store.level} (${store.db.xp} XP). Strict Clearance gating is enabled in your workspace settings.</p>
      <div class="button-row">
        ${btn('Switch to Explorer Access', 'toggle-strict', '', true)}
        ${btn('View Clearance', 'nav', 'data-id="clearance"')}
      </div>`
    );
    return;
  }

  stopBreathing();
  store.db.views[store.mode] = store.view;
  store.db.mode = nextMode;
  store.view = store.db.views[nextMode] || 'dashboard';
  if (store.view === 'clearance') store.view = 'dashboard';
  store.persist();
  closeDrawer();
  render();
  document.getElementById('primaryNav')?.scrollTo({ top: 0 });
  showToast(`${MODES[nextMode].name} mode active`);
}

function navigate(targetId: string): void {
  stopBreathing();
  store.view = targetId;
  store.db.views[store.mode] = targetId;
  document.getElementById('mobileNav')?.classList.remove('open');
  document.getElementById('mobileMenu')?.setAttribute('aria-expanded', 'false');
  store.persist();
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function exportBackupJSON(): void {
  downloadFile(
    `elvaur-vantage-backup-${today()}.json`,
    JSON.stringify(store.db, null, 2),
    'application/json'
  );
  showToast('Full JSON backup exported');
}

function exportHostsBlocklist(): void {
  const rows = store.getRecords('blocking');
  const lines = [
    '# ELVAUR VANTAGE — Ghost Focus Guard Blocklist',
    `# Generated ${today()}`,
    ...rows.map((r) => {
      const host = String(r.values['Website or app'] || '').replace(/^https?:\/\//, '').split('/')[0].trim();
      return host ? `127.0.0.1 ${host}\n127.0.0.1 www.${host}` : '';
    }),
  ].filter(Boolean);
  downloadFile('elvaur-ghost-blocklist.txt', `${lines.join('\n')}\n`, 'text/plain');
  showToast('Blocklist exported for OS / hosts blocker');
}

function toggleFocusTimer(): void {
  const t = store.db.timer;
  if (t.running) {
    t.remaining = Math.max(0, Math.ceil((t.end - Date.now()) / 1000));
    t.running = false;
  } else {
    t.running = true;
    t.end = Date.now() + t.remaining * 1000;
  }
  store.persist();
  render();
}

function toggleVaultQuick(): void {
  if (!store.vaultEnabled) {
    openVaultSetupDrawer(render);
  } else if (store.vaultUnlocked) {
    store.lockVault();
    render();
    showToast('🔒 Vault locked — keys cleared from memory');
  } else {
    openVaultUnlockDrawer(render);
  }
}

function commitQuickCapture(parsed: ParsedQuickCapture): void {
  const list = store.getRecords(parsed.moduleId);
  list.unshift({
    id: uid(),
    values: { ...parsed.values },
    done: false,
    created: today(),
  });
  store.earnXP(`capture-${parsed.moduleId}-${Date.now()}`, 30);
  store.persist();
  render();
  showToast(`⚡ ${parsed.title} (${parsed.badge})`);
}

const paletteActions = {
  switchMode: activateMode,
  navigate,
  openRecord: openRecordEditor,
  toggleTimer: toggleFocusTimer,
  toggleSoundscape: () => {
    const playing = soundscapes.toggle();
    render();
    showToast(playing ? `♪ Ambient soundscape active (${soundscapes.preset})` : 'Ambient soundscape stopped');
  },
  openCSVImport: () => openBankCSVImportDrawer(render),
  openSettings: () => openSettingsDrawer(render),
  openQuickAdd: openQuickAddDrawer,
  exportBackup: exportBackupJSON,
  toggleVault: toggleVaultQuick,
  commitCapture: commitQuickCapture,
};

async function handleAIQuery(message: string): Promise<void> {
  const trimmed = message.trim();
  if (!trimmed) return;
  const mode = store.mode;
  store.db.chats[mode] = store.db.chats[mode] ?? [];
  store.db.chats[mode]!.push({ role: 'user', text: trimmed, timestamp: new Date().toISOString() });
  store.persist();
  render();
  const chatEl = document.getElementById('chat');
  if (chatEl) chatEl.scrollTop = chatEl.scrollHeight;

  const { text, providerLabel } = await askHandler(trimmed, store.db);
  store.db.chats[mode]!.push({
    role: 'assistant',
    text,
    timestamp: new Date().toISOString(),
    provider: providerLabel,
  });
  store.persist();
  render();
  const updatedChat = document.getElementById('chat');
  if (updatedChat) updatedChat.scrollTop = updatedChat.scrollHeight;
}

function bindDynamicForms(): void {
  const aiForm = document.getElementById('aiForm') as HTMLFormElement | null;
  if (aiForm) {
    aiForm.onsubmit = (e) => {
      e.preventDefault();
      const msg = String(new FormData(aiForm).get('message') ?? '');
      void handleAIQuery(msg);
    };
  }

  const reserveForm = document.getElementById('reserveForm') as HTMLFormElement | null;
  if (reserveForm) {
    reserveForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(reserveForm);
      store.db.emergency = {
        expenses: Number(fd.get('expenses')) || 0,
        months: Number(fd.get('months')) || 6,
        current: Number(fd.get('current')) || 0,
      };
      store.persist();
      render();
      showToast('Emergency reserve target updated');
    };
  }

  const challengeForm = document.getElementById('challengeForm') as HTMLFormElement | null;
  if (challengeForm) {
    challengeForm.addEventListener('input', () => {
      const fd = new FormData(challengeForm);
      store.db.challengeDraft = {
        target: String(fd.get('target') ?? ''),
        days: Number(fd.get('days')) || 30,
        start: String(fd.get('start') ?? today()),
        why: String(fd.get('why') ?? ''),
        milestones: String(fd.get('milestones') ?? ''),
      };
      store.persist();
    });
    challengeForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(challengeForm);
      store.db.challenge = {
        target: String(fd.get('target') ?? '').trim(),
        days: Math.max(7, Math.min(90, Number(fd.get('days')) || 30)),
        start: String(fd.get('start') ?? today()),
        why: String(fd.get('why') ?? '').trim(),
        milestones: String(fd.get('milestones') ?? '').trim(),
      };
      delete store.db.challengeDraft;
      store.persist();
      render();
      showToast('Transformation plan activated');
    };
  }

  const timerForm = document.getElementById('timerForm') as HTMLFormElement | null;
  if (timerForm) {
    timerForm.onsubmit = (e) => {
      e.preventDefault();
      const fd = new FormData(timerForm);
      store.db.focusMinutes = Math.max(1, Number(fd.get('focus')) || 25);
      store.db.breakMinutes = Math.max(1, Number(fd.get('break')) || 5);
      store.db.timer = {
        phase: 'focus',
        remaining: store.db.focusMinutes * 60,
        running: false,
        end: 0,
      };
      store.persist();
      render();
      showToast('Focus & break intervals updated');
    };
  }

  const importForm = document.getElementById('importForm') as HTMLFormElement | null;
  if (importForm) {
    importForm.onsubmit = async (e) => {
      e.preventDefault();
      const fileInput = document.getElementById('importFile') as HTMLInputElement | null;
      const file = fileInput?.files?.[0];
      if (!file || file.size > 30_000_000) {
        showToast('Choose a JSON backup smaller than 30 MB.');
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        showToast('Invalid JSON file.');
        return;
      }
      const check = validateBackupPayload(parsed);
      if (!check.valid) {
        showToast(check.error || 'Unsupported backup file.');
        return;
      }
      openDrawer(
        'Restore JSON backup',
        `<h2>Replace current workspace data?</h2>
        <p>Validated v${check.version} backup containing <strong>${check.recordCount} records</strong>. Export your current workspace first if you want to keep it.</p>
        <div class="button-row">
          ${btn('Restore backup', 'confirm-import', '', true)}
          ${btn('Export current first', 'export-json')}
        </div>`
      );
      const confirmBtn = document.querySelector<HTMLButtonElement>('[data-action="confirm-import"]');
      if (confirmBtn) {
        confirmBtn.onclick = async () => {
          const obj = parsed as Record<string, unknown>;
          const records = obj.records as Record<string, unknown[]>;
          for (const id of Object.keys(MODULES)) {
            store.db.records[id] = Array.isArray(records[id]) ? (records[id] as typeof store.db.records[string]) : [];
          }
          if (typeof obj.xp === 'number') store.db.xp = obj.xp;
          if (typeof obj.mode === 'string' && obj.mode in MODES) store.db.mode = obj.mode as ModeId;
          store.view = 'dashboard';
          await store.persistNow();
          closeDrawer();
          render();
          showToast('Backup restored successfully');
        };
      }
    };
  }

  // Inline quick-add task form
  const inlineForm = document.getElementById('inlineTaskForm') as HTMLFormElement | null;
  if (inlineForm) {
    inlineForm.onsubmit = (e) => {
      e.preventDefault();
      const modId = inlineForm.dataset.id;
      if (!modId || !MODULES[modId]) return;
      const mod = MODULES[modId];
      const title = String(new FormData(inlineForm).get('title') ?? '').trim();
      if (!title) return;
      const values: Record<string, string | number> = { [mod.fields[0].label]: title };
      const prio = mod.fields.find((f) => f.label === 'Priority');
      if (prio) values.Priority = prio.opts[0] ?? 'Medium';
      if (mod.fields.some((f) => f.label === 'Due')) values.Due = today();
      if (mod.fields.some((f) => f.label === 'Frequency')) values.Frequency = 'Daily';
      store.getRecords(modId).unshift({
        id: uid(),
        values,
        done: false,
        created: today(),
      });
      store.persist();
      render();
    };
  }

  // Notebook autosave
  const writing = document.querySelector<HTMLFormElement>('.writing-form');
  if (writing) {
    writing.querySelector('input, textarea')?.setAttribute('required', '');
    writing.addEventListener('input', () => {
      const key = `${writing.dataset.id}:${writing.dataset.rid || 'new'}`;
      const entries = [...new FormData(writing)].filter(([, v]) => typeof v === 'string') as Array<[string, string]>;
      store.db.writingDrafts[key] = Object.fromEntries(entries);
      store.persist();
    });
  }

  // Tracker date & ledger filters
  const trackerDate = document.getElementById('trackerDate') as HTMLInputElement | null;
  if (trackerDate) {
    trackerDate.onchange = () => {
      sectionUI.date = trackerDate.value || today();
      render();
    };
  }

  const accFilter = document.getElementById('ledgerAccount') as HTMLSelectElement | null;
  if (accFilter) {
    accFilter.onchange = () => {
      sectionUI.account = accFilter.value;
      render();
    };
  }

  const typeFilter = document.getElementById('ledgerType') as HTMLSelectElement | null;
  if (typeFilter) {
    typeFilter.onchange = () => {
      sectionUI.type = typeFilter.value;
      render();
    };
  }

  // Mood & energy sliders
  const moodInput = document.getElementById('mood') as HTMLInputElement | null;
  const moodVal = document.getElementById('moodValue');
  if (moodInput && moodVal) {
    moodInput.oninput = () => {
      moodVal.textContent = ['', 'Low', 'Quiet', 'Steady', 'Good', 'Great'][Number(moodInput.value)] ?? 'Steady';
    };
  }

  const energyInput = document.getElementById('energy') as HTMLInputElement | null;
  const energyVal = document.getElementById('energyValue');
  if (energyInput && energyVal) {
    energyInput.oninput = () => {
      energyVal.textContent = `${energyInput.value}/5`;
    };
  }
}

export function render(): void {
  document.body.dataset.mode = store.mode;
  renderNav();
  updateClock();

  const viewsEl = document.getElementById('views');
  if (!viewsEl) return;

  const activeMod = MODULES[store.view];
  const mainContent =
    store.view === 'dashboard'
      ? renderDashboard()
      : store.view === 'clearance'
        ? renderClearanceView()
        : activeMod && activeMod.m === store.mode
          ? renderSectionView(activeMod)
          : renderDashboard();

  viewsEl.innerHTML = `
    <div class="utility-bar">
      <button type="button" class="palette-trigger" data-action="open-palette">
        <span>⌕</span>
        <span>${store.mode === 'ghost' ? 'Search Ghost or run a command…' : 'Search modules, records, or run a command…'}</span>
        <kbd>⌘ K</kbd>
      </button>
      <div class="utility-actions">
        ${soundscapes.playing ? btn('♪ Stop audio', 'sound-stop') : ''}
        ${store.vaultEnabled ? btn(store.vaultUnlocked ? '🔓 Vault' : '🔒 Vault', 'vault-toggle') : ''}
        ${btn('⚙ Settings', 'settings')}
        ${btn('+ Quick add', 'quick', '', true)}
      </div>
    </div>
    <div class="view">${mainContent}</div>
    <footer class="app-footer">
      <span>ELVAUR / VANTAGE v4 · LOCAL-FIRST OS</span>
      <span>One operative. Four ways forward.</span>
      <div class="footer-actions">
        ${btn('Backup JSON', 'export-json')}
      </div>
    </footer>
  `;

  bindDynamicForms();
  bindSoundscapeWidget();
  bindRecoveryMap({
    onPinEdit: openMapPinEditor,
    onRerender: render,
  });
  void hydrateRenderedBlobs();
}

function handleActionClick(e: MouseEvent): void {
  const el = (e.target as Element).closest<HTMLElement>('[data-action]');
  if (!el) return;

  const action = el.dataset.action ?? '';
  const id = el.dataset.id ?? '';
  const rid = el.dataset.rid ?? '';
  const modeArg = el.dataset.mode as ModeId | undefined;

  if (
    handleMapAction(action, el, {
      onPinEdit: openMapPinEditor,
      onRerender: render,
    })
  ) {
    return;
  }

  if (handleSoundscapeAction(action, el, render)) {
    return;
  }

  switch (action) {
    case 'import-bank-csv':
      openBankCSVImportDrawer(render);
      break;
    case 'open-palette':
      openPalette(paletteActions);
      break;
    case 'nav':
      if (MODULES[id] && MODULES[id].m !== store.mode) {
        activateMode(MODULES[id].m);
      }
      closeDrawer();
      navigate(id);
      break;
    case 'mode':
      if (modeArg && modeArg in MODES) activateMode(modeArg);
      break;
    case 'toggle-strict':
      store.db.profile.strictClearance = !store.db.profile.strictClearance;
      store.persist();
      closeDrawer();
      render();
      showToast(
        store.db.profile.strictClearance
          ? 'Strict XP Clearance gating enabled'
          : 'Explorer Access enabled — all 4 modes open'
      );
      break;
    case 'quick':
      openQuickAddDrawer();
      break;
    case 'widgets':
      openWidgetPicker(render);
      break;
    case 'settings':
      openSettingsDrawer(render, el.dataset.tab);
      break;
    case 'add':
      openRecordEditor(id, rid || undefined);
      break;
    case 'log-selected-day':
      openRecordEditor(id);
      {
        const form = document.getElementById('recordForm') as HTMLFormElement | null;
        const dateInput = form?.elements.namedItem('Date') as HTMLInputElement | null;
        if (dateInput) dateInput.value = sectionUI.date;
      }
      break;
    case 'complete': {
      const r = store.getRecords(id).find((item) => item.id === rid);
      if (!r) break;
      r.done = !r.done;
      if (r.done) {
        r.completedAt = today();
        const xpRes = store.earnXP(`done-${rid}`);
        if (xpRes.earned) {
          showToast(xpRes.leveledUp ? `Level ${xpRes.newLevel} reached!` : '+60 XP · Progress logged');
        }
      }
      store.persist();
      render();
      break;
    }
    case 'habit': {
      const r = store.getRecords(id).find((item) => item.id === rid);
      if (!r) break;
      r.checks = r.checks ?? [];
      if (r.checks.includes(today())) {
        r.checks = r.checks.filter((d) => d !== today());
      } else {
        r.checks.push(today());
        const xpRes = store.earnXP(`habit-${rid}-${today()}`);
        if (xpRes.earned) {
          showToast(xpRes.leveledUp ? `Level ${xpRes.newLevel} reached!` : '+60 XP · Habit logged');
        }
      }
      store.persist();
      render();
      break;
    }
    case 'habit-day': {
      const r = store.getRecords(id).find((item) => item.id === rid);
      const day = el.dataset.date;
      if (!r || !day) break;
      r.checks = r.checks ?? [];
      if (r.checks.includes(day)) {
        r.checks = r.checks.filter((d) => d !== day);
      } else {
        r.checks.push(day);
        const xpRes = store.earnXP(`habit-${rid}-${day}`);
        if (xpRes.earned) {
          showToast(xpRes.leveledUp ? `Level ${xpRes.newLevel} reached!` : '+60 XP · Check-in logged');
        }
      }
      store.persist();
      render();
      break;
    }
    case 'delete': {
      const removed = store.deleteRecord(id, rid);
      if (!removed) break;
      render();
      showToast(`Deleted “${getRecordTitle(removed)}”`, {
        label: 'Undo',
        onClick: () => {
          if (store.undoLastDelete()) {
            render();
            showToast('Entry restored');
          }
        },
      });
      break;
    }
    case 'close':
      closeDrawer();
      break;
    case 'checkin': {
      const moodEl = document.getElementById('mood') as HTMLInputElement | null;
      const energyEl = document.getElementById('energy') as HTMLInputElement | null;
      store.db.checkins[today()] = {
        mood: Number(moodEl?.value || 3),
        energy: Number(energyEl?.value || 3),
        saved: true,
      };
      const xpRes = store.earnXP(`checkin-${today()}`);
      store.persist();
      render();
      showToast(xpRes.earned ? '+60 XP · Daily check-in recorded' : 'Daily check-in updated');
      break;
    }
    case 'prompt':
      void handleAIQuery(el.dataset.text ?? '');
      break;
    case 'month':
      sectionUI.monthOffset += Number(el.dataset.delta || 0);
      render();
      break;
    case 'day':
      openRecordEditor(id);
      {
        const form = document.getElementById('recordForm') as HTMLFormElement | null;
        const dateInput = form?.elements.namedItem('Date') as HTMLInputElement | null;
        if (dateInput && el.dataset.date) dateInput.value = el.dataset.date;
      }
      break;
    case 'tracker-range':
      sectionUI.days = Number(el.dataset.days || 30);
      render();
      break;
    case 'tracker-date':
      sectionUI.date = dateShift(Number(el.dataset.step || 0), sectionUI.date);
      render();
      break;
    case 'task-filter':
      sectionUI.taskFilter = (el.dataset.value as 'Open' | 'Done' | 'All') || 'Open';
      render();
      break;
    case 'page':
      sectionUI.note[id] = rid;
      render();
      break;
    case 'new-page':
      sectionUI.note[id] = null;
      render();
      break;
    case 'project-stage': {
      const r = store.getRecords(id).find((item) => item.id === rid);
      if (!r) break;
      const nextPct = Number(el.dataset.progress || 0);
      r.values['Progress %'] = nextPct;
      r.done = nextPct === 100;
      if (r.done) {
        r.completedAt = today();
        store.earnXP(`project-${rid}`);
      }
      store.persist();
      render();
      break;
    }
    case 'place-status': {
      const r = store.getRecords('vacation').find((item) => item.id === rid);
      if (r && el.dataset.status) {
        r.values.Status = el.dataset.status;
        store.persist();
        render();
      }
      break;
    }
    case 'repay':
      openRepaymentDrawer(rid, render);
      break;
    case 'invoice':
      openInvoicePreview(rid);
      break;
    case 'print':
      window.print();
      break;
    case 'lesson':
      sectionUI.lessonIndex = Number(el.dataset.index || 0);
      render();
      break;
    case 'answer': {
      const idx = sectionUI.lessonIndex;
      const chosen = Number(el.dataset.index);
      const fb = document.getElementById('answerFeedback');
      if (chosen === LESSONS[idx].answerIndex) {
        if (!store.db.lessons.includes(idx)) store.db.lessons.push(idx);
        const xpRes = store.earnXP(`lesson-${idx}`);
        store.persist();
        el.classList.add('selected');
        if (fb) fb.textContent = 'Correct! Lesson completed — progress saved.';
        if (xpRes.earned) showToast('+60 XP · Academy lesson mastered');
      } else if (fb) {
        fb.textContent = 'Not quite — review the short concept above and try again.';
      }
      break;
    }
    case 'draft-plan': {
      const form = document.getElementById('challengeForm') as HTMLFormElement | null;
      const targetEl = form?.elements.namedItem('target') as HTMLInputElement | null;
      const msEl = form?.elements.namedItem('milestones') as HTMLTextAreaElement | null;
      if (!targetEl?.value.trim()) {
        showToast('Name your big target first.');
        break;
      }
      const target = targetEl.value.trim();
      if (msEl) {
        msEl.value = `Quarter 1: Establish baseline for ${target} and lock in daily floor.\nQuarter 2: Ship first verifiable milestone and attach progress evidence.\nQuarter 3: Audit friction points and tighten weekly workload.\nQuarter 4: Complete final deliverable and export debrief report.`;
        msEl.dispatchEvent(new Event('input', { bubbles: true }));
      }
      showToast('Milestones drafted — customize and activate');
      break;
    }
    case 'timer-toggle':
      toggleFocusTimer();
      break;
    case 'timer-reset':
      store.db.timer = {
        remaining: store.db.focusMinutes * 60,
        running: false,
        end: 0,
        phase: 'focus',
      };
      store.persist();
      render();
      break;
    case 'breath': {
      const orb = document.getElementById('breathOrb');
      const label = document.getElementById('breathLabel');
      if (breathRunning) {
        stopBreathing();
        if (label) label.textContent = 'Paused';
        orb?.classList.remove('breathing');
      } else {
        breathRunning = true;
        breathStart = Date.now();
        orb?.classList.add('breathing');
        if (label) label.textContent = 'Breathe in';
        breathTimer = window.setInterval(() => {
          const liveLabel = document.getElementById('breathLabel');
          if (!liveLabel) {
            stopBreathing();
            return;
          }
          liveLabel.textContent = Math.floor((Date.now() - breathStart) / 4000) % 2 ? 'Breathe out' : 'Breathe in';
        }, 250);
      }
      break;
    }
    case 'breath-log': {
      if (!breathStart && !breathElapsed) {
        showToast('Begin a breathing session first.');
        break;
      }
      const totalMs = breathElapsed + (breathRunning ? Date.now() - breathStart : 0);
      stopBreathing();
      breathStart = 0;
      breathElapsed = 0;
      store.getRecords('breathing').unshift({
        id: uid(),
        created: today(),
        done: true,
        completedAt: today(),
        values: {
          Session: 'Guided breathing',
          Date: today(),
          Minutes: Math.max(0.1, Math.round(totalMs / 6000) / 10),
        },
      });
      store.earnXP(`breath-${today()}`);
      store.persist();
      render();
      showToast('Breathing session logged');
      break;
    }
    case 'hobby-next': {
      sectionUI.hobbyIndex = (sectionUI.hobbyIndex + 1) % HOBBY_IDEAS.length;
      const idea = HOBBY_IDEAS[sectionUI.hobbyIndex];
      const nameEl = document.getElementById('hobbyName');
      const descEl = document.getElementById('hobbyDesc');
      if (nameEl) nameEl.textContent = idea.title;
      if (descEl) descEl.textContent = idea.desc;
      break;
    }
    case 'hobby-save': {
      const idea = HOBBY_IDEAS[sectionUI.hobbyIndex % HOBBY_IDEAS.length];
      store.getRecords('hobbies').unshift({
        id: uid(),
        created: today(),
        done: false,
        values: { Activity: idea.title, Status: 'Curious', Notes: idea.desc },
      });
      store.persist();
      render();
      showToast(`Saved “${idea.title}” to your hobby shelf`);
      break;
    }
    case 'export-csv':
      downloadFile(`elvaur-capital-${today()}.csv`, buildCapitalCSV(store.db.records), 'text/csv;charset=utf-8');
      showToast('Capital CSV exported (formula-safe)');
      break;
    case 'export-json':
      exportBackupJSON();
      break;
    case 'export-hosts':
      exportHostsBlocklist();
      break;
    case 'export-report': {
      const c = store.db.challenge;
      const content = [
        'ELVAUR — GHOST TRANSFORMATION DEBRIEF',
        '',
        `Operative: ${store.db.profile.name}`,
        `Target: ${c?.target || 'Not set'}`,
        `Arc: ${challengeDayText()}`,
        `Why: ${c?.why || ''}`,
        '',
        'Milestones:',
        c?.milestones || '',
        '',
        `Completed missions: ${store.getRecords('gmissions').filter((r) => r.done).length}`,
        `Focus sessions: ${store.getRecords('sessions').length}`,
        `Evidence artifacts: ${store.getRecords('evidence').map((r) => getRecordTitle(r)).join(', ') || 'None'}`,
      ].join('\n');
      downloadFile(`elvaur-ghost-debrief-${today()}.txt`, content, 'text/plain');
      showToast('Ghost debrief downloaded');
      break;
    }
    case 'vault-setup':
      openVaultSetupDrawer(render);
      break;
    case 'vault-unlock':
      openVaultUnlockDrawer(render);
      break;
    case 'vault-lock':
      store.lockVault();
      closeDrawer();
      render();
      showToast('🔒 Vault locked');
      break;
    case 'vault-toggle':
      toggleVaultQuick();
      break;
    case 'reset-clean':
      void store.resetWorkspace(false).then(() => {
        closeDrawer();
        render();
        showToast('Workspace cleared — starting fresh');
      });
      break;
    case 'reset-demo':
      void store.resetWorkspace(true).then(() => {
        closeDrawer();
        render();
        showToast('Sample workspace loaded');
      });
      break;
  }
}

function timerTick(): void {
  const t = store.db.timer;
  if (t.running && Date.now() >= t.end) {
    if (t.phase === 'focus') {
      store.getRecords('sessions').unshift({
        id: uid(),
        created: today(),
        done: true,
        completedAt: today(),
        values: {
          Title: store.db.challenge?.target || 'Focus sprint',
          Date: today(),
          Minutes: store.db.focusMinutes,
          Completed: 'Focus interval completed automatically.',
        },
      });
      store.earnXP(`session-${t.end}`);
      t.phase = 'break';
      t.remaining = store.db.breakMinutes * 60;
      t.end = Date.now() + t.remaining * 1000;
      if (store.db.profile.soundEnabled) playHarmonicChime('focus-done');
      sendBrowserNotification(
        'ELVAUR VANTAGE · Focus complete',
        `Great sprint! Your ${store.db.breakMinutes}-minute break has started.`,
        store.db.profile.notificationsEnabled
      );
      showToast('Focus sprint complete · Scheduled break started');
    } else {
      t.phase = 'focus';
      t.remaining = store.db.focusMinutes * 60;
      t.running = false;
      if (store.db.profile.soundEnabled) playHarmonicChime('break-done');
      sendBrowserNotification(
        'ELVAUR VANTAGE · Break complete',
        'Ready to start your next focus interval.',
        store.db.profile.notificationsEnabled
      );
      showToast('Break complete · Ready when you are');
    }
    store.persist();
    if (store.view === 'focus' || store.view === 'dashboard') render();
  }

  const display = document.getElementById('timerDisplay');
  if (display) display.textContent = formatTimerDigits();
}

function checkReminders(): void {
  const now = Date.now();
  const candidates: Array<{ key: string; text: string }> = [];

  if (store.mode !== 'ghost') {
    for (const modId of ['calendar', 'outdoor']) {
      for (const r of store.getRecords(modId)) {
        const at = String(r.values.Time || r.values['Reminder time'] || '');
        if (!at) continue;
        const dateStr = String(r.values.Date || today());
        const offsetMin = Number(r.values['Remind minutes before'] || 0);
        const stamp = new Date(`${dateStr}T${at}`).getTime() - offsetMin * 60_000;
        if (now >= stamp && now - stamp < 60_000) {
          candidates.push({ key: `${modId}-${r.id}-${dateStr}-${at}`, text: getRecordTitle(r) });
        }
      }
    }
    if (store.mode === 'capital') {
      for (const p of computeUpcomingPayments(store.db.records)) {
        if (p.date <= today()) {
          candidates.push({ key: `pay-${p.moduleId}-${p.title}-${p.date}`, text: `Payment due: ${p.title}` });
        }
      }
    }
  } else {
    for (const r of store.getRecords('gmissions')) {
      if (!r.done && r.values.Due === today()) {
        candidates.push({ key: `ghost-${r.id}-${today()}`, text: getRecordTitle(r) });
      }
    }
  }

  const next = candidates.find((c) => !store.db.notified.includes(c.key));
  if (next) {
    store.db.notified.push(next.key);
    store.persist();
    showToast(`Reminder · ${next.text}`);
    sendBrowserNotification('ELVAUR VANTAGE', next.text, store.db.profile.notificationsEnabled);
  }
}

async function bootstrap(): Promise<void> {
  await store.init();

  // Global unified event delegation
  document.addEventListener('click', handleActionClick);

  document.addEventListener('submit', (e) => {
    const form = e.target as HTMLFormElement;
    if (form.id === 'recordForm') {
      e.preventDefault();
      void saveRecordFromForm(form, render).catch(() =>
        showToast('Attachment could not be saved. Try a smaller file.')
      );
    }
  });

  document.querySelectorAll<HTMLButtonElement>('.mode-button').forEach((b) => {
    b.addEventListener('click', () => {
      const m = b.dataset.mode as ModeId;
      if (m) activateMode(m);
    });
  });

  document.getElementById('profileCardBtn')?.addEventListener('click', () => openSettingsDrawer(render));
  document.getElementById('drawerClose')?.addEventListener('click', closeDrawer);
  document.getElementById('drawerBackdrop')?.addEventListener('click', closeDrawer);

  document.getElementById('mobileMenu')?.addEventListener('click', () => {
    const nav = document.getElementById('mobileNav');
    if (!nav) return;
    nav.classList.toggle('open');
    document.getElementById('mobileMenu')?.setAttribute('aria-expanded', String(nav.classList.contains('open')));
  });

  document.getElementById('mobilePalette')?.addEventListener('click', () => openPalette(paletteActions));

  initPaletteListeners(paletteActions);

  // Keyboard shortcuts & focus trap
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (isPaletteOpen()) {
        closePalette();
      } else {
        if (isDrawerOpen()) closeDrawer();
        openPalette(paletteActions);
      }
      return;
    }

    if (e.key === 'Escape') {
      if (isPaletteOpen()) closePalette();
      if (isDrawerOpen()) closeDrawer();
      document.getElementById('mobileNav')?.classList.remove('open');
      return;
    }

    if (e.key === 'Tab' && isDrawerOpen()) {
      const drawer = document.getElementById('drawer');
      if (!drawer) return;
      const focusables = [
        ...drawer.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href]'),
      ].filter((el) => !el.hasAttribute('disabled') && !el.hidden);
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  });

  // Register offline-first PWA Service Worker (production)
  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      void navigator.serviceWorker.register('./sw.js').catch(() => undefined);
    });
  }

  render();
  window.setInterval(updateClock, 30_000);
  window.setInterval(timerTick, 1_000);
  window.setInterval(checkReminders, 30_000);
}

void bootstrap();
