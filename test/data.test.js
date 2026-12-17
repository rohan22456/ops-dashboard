'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { clean, summarize, trend } = require('../lib/data');

const row = (date, service, o = {}) => ({ date, service, region: 'r', requests: 1000, errors: 10, p95_ms: 100, cost_usd: 10, ...o });

test('exact duplicate rows are dropped', () => {
  const r = clean([row('2026-10-01', 'a'), row('2026-10-01', 'a')]);
  assert.equal(r.rows.length, 1);
  assert.equal(r.issues[0].type, 'duplicate_dropped');
});

test('differently-cased name is normalized when it does not collide', () => {
  const r = clean([row('2026-10-01', 'Payments-API')]);
  assert.equal(r.rows[0].service, 'payments-api');
});

test('a mislabelled row that collides never overwrites the genuine one', () => {
  const r = clean([row('2026-10-01', 'Payments-API', { requests: 999999 }), row('2026-10-01', 'payments-api')]);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].requests, 1000);
  assert.equal(r.issues[0].type, 'conflict_dropped');
});

test('null p95 and negative cost become null and are excluded from aggregates', () => {
  const r = clean([row('2026-10-01', 'a', { p95_ms: null }), row('2026-10-02', 'a', { cost_usd: -5, p95_ms: 200 })]);
  const s = summarize(r.rows);
  assert.equal(s.p95Ms, 200);
  assert.equal(s.costUsd, 10);
  assert.equal(s.costGaps, 1);
});

test('rows are sorted by date even if the input is not', () => {
  const r = clean([row('2026-10-02', 'a'), row('2026-10-01', 'a')]);
  assert.deepEqual(r.rows.map((x) => x.date), ['2026-10-01', '2026-10-02']);
});

test('error rate is total errors / total requests, not an average of daily rates', () => {
  const s = summarize([row('d1', 'a', { requests: 100, errors: 50 }), row('d2', 'a', { requests: 900, errors: 0 })]);
  assert.equal(s.errorRate, 0.05);
});

test('trend flags a service whose errors and latency jump', () => {
  const rows = [];
  for (let i = 1; i <= 14; i++) {
    const bad = i > 7;
    rows.push(row(`2026-10-${String(i).padStart(2, '0')}`, 'a', { errors: bad ? 60 : 10, p95_ms: bad ? 900 : 200 }));
  }
  assert.deepEqual(trend(rows).worse, ['error rate', 'p95 latency']);
});
