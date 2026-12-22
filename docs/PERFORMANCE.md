# Performance baseline

A first measurement of the public catalogue, to compare later changes against and to set alert
thresholds from. It is a **baseline, not a capacity figure**: everything ran on one laptop, so there
was no network between the load generator, the proxies and the services.

## Method

- **Script:** [`infrastructure/k6/baseline.js`](../infrastructure/k6/baseline.js), k6 1.8.3. Four
  read-only scenarios, one after another, each at a fixed arrival rate:
  - **browse:** a category listing, random sort, 24 per page (`GET /api/v1/products?category=…`)
  - **search:** full-text search for a common word (`GET /api/v1/products?q=…`)
  - **detail:** one product with variants and live stock, the inventory check
    (`GET /api/v1/products/:slug`)
  - **pages:** the product page rendered by Next.js on the server, which itself calls the API
    (`GET /products/:slug`)
- **Target:** the production stack (`compose.production.yml`) through the gateway, as built by
  `infrastructure/ci/test-stack.sh`, with the demo catalogue: 20 categories, 77 products, 447
  variants, 393 reviews.
- Each request carries a different made-up visitor address, as real traffic would, so the
  per-visitor rate limit (600 searches a minute) doesn't measure itself.
- **Machine:** Apple silicon laptop, 10 cores; Docker Desktop with 8 GB of memory. k6 ran in a
  container on the same Docker network. Nothing else was run during the measurements.
- Date: 21 December 2026, commit after `09799a6`.

## Results

### 50 requests a second per scenario, 60 s each

| Scenario | Requests | p50    | p95     | p99     | Max     | Errors |
| -------- | -------- | ------ | ------- | ------- | ------- | ------ |
| browse   | 3,001    | 6.9 ms | 9.6 ms  | 11.3 ms | 18.4 ms | 0      |
| search   | 3,001    | 7.1 ms | 9.8 ms  | 11.1 ms | 16.2 ms | 0      |
| detail   | 3,001    | 4.9 ms | 6.7 ms  | 9.1 ms  | 29.3 ms | 0      |
| pages    | 3,001    | 7.2 ms | 11.4 ms | 14.5 ms | 57.3 ms | 0      |

### 200 requests a second per scenario, 30 s each

| Scenario | p50    | p95     | p99     | Max     | Errors |
| -------- | ------ | ------- | ------- | ------- | ------ |
| browse   | 2.3 ms | 4.7 ms  | 6.4 ms  | 13.9 ms | 0      |
| search   | 2.4 ms | 4.4 ms  | 5.9 ms  | 32.3 ms | 0      |
| detail   | 2.1 ms | 4.4 ms  | 6.3 ms  | 18.7 ms | 0      |
| pages    | 3.4 ms | 10.5 ms | 39.5 ms | 76.3 ms | 0      |

24,008 requests, none failed. Peak use during this run, sampled every 5 s with `docker stats`
(100% is one core):

| Service  | CPU peak | Memory peak |
| -------- | -------- | ----------- |
| web      | 85%      | 296 MiB     |
| postgres | 55%      | 60 MiB      |
| api      | 50%      | 166 MiB     |
| gateway  | 6%       | 9 MiB       |
| redis    | 3%       | 9 MiB       |

Latency is lower at 200 a second than at 50 because the processes stay warm between requests.

## What it says

- **The web server is the first limit.** Rendering a product page costs more than any API call,
  and the Next.js server is one Node process. At about 200 page views a second it used most of one
  core. More web replicas, or caching rendered catalogue pages, are the levers when needed; stock
  and prices are read live on purpose, so any cache must keep them out.
- **Search and stock reads are cheap** at this catalogue size: the trigger-maintained search vector
  and the indexes do their work. Postgres stayed near half a core.
- On a 2 vCPU VPS, expect lower throughput and higher latency than here: network hops, slower cores
  and the other services sharing them. Run the same script against staging to get real numbers.

## Running it

```bash
KEEP_STACK=1 infrastructure/ci/test-stack.sh
docker run --rm -i --network cartizen-stacktest_default -e BASE_URL=http://gateway:8080 \
  grafana/k6:1.8.3 run - < infrastructure/k6/baseline.js
# heavier: -e RATE=200 -e DURATION=30s
```

Against staging, use `-e BASE_URL=https://staging.example.com` without `--network`. Coolify's
proxy records your real address, so the made-up ones don't count there and every request is yours:
the browse and search scenarios stop at the rate limit of 600 a minute (keep `RATE` under 10).
Never run it against production.
