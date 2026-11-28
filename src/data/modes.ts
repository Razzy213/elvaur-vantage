import type { ModeId, ModeMeta } from '../types';

export const MODES: Record<ModeId, ModeMeta> = {
  chamber: {
    id: 'chamber',
    name: 'Chamber',
    icon: '◈',
    level: 1,
    tag: 'Your daily command center',
    heroTitle: 'Know what matters. <em>Move with intent.</em>',
    heroDesc:
      'VANTAGE connects your schedule, projects, habits, reflection, and daily tempo into one calm command layer.',
  },
  recovery: {
    id: 'recovery',
    name: 'Recovery',
    icon: '◌',
    level: 3,
    tag: 'Restore. Explore. Reconnect.',
    heroTitle: 'Reduce the load. <em>Restore capacity.</em>',
    heroDesc:
      'Make room for restorative sleep, unhurried movement, private memories, and an interactive world travel atlas.',
  },
  capital: {
    id: 'capital',
    name: 'Capital',
    icon: '◇',
    level: 7,
    tag: 'Know your money. Build options.',
    heroTitle: 'Direct resources. <em>Expand options.</em>',
    heroDesc:
      'Cashflow trends, budgets, net worth, invoices, debt payoff math, and an AES-256-GCM encrypted vault.',
  },
  ghost: {
    id: 'ghost',
    name: 'Ghost',
    icon: '⌁',
    level: 12,
    tag: 'One target. Deliberate focus.',
    heroTitle: 'Disappear from noise. <em>Return transformed.</em>',
    heroDesc:
      'Only actions connected to your active transformation stay visible. Cross-mode noise is silenced until you return.',
  },
};

export const MODE_ORDER: ModeId[] = ['chamber', 'recovery', 'capital', 'ghost'];

export function getRankTitle(lvl: number): string {
  if (lvl < 4) return 'Agent';
  if (lvl < 7) return 'Sentinel';
  if (lvl < 12) return 'Operative';
  if (lvl < 18) return 'Specialist';
  return 'Architect';
}
