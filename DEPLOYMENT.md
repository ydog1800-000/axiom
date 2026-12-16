# Deployment

Axiom is a standard Next.js 15 app with PostgreSQL. It needs:

1. a **PostgreSQL** database,
2. a **Node 20+ server**. Uploaded images are stored in the database by default; set `UPLOAD_DIR` to keep them on a persistent disk instead,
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
| `UPLOAD_DIR` | optional | Absolute path on a persistent volume. Unset → images are stored in Postgres (`uploaded_file_data`). |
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

## Free: Render + Neon

1. Create a free project at [neon.tech](https://neon.tech) and copy its connection string (`postgresql://…?sslmode=require`).
2. Render → **New → Blueprint** → pick this repository. `render.yaml` sets up a free web service.
3. Fill in `DATABASE_URL` (the Neon string), `ADMIN_PIN` and any AI keys you have, then **Apply**.
4. `APP_ORIGIN` defaults to Render's `RENDER_EXTERNAL_URL`; set it only if you add a custom domain.

Free services sleep after 15 minutes idle, so the first request then takes about a minute. Without a cron job, weekly credits still reset lazily on each user's next request.

## Option B: Managed platforms (Render, Railway, Fly.io)

- Build command: `npm ci && npm run build`
- Start command: `npx prisma migrate deploy && npm start`
- Optionally attach a persistent volume and point `UPLOAD_DIR` at it (otherwise images go into Postgres).
- Once the service is up, run `npm run admin:set-pin` in its shell.
- Add the cron call above with the platform's scheduler.

## Option C: Vercel

Most of the app works, including the provided `vercel.json` cron. Vercel sends `Authorization: Bearer $CRON_SECRET` automatically when `CRON_SECRET` is set. However, serverless functions have **no persistent disk**, so before deploying there:

- leave `UPLOAD_DIR` unset so images are stored in Postgres (or swap `src/lib/uploads/service.ts` for object storage),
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
- [ ] If `UPLOAD_DIR` is set, it is on a volume that is **not** served by the web server.
- [ ] Provider API keys have spending limits configured in each vendor's console.
- [ ] Cron job configured; check **Admin → Activity** for `login_failed` spikes.
