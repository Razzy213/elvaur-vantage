import type { ModeId } from '../types';
import { MODES, getRankTitle } from '../data/modes';
import { MODULE_LIST, MODULES } from '../data/modules';
import { store } from '../core/store';
import { esc } from '../core/utils';
import { sectionIcon } from './helpers';

export function renderNav(): void {
  const mode = store.mode;
  const view = store.view;
  const modeModules = MODULE_LIST.filter((m) => m.m === mode);
  const groups = [...new Set(modeModules.map((m) => m.group))];

  const item = (id: string, title: string, icon: string) =>
    `<button type="button" class="nav-button ${view === id ? 'active' : ''}" data-action="nav" data-id="${id}" title="${esc(title)}" ${
      view === id ? 'aria-current="page"' : ''
    }><span class="nav-icon">${icon}</span><span class="nav-text">${esc(title)}</span></button>`;

  let html = item(
    'dashboard',
    mode === 'chamber' ? 'The Chamber' : `${MODES[mode].name} command`,
    MODES[mode].icon
  );

  for (const group of groups) {
    const key = `${mode}:${group}`;
    const expanded = store.db.navGroups[key] !== false || MODULES[view]?.group === group;
    html += `<details class="command-group" data-group="${esc(key)}" ${expanded ? 'open' : ''}>
      <summary>${esc(group)}<span>⌄</span></summary>
      ${modeModules
        .filter((m) => m.group === group)
        .map((m) => item(m.id, m.shortTitle, sectionIcon(m)))
        .join('')}
    </details>`;
  }

  html += item('clearance', 'Clearance & XP', '⬡');

  const primaryNav = document.getElementById('primaryNav');
  const mobileNav = document.getElementById('mobileNav');
  if (primaryNav) primaryNav.innerHTML = html;
  if (mobileNav) mobileNav.innerHTML = html;

  // Profile & XP card
  const name = store.db.profile.name || 'Vesper';
  const lvl = store.level;
  const rank = getRankTitle(lvl);
  const xp = store.db.xp;
  const nextXp = (Math.floor(xp / 300) + 1) * 300;

  const avatarEl = document.getElementById('agentAvatar');
  const nameEl = document.getElementById('agentName');
  const rankEl = document.getElementById('rankText');
  const xpEl = document.getElementById('xpText');
  const nextEl = document.getElementById('nextRankText');
  const barEl = document.getElementById('railXp');
  const crumbEl = document.getElementById('crumb');

  if (avatarEl) avatarEl.textContent = name.trim().charAt(0).toUpperCase() || 'V';
  if (nameEl) nameEl.textContent = name;
  if (rankEl) rankEl.textContent = `${rank} · Level ${lvl}`;
  if (xpEl) xpEl.textContent = `${xp.toLocaleString()} XP`;
  if (nextEl) nextEl.textContent = `${nextXp.toLocaleString()} XP`;
  if (barEl) barEl.style.width = `${(xp % 300) / 3}%`;
  if (crumbEl) crumbEl.textContent = `VANTAGE / ${MODES[mode].name.toUpperCase()}`;

  // Mode buttons
  document.querySelectorAll<HTMLButtonElement>('.mode-button').forEach((b) => {
    const m = b.dataset.mode as ModeId;
    const isActive = m === mode;
    b.classList.toggle('active', isActive);
    b.setAttribute('aria-pressed', String(isActive));
    const showLevelBadge = store.db.profile.strictClearance && !store.isClearanceReached(m);
    b.innerHTML = `${MODES[m].name}${showLevelBadge ? ` <span class="lock-level">L${MODES[m].level}</span>` : ''}`;
  });

  // Persist collapse/expand state of nav groups
  document.querySelectorAll<HTMLDetailsElement>('.command-group').forEach((details) => {
    details.addEventListener('toggle', () => {
      const grp = details.dataset.group;
      if (!grp) return;
      store.db.navGroups[grp] = details.open;
      store.persist();
    });
  });
}

export function updateClock(): void {
  const el = document.getElementById('clock');
  if (!el) return;
  const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const engine = store.storageEngine === 'idb' ? 'IndexedDB' : store.storageEngine;
  const vaultTag = store.vaultEnabled ? (store.vaultUnlocked ? ' · Vault open' : ' · Vault locked') : '';
  el.textContent = `${time} · ${engine}${vaultTag}`;
}
