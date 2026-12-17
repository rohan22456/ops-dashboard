'use strict';
// Data cleaning + aggregation. No I/O, so it is easy to test.

const CANONICAL = /^[a-z0-9-]+$/;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function clean(rawRows) {
  const issues = [];
  const note = (type, r, detail) => issues.push({ type, date: r.date, service: r.service, detail });
  const kept = new Map(); // "date|service" -> row

  // Canonical service names first, so a mislabelled row can never win a key.
  const rows = [...rawRows].sort((a, b) =>
    Number(CANONICAL.test(String(b.service))) - Number(CANONICAL.test(String(a.service))));

  for (const raw of rows) {
    const r = { ...raw };
    if (typeof r.service !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date || '')) {
      note('dropped_malformed', r, 'missing date or service'); continue;
    }
    if (!isNum(r.requests) || !isNum(r.errors) || r.requests < 0 || r.errors < 0 || r.errors > r.requests) {
      note('dropped_bad_counts', r, 'requests/errors invalid'); continue;
    }
    const name = r.service.trim().toLowerCase();
    const renamed = name !== r.service;
    r.service = name;
    if (!isNum(r.p95_ms) || r.p95_ms < 0) { if (r.p95_ms !== null) note('p95_invalid', r, 'set to missing'); else note('p95_missing', r, 'excluded from latency averages'); r.p95_ms = null; }
    if (!isNum(r.cost_usd) || r.cost_usd < 0) { note('cost_invalid', r, `cost ${r.cost_usd} excluded from cost totals`); r.cost_usd = null; }

    const key = `${r.date}|${name}`;
    const prev = kept.get(key);
    if (prev) {
      const same = ['requests', 'errors', 'p95_ms', 'cost_usd'].every((k) => prev[k] === r[k]);
      note(same ? 'duplicate_dropped' : 'conflict_dropped', r,
        same ? 'exact repeat of an earlier row' : `differs from existing row; kept the first${renamed ? ' (name case differs: ' + raw.service + ')' : ''}`);
      continue;
    }
    if (renamed) note('name_normalized', r, `"${raw.service}" -> "${name}"`);
    kept.set(key, r);
  }
  const out = [...kept.values()].sort((a, b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));
  return { rows: out, issues, rowsIn: rawRows.length };
}

function summarize(rows) {
  let requests = 0, errors = 0, costUsd = 0, pw = 0, pr = 0, costGaps = 0;
  for (const r of rows) {
    requests += r.requests; errors += r.errors;
    if (r.cost_usd === null) costGaps++; else costUsd += r.cost_usd;
    if (r.p95_ms !== null) { pw += r.p95_ms * r.requests; pr += r.requests; }
  }
  return {
    requests, errors, costUsd, costGaps,
    errorRate: requests ? errors / requests : null,   // total errors / total requests, not an average of daily rates
    p95Ms: pr ? pw / pr : null,                        // request-weighted; an approximation (p95s cannot be merged exactly)
  };
}

// Last w days vs the w days before. 7-day windows each hold exactly 2 weekend days,
// so the weekday/weekend volume swing cancels out.
function trend(rows, win = 7) {
  const dates = [...new Set(rows.map((r) => r.date))].sort();
  const w = Math.min(win, Math.floor(dates.length / 2));
  if (w < 3) return null;
  const recentD = new Set(dates.slice(-w)), priorD = new Set(dates.slice(-2 * w, -w));
  const prior = summarize(rows.filter((r) => priorD.has(r.date)));
  const recent = summarize(rows.filter((r) => recentD.has(r.date)));
  const worse = [];
  if (prior.errorRate && recent.errorRate / prior.errorRate >= 1.5 && recent.errorRate - prior.errorRate >= 0.005) worse.push('error rate');
  if (prior.p95Ms && recent.p95Ms / prior.p95Ms >= 1.5 && recent.p95Ms - prior.p95Ms >= 100) worse.push('p95 latency');
  return { windowDays: w, prior, recent, worse };
}

function filter(rows, { service, from, to } = {}) {
  return rows.filter((r) => (!service || r.service === service) && (!from || r.date >= from) && (!to || r.date <= to));
}

function buildReport(cleaned, params = {}) {
  const { rows, issues, rowsIn } = cleaned;
  const sel = filter(rows, params);
  const services = [...new Set(rows.map((r) => r.service))].sort();
  const byDate = new Map();
  for (const r of sel) { if (!byDate.has(r.date)) byDate.set(r.date, []); byDate.get(r.date).push(r); }
  const daily = [...byDate].map(([date, rs]) => ({ date, ...summarize(rs) }));
  const perService = [...new Set(sel.map((r) => r.service))].sort().map((s) => {
    const rs = sel.filter((r) => r.service === s);
    return { service: s, region: rs[0].region, ...summarize(rs), trend: trend(rs) };
  });
  return {
    services,
    range: { min: rows[0] && rows[0].date, max: rows.length && rows[rows.length - 1].date },
    overall: { ...summarize(sel), trend: trend(sel) },
    perService, daily,
    quality: { rowsIn, rowsKept: rows.length, issues },
  };
}

module.exports = { clean, summarize, trend, filter, buildReport };
