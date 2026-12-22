# Security review

A walk through the security checklist of the [technical architecture](Cartizen_Technical_Architecture.md)
(§15), with where each point is enforced and how it is checked. Reviewed 21 December 2026, at the
end of Phase 8. Items marked _at deployment_ depend on the server and are confirmed by the
[smoke test](../infrastructure/scripts/smoke.sh) once it runs against the real address.

## Checklist

| Item                                               | Status          | Where, and how it is checked                                                                                                                                                                                                                 |
| -------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Passwords hashed with Argon2id                     | Done            | `password.service.ts`: Argon2id, 19 MiB memory, 2 passes, 1 lane (the OWASP minimum)                                                                                                                                                         |
| HTTPS for all public endpoints                     | _At deployment_ | TLS at Coolify's proxy. HSTS on every page and API answer; the session cookie has the `__Host-` prefix, so browsers drop it over HTTP. The smoke test checks HSTS on an `https://` address                                                   |
| Secure, HttpOnly, SameSite cookies                 | Done            | `session-cookie.ts`: HttpOnly, SameSite=Lax, Secure and `__Host-` in production                                                                                                                                                              |
| CSRF protection on cookie-authenticated writes     | Done            | A signed CSRF token in `x-csrf-token`, plus an Origin check on every write, public routes included. Integration tests; the smoke test sends a cross-site write and expects 403                                                               |
| Strict CORS allowlist                              | Done            | `CORS_ORIGINS` is the shop's own address in production (`compose.production.yml`)                                                                                                                                                            |
| Schema validation on all inputs                    | Done            | Zod schemas from `packages/contracts` through Nest's global pipe; MCP inputs are strict objects. Bodies over 1 MiB are refused                                                                                                               |
| Rate limits on login, registration, search and MCP | Done            | `@RateLimit` per IP (and per email for login): register 10/h, login 30/15 min and 10/15 min per email, search 600/min, MCP 120/min, plus checkout, payment, cart and token creation. Visitor addresses are taken through exactly two proxies |
| Role and ownership checks on every operation       | Done            | In the services, not only in guards: other people's data is `NOT_FOUND`. Integration tests per module                                                                                                                                        |
| Admin endpoints protected on the server            | Done            | Closed by default (global `AuthGuard`), `@Roles('ADMIN')` on admin controllers. The admin screens only hide what the API already refuses                                                                                                     |
| Secrets outside source control and browser bundles | Done            | Only `.env.example` is tracked; production secrets are Coolify variables. The only build-time variable in the browser bundle is the API address (empty in production). Razorpay's key id is public by design                                 |
| Parameterised SQL                                  | Done            | Prisma, and `$queryRaw` tagged templates only (values become parameters). No `$queryRawUnsafe` or `$executeRawUnsafe` anywhere                                                                                                               |
| Payment webhooks signature-verified                | Done            | HMAC-SHA256 over the raw body, compared in constant time; unsigned webhooks get 401 (smoke test)                                                                                                                                             |
| Checkout and order operations idempotent           | Done            | `Idempotency-Key` on checkout; webhook events stored once; payment reconciliation reuses the webhook path. Concurrency integration tests                                                                                                     |
| Audit logs for admin and agent actions             | Done            | `AuditService.record` in the same transaction as each admin write and agent action; agent entries carry the token                                                                                                                            |
| No sensitive data in logs or error responses       | Done            | Pino redacts credentials, cookies, CSRF and tokens; webhook payloads are never stored or logged; errors use the envelope without stack traces. Alerts carry ids and amounts only                                                             |
| Dependency scanning and regular updates            | Done            | CI: `pnpm audit --prod` and a Trivy scan of all seven images, failing on fixable high or critical flaws. Dependabot opens weekly grouped updates with a 7-day cooldown                                                                       |
| Database and Redis not exposed publicly            | Done            | No published ports in `compose.production.yml`; only the gateway gets a domain. Redis also needs a password                                                                                                                                  |
| Backups encrypted, restore tested                  | Done            | Encrypted with an age public key before upload; the private key stays off the server. CI restores a backup on every push; the [runbook](RUNBOOK.md#test-a-restore-monthly) has the monthly test on the real server                           |

## Also in place

- Containers run as unprivileged users; the Node images have no npm or other package manager.
- Security headers on pages: `X-Frame-Options: DENY`, `frame-ancestors 'none'`,
  `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`. The API uses Helmet with its
  default content security policy in production. Swagger is off in production (smoke test).
- MCP: access tokens work on `/mcp` only, are stored as hashes, expire, and have scopes. Agents
  never see addresses, and can't place orders: a person confirms in the shop. Stored text that
  reaches agents is marked as untrusted.
- Razorpay live keys are refused at startup; the shop runs in test mode only.

## Known limits

| Limit                                                       | Why it is accepted, or what would fix it                                                                           |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| No email verification, password reset or two-factor sign-in | Needs an email provider; out of the MVP                                                                            |
| Changing the password doesn't revoke agent access tokens    | The owner revokes tokens separately; the UI says so                                                                |
| The page content security policy doesn't restrict scripts   | Next.js inline scripts need nonces, which make every page dynamic. Frames, plugins and the base URL are restricted |
| Agents authenticate with copied tokens                      | OAuth for MCP is the planned upgrade                                                                               |
| Scans pass only on fixable flaws (`--ignore-unfixed`)       | Flaws without a release can't be acted on; they are reported in the CI log and picked up by the weekly rebuilds    |
