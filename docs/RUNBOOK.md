# Runbook

What to do when something needs a person. Setup is in [deployment](DEPLOYMENT.md). Commands that
start with `docker compose` run on the server, in the folder where Coolify keeps the resource's
compose file; Coolify's terminal on a container works too.

## Is it working?

```bash
infrastructure/scripts/smoke.sh https://shop.example.com   # from anywhere; read-only
curl https://shop.example.com/health/ready                  # database and Redis status
```

- Container state, health and logs are in Coolify, per service. Logs are JSON (Pino) with a
  `reqId`; the same id is returned to clients in `x-request-id` and in every error body, so a
  customer's error message leads to its log line.
- Docker keeps 5 × 10 MB of logs per container (`logging` in the compose file). Older lines are
  dropped.

## Monitoring

Set up once per server; none of it needs code:

| What                                     | How                                                                                                |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Containers stopping, restarting, failing | Coolify → Notifications (email, Discord, Slack, Telegram…); enable container and deployment events |
| CPU, memory and disk                     | Coolify → Servers → Sentinel and Charts. Check disk regularly: Docker images and logs grow         |
| The site from outside                    | An uptime check on `https://shop.example.com/health/ready` (any uptime service)                    |
| Backups stop                             | `BACKUP_HEARTBEAT_URL` to a heartbeat service that alerts when pings stop (expect one a day)       |
| Money needs a person                     | `ALERT_WEBHOOK_URL`; see [payments](#a-payment-needs-manual-attention)                             |

Turn on Coolify's automated Docker cleanup, so old images don't fill the disk.

## Roll back a release

1. In Coolify, redeploy the previous commit (Deployments → the last good one → Redeploy), or revert
   the commit on `main` and deploy.
2. The database is **not** rolled back. Migrations are written to be backward-compatible (see
   [releasing](DEPLOYMENT.md#releasing-changes)), so the previous code runs on the newer schema.
3. Only if a migration destroyed or corrupted data: [restore](#restore-the-database) the backup that
   the failed deployment took just before migrating (the newest one from before it).

## Restore the database

Restoring replaces data written since the backup. Put the shop in maintenance first (stop the `web`
and `api` services in Coolify), so nothing is written meanwhile.

```bash
docker compose exec backup backup list                     # names are UTC times
read -rs BACKUP_AGE_IDENTITY && export BACKUP_AGE_IDENTITY # paste the AGE-SECRET-KEY… line
docker compose exec -e BACKUP_AGE_IDENTITY -e FORCE=1 backup \
  sh -c 'backup restore cartizen-20261221T030000Z.dump.age "$DATABASE_URL"'
docker compose exec redis redis-cli FLUSHDB                # cached catalogue
```

Then start `api` and `web` again and run the smoke test. `FORCE=1` is needed because the database
has tables; without it the restore refuses. The restore is a single transaction: if it fails,
nothing changed.

### Lost server

1. Set up a new server and deploy as in [deployment](DEPLOYMENT.md), with the same settings (the
   same backup bucket and prefix). The first deployment creates an empty database, backs it up and
   migrates it.
2. Stop `web` and `api`, restore the newest backup as above (`latest` works as the name), start
   them again.
3. Point the domain at the new server.

Sessions survive (they are in the database); Redis holds only cache and rate-limit counters.

## Test a restore (monthly)

A backup that was never restored is a hope. This restores the newest backup into a scratch
database on the same server, compares row counts with the live database, and drops it. The shop
keeps running.

```bash
read -rs BACKUP_AGE_IDENTITY && export BACKUP_AGE_IDENTITY
docker compose exec -e BACKUP_AGE_IDENTITY backup backup verify
```

CI does the same on every push, against a throwaway stack. Write down the date of each manual test.

## A payment needs manual attention

The API logs `Payment needs manual attention` (and posts to `ALERT_WEBHOOK_URL`) when money and our
records disagree. The alert names the outcome and the payment id; look the payment up in the admin
order screen and in the Razorpay dashboard.

| Outcome           | Meaning                                     | What to do                                     |
| ----------------- | ------------------------------------------- | ---------------------------------------------- |
| `AMOUNT_MISMATCH` | Razorpay captured a different amount        | Refund it in Razorpay; the customer pays again |
| `EXTRA_PAYMENT`   | A second payment for an order that was paid | Refund the extra payment in Razorpay           |
| `REFUND_FAILED`   | A refund Razorpay was asked for failed      | Retry the refund in the Razorpay dashboard     |

Missed webhooks need nothing: the API asks Razorpay about unconfirmed payments after 5, 10, 20,
40 minutes and so on for three days, and treats a capture it finds exactly like its webhook. Late
payments for expired orders are refunded automatically.

## Rotate a secret

Change it in Coolify and redeploy.

- `AUTH_SECRET`: signs CSRF tokens; everyone has to reload, sessions stay.
- `POSTGRES_PASSWORD`: the database keeps the old password, which was set when its volume was
  created. First change it inside Postgres
  (`docker compose exec postgres psql -U cartizen -c "ALTER USER cartizen PASSWORD '…'"`), then in
  Coolify, then redeploy.
- `REDIS_PASSWORD`, Razorpay keys, backup keys: change and redeploy.
- The age key: make a new pair, set the new public key, redeploy. Keep the old private key as long
  as backups made with it are kept (`BACKUP_KEEP_DAYS`).

A leaked agent access token is revoked by its owner in Account → Access tokens, and stops working
at once. Tokens are stored as hashes only. Signing out or changing the password does not revoke
them.

## Common problems

| Symptom                                     | Look at                                                                                   |
| ------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Deployment hangs, `backup` unhealthy        | `backup` logs: wrong bucket keys or endpoint. Nothing new starts until a backup succeeds  |
| Deployment fails at `migrate`               | `migrate` logs. The old release keeps running; fix the migration and deploy again         |
| "No available server" from Coolify          | The gateway's domain needs the `:8080` suffix                                             |
| Sign-in works but pages send you to sign-in | `SITE_URL` doesn't match the address in the browser                                       |
| Every visitor is rate-limited at once       | Another proxy (e.g. Cloudflare) in front: raise `TRUST_PROXY_HOPS` by one per extra proxy |
| Disk full                                   | Coolify's Docker cleanup; `docker system df`; Postgres volume size                        |
