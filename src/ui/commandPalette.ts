import type { ModeId } from '../types';
import { MODES, MODE_ORDER } from '../data/modes';
import { MODULE_LIST } from '../data/modules';
import { parseQuickCapture, type ParsedQuickCapture } from '../core/quickCapture';
import { soundscapes } from '../core/soundscapes';
import { store } from '../core/store';
import { esc, today } from '../core/utils';
import { getDisplayTitle, sectionIcon } from './helpers';

export interface PaletteItem {
  group: string;
  icon: string;
  title: string;
  sub: string;
  keywords: string;
  badge?: string;
  highlight?: boolean;
  run: () => void;
}

export interface PaletteActions {
  switchMode: (m: ModeId) => void;
  navigate: (id: string) => void;
  openRecord: (modId: string, rid?: string) => void;
  toggleTimer: () => void;
  toggleSoundscape: () => void;
  openCSVImport: () => void;
  openSettings: () => void;
  openQuickAdd: () => void;
  exportBackup: () => void;
  toggleVault: () => void;
  commitCapture: (parsed: ParsedQuickCapture) => void;
}

let activeIdx = 0;
let filteredItems: PaletteItem[] = [];
let currentActions: PaletteActions | null = null;

function buildAllItems(actions: PaletteActions): PaletteItem[] {
  const items: PaletteItem[] = [];
  const inGhost = store.mode === 'ghost';

  // Core commands
  items.push(
    {
      group: 'Commands',
      icon: '＋',
      title: 'Quick add entry',
      sub: `Open form picker in ${MODES[store.mode].name} — or type "spent 18.50 food groceries"`,
      keywords: 'new create add entry capture',
      run: () => actions.openQuickAdd(),
    },
    {
      group: 'Commands',
      icon: '⇄',
      title: 'Import Bank CSV Statement',
      sub: 'Auto-detect columns, categorize merchants & deduplicate into Capital',
      keywords: 'csv bank import statement n26 revolut sparkasse finance transactions',
      run: () => actions.openCSVImport(),
    },
    {
      group: 'Commands',
      icon: '♪',
      title: soundscapes.playing ? 'Stop Ambient Soundscape' : 'Play Procedural Ambient Soundscape',
      sub: 'Web Audio API synthesizer (Brown Noise / Soft Rain / Warm Drone / Alpha)',
      keywords: 'audio sound soundscape noise rain focus drone binaural music',
      run: () => actions.toggleSoundscape(),
    },
    {
      group: 'Commands',
      icon: '◷',
      title: store.db.timer.running ? 'Pause Focus Timer' : 'Start Focus Timer',
      sub: 'Ghost Pomodoro channel',
      keywords: 'pomodoro timer focus start pause',
      run: () => actions.toggleTimer(),
    },
    {
      group: 'Commands',
      icon: '⚙',
      title: 'Open Profile, AI & Privacy Settings',
      sub: 'Name, currency, BYOK AI key, AES-256 Vault',
      keywords: 'settings profile currency api key ai gemini openai ollama',
      run: () => actions.openSettings(),
    },
    {
      group: 'Commands',
      icon: store.vaultEnabled ? (store.vaultUnlocked ? '🔒' : '🔓') : '🛡',
      title: !store.vaultEnabled
        ? 'Enable AES-256 Vault Encryption'
        : store.vaultUnlocked
          ? 'Lock Encrypted Vault'
          : 'Unlock Encrypted Vault',
      sub: 'Web Crypto API client-side protection',
      keywords: 'vault encrypt decrypt lock unlock security crypto',
      run: () => actions.toggleVault(),
    },
    {
      group: 'Commands',
      icon: '↓',
      title: 'Export Full JSON Backup',
      sub: 'Download complete IndexedDB snapshot',
      keywords: 'backup export json download save',
      run: () => actions.exportBackup(),
    }
  );

  // Modes
  for (const m of MODE_ORDER) {
    const meta = MODES[m];
    items.push({
      group: 'Switch Mode',
      icon: meta.icon,
      title: `Enter ${meta.name}`,
      sub: meta.tag,
      keywords: `mode switch ${m} ${meta.name}`,
      run: () => actions.switchMode(m),
    });
  }

  // Modules (scoped to Ghost when in Ghost)
  const scopedModules = MODULE_LIST.filter((mod) => !inGhost || mod.m === 'ghost');
  for (const mod of scopedModules) {
    items.push({
      group: 'Modules',
      icon: sectionIcon(mod),
      title: mod.title,
      sub: `${MODES[mod.m].name} / ${mod.group}`,
      keywords: `${mod.title} ${mod.shortTitle} ${mod.desc} ${mod.group} ${mod.m}`,
      run: () => {
        if (store.mode !== mod.m) actions.switchMode(mod.m);
        actions.navigate(mod.id);
      },
    });
  }

  // Live records
  for (const mod of scopedModules) {
    for (const r of store.getRecords(mod.id)) {
      if (r.encrypted && !store.vaultUnlocked) continue;
      const vals = store.getVisibleValues(r);
      const title = getDisplayTitle(r);
      const summary = Object.values(vals).join(' · ').slice(0, 90);
      items.push({
        group: 'Records',
        icon: sectionIcon(mod),
        title,
        sub: `${MODES[mod.m].name} / ${mod.shortTitle}`,
        keywords: `${title} ${summary} ${mod.title}`,
        run: () => {
          if (store.mode !== mod.m) actions.switchMode(mod.m);
          actions.navigate(mod.id);
          actions.openRecord(mod.id, r.id);
        },
      });
    }
  }

  return items;
}

function renderPaletteList(): void {
  const listEl = document.getElementById('paletteList');
  if (!listEl) return;

  if (!filteredItems.length) {
    listEl.innerHTML =
      '<div class="quiet-empty" style="text-align:center">No matching commands. Try natural-language capture: <code>spent 18.50 food groceries</code> or <code>task call dentist tomorrow high</code>.</div>';
    return;
  }

  let html = '';
  let lastGroup = '';
  filteredItems.forEach((item, i) => {
    if (item.group !== lastGroup) {
      html += `<div class="palette-group">${esc(item.group)}</div>`;
      lastGroup = item.group;
    }
    html += `<button type="button" class="palette-item ${i === activeIdx ? 'active' : ''} ${
      item.highlight ? 'palette-capture' : ''
    }" role="option" aria-selected="${i === activeIdx}" data-palette-idx="${i}">
      <div class="palette-item-main">
        <span class="palette-item-icon">${item.icon}</span>
        <div style="min-width:0">
          <div class="palette-item-title">${esc(item.title)}</div>
          <div class="palette-item-sub">${esc(item.sub)}</div>
        </div>
      </div>
      ${item.badge ? `<span class="badge">${esc(item.badge)}</span>` : ''}
    </button>`;
  });
  listEl.innerHTML = html;

  const activeEl = listEl.querySelector<HTMLElement>('.palette-item.active');
  activeEl?.scrollIntoView({ block: 'nearest' });
}

export function isPaletteOpen(): boolean {
  const el = document.getElementById('palette');
  return Boolean(el && !el.hidden);
}

export function openPalette(actions: PaletteActions): void {
  currentActions = actions;
  const palette = document.getElementById('palette');
  const backdrop = document.getElementById('paletteBackdrop');
  const input = document.getElementById('paletteInput') as HTMLInputElement | null;
  if (!palette || !backdrop || !input) return;

  palette.hidden = false;
  backdrop.hidden = false;
  input.value = '';
  input.placeholder = 'Search, or type: "spent 18.50 food groceries" · "task ship roadmap high tomorrow" · "sleep 7.5"';
  activeIdx = 0;

  const all = buildAllItems(actions);
  filteredItems = all.slice(0, 24);
  renderPaletteList();
  input.focus();
}

export function closePalette(): void {
  const palette = document.getElementById('palette');
  const backdrop = document.getElementById('paletteBackdrop');
  if (palette) palette.hidden = true;
  if (backdrop) backdrop.hidden = true;
}

export function initPaletteListeners(actions: PaletteActions): void {
  currentActions = actions;
  const input = document.getElementById('paletteInput') as HTMLInputElement | null;
  const list = document.getElementById('paletteList');
  const backdrop = document.getElementById('paletteBackdrop');

  backdrop?.addEventListener('click', closePalette);

  input?.addEventListener('input', () => {
    if (!currentActions) return;
    const raw = input.value.trim();
    const q = raw.toLowerCase();
    const all = buildAllItems(currentActions);

    const parsed = parseQuickCapture(raw, today(), store.mode);
    const captureItem: PaletteItem[] = parsed
      ? [
          {
            group: 'Instant Natural-Language Capture',
            icon: '⚡',
            title: parsed.title,
            sub: parsed.summary,
            badge: `${parsed.badge} ↵`,
            keywords: raw,
            highlight: true,
            run: () => currentActions?.commitCapture(parsed),
          },
        ]
      : [];

    const matched = q
      ? all
          .filter((item) =>
            `${item.title} ${item.sub} ${item.keywords}`.toLowerCase().includes(q)
          )
          .slice(0, 26)
      : all.slice(0, 24);

    filteredItems = [...captureItem, ...matched];
    activeIdx = 0;
    renderPaletteList();
  });

  input?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredItems.length) {
        activeIdx = (activeIdx + 1) % filteredItems.length;
        renderPaletteList();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredItems.length) {
        activeIdx = (activeIdx - 1 + filteredItems.length) % filteredItems.length;
        renderPaletteList();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = filteredItems[activeIdx];
      if (chosen) {
        closePalette();
        chosen.run();
      }
    }
  });

  list?.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-palette-idx]');
    if (!btn) return;
    const idx = Number(btn.dataset.paletteIdx);
    const chosen = filteredItems[idx];
    if (chosen) {
      closePalette();
      chosen.run();
    }
  });
}
