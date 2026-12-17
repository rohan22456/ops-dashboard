# Morning Ops Check

A lightweight operations dashboard that helps an operations lead monitor service performance, identify deteriorating services, and review data quality issues.

## Tech Stack

- Node.js 18+
- HTML, CSS and JavaScript
- Node.js built-in test runner
- No external dependencies

## Getting Started

Run the application:

```bash
npm start
```

Open http://localhost:3000 in your browser.

The dataset is stored locally at `data/service-usage.json`, allowing the application to run without an internet connection.

## Running Tests

```bash
npm test
```

All seven unit tests passed during local verification.

## Features

- REST API endpoint: `/api/usage`
- Three actionable KPIs: error rate, request-weighted p95 latency and cost.
- Service and date range filters.
- Automatic alerts for deteriorating services.
- Daily error rate chart.
- Per-service performance table.
- Data quality reporting.

## Key Findings

Across the 30-day dataset:

- Overall error rate: 0.38%
- Request-weighted p95 latency: 151 ms
- Total valid cost: $16,713
- The search service showed significant deterioration, with its error rate increasing from 0.84% to 2.70% and latency increasing from 336 ms to 1,105 ms between the two most recent seven-day periods.

## Data Problems and Handling

| Problem | Handling |
|---|---|
| Duplicate payments-api record on October 12 | Removed the identical duplicate. |
| Conflicting `Payments-API` record on October 19 | Excluded the conflicting record and retained the original record without guessing its intended service. |
| Missing p95 latency values | Retained the records but excluded missing values from latency calculations. |
| Negative search cost of -130.28 on October 9 | Excluded the invalid cost from totals and flagged it. |
| Out-of-order records | Sorted records chronologically. |

The dataset contains 241 original records, of which 239 were retained.

## Implementation Decisions

- Error rate is calculated as total errors divided by total requests rather than averaging daily error rates.
- Aggregated p95 latency uses a request-weighted approximation because percentiles cannot be merged exactly.
- Trend detection compares recent periods to identify deteriorating services. Seven-day windows are used when sufficient data is available.

## Verification

- Application started successfully using `npm start`.
- Dashboard rendered successfully in the browser.
- Service and date range filters were manually tested.
- All seven unit tests passed.

## Known Limitations

- Aggregated p95 latency is an approximation.
- Excluding the invalid negative cost affects the completeness of cost totals.
- The web-gateway service has a missing record on October 19. Missing-day detection is not currently implemented.
- Search and sortable table columns are not implemented.

## One Thing I Would Improve

I would use the underlying request-level latency distribution or mergeable latency histograms to calculate accurate aggregated p95 latency instead of relying on a request-weighted approximation.