import type { AuditLogEntry } from '@cartizen/contracts';
import { expect, it } from '@jest/globals';
import { auditSummary, auditTitle } from './audit';

const entry = (action: string, metadata: Record<string, unknown> = {}): AuditLogEntry => ({
  id: '01a29361-d2c5-7771-92fd-b77ebf4614f2',
  action,
  entityType: 'x',
  entityId: 'x',
  entityLabel: null,
  metadata,
  actor: null,
  agent: null,
  requestId: null,
  createdAt: '2026-12-20T10:00:00.000Z',
});

it('names status changes by where they lead', () => {
  const published = entry('product.status_change', { from: 'DRAFT', to: 'ACTIVE' });
  expect(auditTitle(published)).toBe('Product published');
  expect(auditSummary(published)).toBe('Draft → Active');
});

it('sums up a stock change', () => {
  const adjusted = entry('inventory.adjust', { delta: -2, quantityAfter: 4, reason: 'DAMAGE' });
  expect(auditSummary(adjusted)).toBe('−2 · Damage · 6 → 4');
});

it('falls back to readable words for actions it doesn’t know', () => {
  expect(auditTitle(entry('gift_card.create'))).toBe('Gift card create');
  expect(auditSummary(entry('gift_card.create'))).toBe('');
});
