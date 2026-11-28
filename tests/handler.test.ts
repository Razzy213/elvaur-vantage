import { describe, expect, it } from 'vitest';
import { buildLocalHandlerReply } from '../src/core/handler';
import { createDefaultDB } from '../src/core/store';

describe('The Handler · Local Intelligence Engine', () => {
  it('calculates savings targets and checks feasibility against live available cash', () => {
    const db = createDefaultDB(true);
    db.mode = 'capital';
    const reply = buildLocalHandlerReply('How do I save 2400 in 6 months?', db);
    expect(reply).toContain('400');
    expect(reply).toMatch(/covers this target|short/i);
  });

  it('surfaces live budget overruns in Capital mode', () => {
    const db = createDefaultDB(true);
    db.mode = 'capital';
    // Home budget is 1100 and seeded Home expense is 1120 -> overrun of 20
    const reply = buildLocalHandlerReply('budget review', db);
    expect(reply).toContain('Home');
    expect(reply).toContain('over limit');
  });

  it('returns live priority and readiness briefing in Chamber mode', () => {
    const db = createDefaultDB(true);
    db.mode = 'chamber';
    const reply = buildLocalHandlerReply('Plan my day', db);
    expect(reply).toContain('Readiness');
    expect(reply).toContain('open task');
  });

  it('provides minimum-day floor referencing the active Ghost challenge', () => {
    const db = createDefaultDB(true);
    db.mode = 'ghost';
    const reply = buildLocalHandlerReply('I feel tired, give me a minimum day', db);
    expect(reply).toContain('Ship a calm, high-craft personal system');
    expect(reply).toContain('5 minutes');
  });
});
