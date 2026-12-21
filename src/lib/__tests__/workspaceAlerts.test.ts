import assert from 'node:assert/strict';
import test from 'node:test';
import { deprecationAlerts, readAlertSettings, workspaceAlertsKey, type AlertSettings } from '../workspaceAlerts.ts';
import type { TimelineEvent } from '../updateTimeline.ts';

const active: AlertSettings = { status: 'active', dismissed: [] };
const slug = 'watched-model';
const watched = new Set([slug, 'reactivated-model']);
const deprecated = new Set([slug, 'other-model']);
const now = new Date(2026, 11, 21, 12);

function revision(id: string, date: string, overrides: Partial<TimelineEvent> = {}): TimelineEvent {
  return {
    id, date, category: 'deprecation', title: 'Catalog status change', detail: '',
    modelSlug: slug, dateLabel: 'Catalog revision',
    sourceUrl: 'https://github.com/ZmLone/promptbill-online/commit/3d4c381f86614995dfc520f4ed59ffaa7a183f1c',
    ...overrides,
  };
}

test('alerts require current deprecation, watched relevance and a recent documented revision', () => {
  const match = revision('match', '2026-11-22');
  const events = [
    revision('stale', '2026-11-21'),
    revision('future', '2026-12-22'),
    revision('invalid', '2026-11-31'),
    revision('unsourced', '2026-12-20', { sourceUrl: undefined }),
    revision('unverified', '2026-12-20', { dateLabel: 'Rate observed' }),
    revision('unrelated', '2026-12-20', { category: 'endpoint' }),
    revision('other', '2026-12-20', { modelSlug: 'other-model' }),
    revision('reactivated', '2026-12-20', { modelSlug: 'reactivated-model' }),
    match,
  ];
  assert.deepEqual(deprecationAlerts(events, watched, deprecated, active, now), [match]);
  assert.deepEqual(deprecationAlerts(events, watched, deprecated, { ...active, status: 'off' }, now), []);
  assert.deepEqual(deprecationAlerts(events, watched, deprecated, { ...active, status: 'paused' }, now), []);
});

test('shows the latest revision per model and keeps older copies hidden after dismissal', () => {
  const latest = revision('latest', '2026-12-20');
  const events = [revision('older', '2026-12-14'), latest, latest];
  assert.deepEqual(deprecationAlerts(events, watched, deprecated, active, now), [latest]);
  assert.deepEqual(deprecationAlerts(events, watched, deprecated, { ...active, dismissed: ['latest'] }, now), []);
  assert.deepEqual(deprecationAlerts([...events, revision('new', '2026-12-21')], watched, deprecated, {
    ...active, dismissed: ['latest'],
  }, now).map(event => event.id), ['new']);
});

test('alert consent defaults off and requires valid stored data', () => {
  assert.deepEqual(readAlertSettings({ getItem: () => null }), { status: 'off', dismissed: [] });
  assert.deepEqual(readAlertSettings({ getItem: key => {
    assert.equal(key, workspaceAlertsKey);
    return JSON.stringify({ status: 'paused', dismissed: ['dismissed'] });
  } }), { status: 'paused', dismissed: ['dismissed'] });
  for (const value of ['broken JSON', 'null', '{"status":"on","dismissed":[]}', '{"status":"active","dismissed":[3]}']) {
    assert.throws(() => readAlertSettings({ getItem: () => value }));
  }
  assert.throws(() => readAlertSettings({ getItem() { throw new Error('Blocked'); } }));
});
