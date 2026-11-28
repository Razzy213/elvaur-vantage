import { esc } from '../core/utils';

let hideTimer: number | null = null;

export function showToast(
  message: string,
  action?: { label: string; onClick: () => void }
): void {
  const el = document.getElementById('toast');
  if (!el) return;

  el.innerHTML = `<span>${esc(message)}</span>${
    action ? `<button type="button" class="button" id="toastActionBtn">${esc(action.label)}</button>` : ''
  }`;

  if (action) {
    const btn = document.getElementById('toastActionBtn');
    btn?.addEventListener('click', () => {
      action.onClick();
      el.classList.remove('show');
    });
  }

  el.classList.add('show');
  if (hideTimer !== null) window.clearTimeout(hideTimer);
  hideTimer = window.setTimeout(() => {
    el.classList.remove('show');
  }, action ? 5200 : 3500);
}
