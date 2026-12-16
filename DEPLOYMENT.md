# Deployment

Axiom is a standard Next.js 15 app with PostgreSQL. It needs:

1. a **PostgreSQL** database,
2. a **Node 20+ server with a persistent disk** for uploaded images (or replace `lib/uploads/service.ts` with an S3/R2 adapter, see below),
3. HTTPS in front of it. In production the session cookie is `Secure` and uses the `__Host-` prefix.

## Environment variables

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | ✓ | Postgres connection string. Use a dedicated DB role that owns only this database. |
| `APP_ORIGIN` | ✓ | Public origin, e.g. `https://axiom.example.com`. Used by the CSRF origin check. |
| `AUTH_SECRET` | ✓ | `openssl rand -hex 32`. HMAC pepper for code lookup and IP hashing. **Rotating it invalidates every access code.** |
| `ADMIN_PIN` | seed only | 8–16 digits, read only by `npm run db:seed` / `npm run admin:set-pin`. Don't leave it in the running server's environment. |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | optional | Default model `gpt-4o`. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | optional | Default model `gemini-2.5-flash`. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | optional | Default model `claude-sonnet-5-5`. |
| `MEMORY_PROVIDER` | optional | `openai`, `gemini` or `anthropic` for background memory extraction. |
| `UPLOAD_DIR` | ✓ | Absolute path on a persistent volume. |
| `MAX_UPLOAD_MB` | optional | Default 8, hard cap 25. |
| `CRON_SECRET` | recommended | Protects `/api/cron/weekly-reset`. |

Set the model variables to whichever current model IDs your accounts can use. All three must be vision-capable for image analysis.

## Option A: Docker / any VPS (recommended)

```bash
cp .env.example .env    # fill in APP_ORIGIN, AUTH_SECRET, provider keys, CRON_SECRET
export POSTGRES_PASSWORD=$(openssl rand -hex 16)
docker compose up -d --build              # runs migrations on start
docker compose exec app npm run admin:set-pin
```

Put a TLS reverse proxy (Caddy, nginx, Traefik) in front of port 3000. It must forward `X-Forwarded-For` and must not buffer `text/event-stream` (for nginx: `proxy_buffering off;`). The app already sends `X-Accel-Buffering: no`.

Weekly reset and cleanup (hourly is plenty):

```cron
5 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://axiom.example.com/api/cron/weekly-reset
```

Balances also reset lazily on each user's next request, so a missed cron run never gives anyone wrong credits. The cron mainly keeps the admin statistics current and prunes orphan uploads and expired sessions.

## Option B: Managed platforms (Render, Railway, Fly.io)

- Build command: `npm ci && npm run build`
- Start command: `npx prisma migrate deploy && npm start`
- Attach a persistent volume and point `UPLOAD_DIR` at it.
- Once the service is up, run `npm run admin:set-pin` in its shell.
- Add the cron call above with the platform's scheduler.

## Option C: Vercel

Most of the app works, including the provided `vercel.json` cron. Vercel sends `Authorization: Bearer $CRON_SECRET` automatically when `CRON_SECRET` is set. However, serverless functions have **no persistent disk**, so before deploying there:

- replace `storeImage` / `loadImage` / `deleteImage` in `src/lib/uploads/service.ts` with an object-storage implementation (S3, R2, Vercel Blob, private bucket); the rest of the code only uses those three functions,
- use a pooled Postgres URL (Neon, Supabase, Prisma Accelerate),
- check that your plan's function duration allows long answers (`maxDuration = 300` is set on `/api/chat`).

## Database operations

- Apply migrations: `npm run db:migrate` (`prisma migrate deploy`).
- Create a migration during development: `npm run db:migrate:dev -- --name <change>`.
- Back up Postgres regularly. The credit ledger (`credit_transactions`) is append-only and is the audit trail.

## Hardening checklist

- [ ] HTTPS only; `APP_ORIGIN` matches the public URL exactly.
- [ ] Strong `AUTH_SECRET`, stored in the platform's secret manager.
- [ ] `ADMIN_PIN` removed from the runtime environment after seeding; use at least 10 digits.
- [ ] `ENABLE_MOCK_PROVIDER` unset (it is ignored in production anyway).
- [ ] The database is not reachable from the internet; the app connects with a least-privilege role.
- [ ] `UPLOAD_DIR` is on a volume that is **not** served by the web server.
- [ ] Provider API keys have spending limits configured in each vendor's console.
- [ ] Cron job configured; check **Admin → Activity** for `login_failed` spikes.
