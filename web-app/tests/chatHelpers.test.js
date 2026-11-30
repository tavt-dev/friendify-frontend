import { expect, it } from 'vitest';
import { normalizeMessage, mergeChatMessage, reconcileMessageSnapshot } from '../src/utils/chatHelpers';

it('identifies the sender despite the shared broadcast me flag', () => {
  expect(normalizeMessage({ id: 'm', me: false, sender: { userId: 'a' } }, 'a').me).toBe(true);
  expect(normalizeMessage({ id: 'm', me: true, sender: { userId: 'b' } }, 'a').me).toBe(false);
});
it('acknowledges only one matching optimistic send', () => {
  const pending = ['one', 'two', 'one'].map((message, index) => ({ id: `temp-${index}`, message, me: true, pending: true }));
  const result = mergeChatMessage(pending, { id: 'server', message: 'one', me: true });
  expect(result.filter(message => message.pending).map(message => message.message)).toEqual(['two', 'one']);
  expect(result).toHaveLength(3);
});
it('updates existing messages without duplicates and removes deleted messages', () => {
  const message = { id: 'm', message: 'old', me: false };
  const updated = { ...message, message: 'edited', eventType: 'UPDATED' };
  const result = mergeChatMessage(mergeChatMessage([message], updated), updated);
  expect(result).toHaveLength(1);
  expect(result[0].message).toBe('edited');
  expect(mergeChatMessage(result, { id: 'm', eventType: 'DELETED' })).toEqual([]);
});

it('retains messages received while an older history snapshot was loading', () => {
  const old = { id: 'old', message: 'history' };
  const received = { id: 'new', message: 'received during load', me: false };
  const result = reconcileMessageSnapshot([old], [old, received], [received]);
  expect(result.map(message => message.id)).toEqual(['old', 'new']);
});
it('does not resurrect deleted messages or undo edits from a slow history response', () => {
  const snapshot = [{ id: 'deleted', message: 'old' }, { id: 'edited', message: 'old' }];
  const events = [{ id: 'deleted', eventType: 'DELETED' }, { id: 'edited', message: 'new', eventType: 'UPDATED' }];
  expect(reconcileMessageSnapshot(snapshot, [], events)).toEqual([
    expect.objectContaining({ id: 'edited', message: 'new' }),
  ]);
});
it('keeps unsaved optimistic messages when history finishes loading', () => {
  const pending = { id: 'temp', message: 'sending', pending: true, me: true };
  expect(reconcileMessageSnapshot([], [pending], [])).toEqual([pending]);
});
