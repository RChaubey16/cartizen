# Deployment

Cartizen runs as one Docker Compose stack, [`compose.production.yml`](../compose.production.yml),
deployed by [Coolify](https://coolify.io) on a VPS. This guide covers the first deployment. Day-to-day
operation (rollback, restore, incidents) is in the [runbook](RUNBOOK.md).

## The stack

```text
Internet ─ HTTPS ─ Coolify's proxy (Traefik, TLS)
                        │
                     gateway (nginx, :8080)        one host: shop.example.com
                     ├── /api/*, /health/*, /mcp ──► api (NestJS, :4000) ──┬─ postgres
                     └── everything else ────────► web (Next.js, :3000) ──┘  └─ redis
   migrate  runs once per deployment, after a fresh backup, then exits
   backup   encrypted pg_dump to S3-compatible storage, every 24 h and on every deployment
```

- **One host for the shop and the API.** The session cookie (`__Host-cartizen_session`) is bound
  to its host, and the shop's pages look for it. So `/api` and `/mcp` are served from the shop's own
  address, through the gateway. Only the gateway gets a domain; nothing else is published.
- **Start order is enforced by Compose:** Postgres → backup (healthy once a backup succeeded) →
  migrate (must exit 0) → API → web → gateway. A failing backup or migration stops the deployment
  before the new API starts, and the old containers keep serving until Coolify replaces them.
- **Visitor addresses** pass through two proxies (Coolify's, then the gateway), so the API runs
  with `TRUST_PROXY_HOPS=2`. Rate limits count visitors, not proxies.

| Image    | Built from                       | Runs as    | Health check           |
| -------- | -------------------------------- | ---------- | ---------------------- |
| api      | `apps/api/Dockerfile`, `api`     | `node`     | `GET /health/ready`    |
| migrate  | `apps/api/Dockerfile`, `migrate` | `node`     | (one-off)              |
| web      | `apps/web/Dockerfile`            | `node`     | `GET /healthz`         |
| gateway  | `infrastructure/gateway`         | `nginx`    | `GET /healthz` via web |
| backup   | `infrastructure/backup`          | `postgres` | last backup < 25 h old |
| postgres | `infrastructure/postgres`        | `postgres` | `pg_isready`           |
| redis    | `infrastructure/redis`           | `redis`    | `redis-cli ping`       |

Every image starts from an official base pinned by version and digest, applies Alpine's security
updates when it is built, and runs as an unprivileged user. Change them deliberately, and let CI scan the result.

## What you need

- **A VPS** with Coolify installed. 2 vCPU and 4 GB of memory is a sensible start: the running
  stack peaked at about 0.6 GB in the [load test](PERFORMANCE.md), and building the web image needs
  more than that. Open only ports 22, 80 and 443; restrict Coolify's dashboard (port 8000) to your
  own address or put it behind its own domain.
- **A domain**, e.g. `shop.example.com`, pointing at the VPS.
- **S3-compatible storage for backups**, on another provider than the VPS (Cloudflare R2,
  Backblaze B2, AWS S3, …). Create a bucket and an access key limited to it.
- **An [age](https://age-encryption.org) key pair for backups.** Make it on your own computer:
  `age-keygen -o cartizen-backup.key`. The public key (`age1…`) goes to Coolify. **The private key
  never goes on the server**: keep it in your password manager, and a second copy offline. Without
  it, backups can't be restored.
- Optional: Razorpay test keys ([payments](PAYMENTS.md)), a Slack or Discord webhook for payment
  alerts, and a heartbeat check (e.g. [healthchecks.io](https://healthchecks.io)) that alerts you
  when backups stop.

## Settings

Set these as environment variables of the Coolify resource. Coolify refuses to deploy while a
required one is empty. Generate each secret separately per environment; use hex (`openssl rand -hex
32`), because the passwords go into connection URLs.

| Variable                                                            | Required | What                                                             |
| ------------------------------------------------------------------- | -------- | ---------------------------------------------------------------- |
| `SITE_URL`                                                          | yes      | The public address, e.g. `https://shop.example.com`              |
| `POSTGRES_PASSWORD`                                                 | yes      | `openssl rand -hex 32`                                           |
| `REDIS_PASSWORD`                                                    | yes      | `openssl rand -hex 32`                                           |
| `AUTH_SECRET`                                                       | yes      | `openssl rand -hex 32`. Changing it signs everyone out           |
| `BACKUP_AGE_RECIPIENT`                                              | yes      | The age public key, `age1…`                                      |
| `BACKUP_S3_ENDPOINT`                                                | yes      | E.g. `https://<account>.r2.cloudflarestorage.com`                |
| `BACKUP_S3_BUCKET`                                                  | yes      | The bucket                                                       |
| `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`            | yes      | The bucket's access key                                          |
| `BACKUP_S3_PROVIDER`, `BACKUP_S3_REGION`                            | no       | rclone provider (`Cloudflare`, `AWS`, `Other`…) and region       |
| `BACKUP_S3_PREFIX`                                                  | no       | Folder in the bucket, default `cartizen`; differ per environment |
| `BACKUP_INTERVAL_HOURS`, `BACKUP_KEEP_DAYS`                         | no       | Default 24 and 30                                                |
| `BACKUP_HEARTBEAT_URL`                                              | no       | Called after every successful backup                             |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | no       | All three or none. Test keys only                                |
| `ALERT_WEBHOOK_URL`                                                 | no       | Slack or Discord webhook for "payment needs manual attention"    |
| `LOG_LEVEL`                                                         | no       | Default `info`                                                   |

## First deployment

1. **Coolify project.** Create a project with two environments, `staging` and `production`. Each
   gets its own resource, domain, secrets, bucket prefix and age key, so nothing is shared.
2. **Resource.** In the environment, add a resource from the GitHub repository, branch `main`,
   build pack **Docker Compose**, compose file `/compose.production.yml`.
3. **Domain.** Coolify lists the services. Give only `gateway` a domain, with the container port as
   a suffix: `https://shop.example.com:8080`. Leave the others empty.
4. **Settings.** Fill in the variables above.
5. **Deploy.** The first build takes several minutes. Then check it from your computer:

   ```bash
   infrastructure/scripts/smoke.sh https://shop.example.com
   ```

6. **Administrator.** Open a terminal on the `api` container in Coolify, and create the account
   (the password stays out of shell history because it is typed after `read`):

   ```sh
   read -rs ADMIN_PASSWORD && export ADMIN_PASSWORD
   ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" node dist/cli/create-admin.js
   ```

7. **Payments.** In the Razorpay dashboard, point the webhook at
   `https://shop.example.com/api/v1/webhooks/razorpay` ([details](PAYMENTS.md)).
8. **Monitoring.** Set up the alerts in the [runbook](RUNBOOK.md#monitoring), and do a first
   [restore test](RUNBOOK.md#test-a-restore-monthly).

### Demo catalogue (staging only)

The seed script **replaces the whole catalogue** and refuses to run when `NODE_ENV=production`. To
fill a staging shop, run it explicitly from the server, in the folder where Coolify keeps the
resource's compose file, then clear the cache:

```bash
docker compose run --rm -e NODE_ENV=development migrate prisma db seed
docker compose exec redis redis-cli FLUSHDB
```

## Releasing changes

Pushing to `main` runs CI: checks, browser tests, and a full start of the production stack with a
backup restore and an image scan. Deploy from Coolify (manually, or with its automatic deployment
on push once CI is trusted). Deploy to staging first; run the smoke test; then production.

Every deployment backs up the database before migrating. Write migrations so that **the previous
release still works against the new schema** (add columns and tables first, remove them a release
later). Then rolling back the code never needs rolling back the database. See
[rollback](RUNBOOK.md#roll-back-a-release).

Coolify replaces the containers of a Compose stack rather than running old and new side by side,
so a deployment has a short interruption.

## Trying the stack locally

```bash
KEEP_STACK=1 infrastructure/ci/test-stack.sh   # builds, starts, seeds, smoke test, backup restore
open http://localhost:8080
docker compose -p cartizen-stacktest down --volumes   # when done
```

It uses throwaway secrets and a stand-in for S3. `infrastructure/scripts/compose-prod.sh` runs the
production file outside Coolify (it removes `exclude_from_hc`, a Coolify-only key that plain
Compose refuses).
