import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve, snapshotOf, mergeById, hasData } from './syncMerge';

test('snapshot drops functions and device-only keys', () => {
  const s = snapshotOf({ a: 1, session: { userId: 'x' }, hydrated: true, fn: () => 1, entries: [{ id: '1' }] } as any);
  assert.deepEqual(s, { a: 1, entries: [{ id: '1' }] });
});

test('fresh device takes the cloud copy', () => {
  const r = resolve({ entries: [] }, { entries: [{ id: 'r' }], onboarded: true }, { localChangedAt: 5, remoteSavedAt: 9, base: 0, localHasData: false });
  assert.deepEqual(r.state.entries, [{ id: 'r' }]);
  assert.equal(r.push, false);
});

test('local unchanged since last sync → cloud wins (deletions elsewhere respected)', () => {
  const r = resolve({ entries: [{ id: 'a' }, { id: 'b' }] }, { entries: [{ id: 'a' }] }, { localChangedAt: 10, remoteSavedAt: 20, base: 10, localHasData: true });
  assert.deepEqual(r.state.entries, [{ id: 'a' }]);
});

test('cloud unchanged since last sync → keep local and push', () => {
  const r = resolve({ entries: [{ id: 'a' }, { id: 'n' }] }, { entries: [{ id: 'a' }] }, { localChangedAt: 30, remoteSavedAt: 10, base: 10, localHasData: true });
  assert.deepEqual(r.state.entries, [{ id: 'a' }, { id: 'n' }]);
  assert.equal(r.push, true);
});

test('both changed → lists merged by id, newer side wins per id, maps merged', () => {
  const local = { entries: [{ id: 'x', kcal: 2 }, { id: 'l' }], water: { '2026-12-01': 500 }, profile: { name: 'L' } };
  const remote = { entries: [{ id: 'x', kcal: 1 }, { id: 'r' }], water: { '2026-12-02': 750 }, profile: { name: 'R' } };
  const r = resolve(local, remote, { localChangedAt: 50, remoteSavedAt: 40, base: 10, localHasData: true });
  assert.deepEqual((r.state.entries as any[]).map((e) => e.id).sort(), ['l', 'r', 'x']);
  assert.equal((r.state.entries as any[]).find((e) => e.id === 'x').kcal, 2);
  assert.deepEqual(r.state.water, { '2026-12-01': 500, '2026-12-02': 750 });
  assert.equal((r.state.profile as any).name, 'L');
});

test('mergeById and hasData', () => {
  assert.deepEqual(mergeById([{ id: '1', v: 'a' }], [{ id: '1', v: 'b' }, { id: '2', v: 'c' }]), [{ id: '1', v: 'a' }, { id: '2', v: 'c' }]);
  assert.equal(hasData({ onboarded: false, entries: [] }), false);
  assert.equal(hasData({ onboarded: true }), true);
});
