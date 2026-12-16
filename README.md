# Axiom

A public mathematics learning site with a private, PIN-protected multi-model AI workspace behind it.

- **Public site** (`/`, `/practice`, `/topics/*`): minimalist white maths site with KaTeX equations, six topics and five interactive exercises (equation trainer, fraction visualiser, Pythagoras explorer, prime sieve, 60-second arithmetic sprint). No AI branding.
- **Hidden entry**: the final **7** in the hero's worked example (`x = 7`) is an ordinary-looking span; clicking it opens the PIN screen at `/workspace`.
- **PIN screen**: dark keypad UI. One input accepts either the **administrator PIN** or a member's **12-digit access code**.
- **AI workspace** (`/workspace/chat`): ChatGPT, Gemini and Claude through their official SDKs, streaming Markdown/code/LaTeX, history, copy/regenerate, image analysis, long-term memory and credits.
- **Admin dashboard** (`/workspace/admin`): overview and charts, user creation with code issuance, credit tools, code lifecycle, activity logs and configurable pricing.

> The hidden 7 hides the entrance; it is not what keeps it safe. Anyone who knows the URL `/workspace` sees the PIN screen. Every protected page and API checks a hashed credential and a server-side session.

---

## Quick start (local)

Requirements: Node 20+ (tested on 22), PostgreSQL 14+ (tested on 16).

```bash
cp .env.example .env            # then edit it (see below)
npm install
npx prisma migrate deploy       # creates the schema
npm run db:seed                 # creates the admin from ADMIN_PIN and stores default settings
npm run dev                     # http://localhost:3000
```

Minimum `.env`:

```dotenv
DATABASE_URL="postgresql://user:pass@localhost:5432/axiom?schema=public"
APP_ORIGIN="http://localhost:3000"
AUTH_SECRET="<openssl rand -hex 32>"
ADMIN_PIN="<8–16 digits>"       # used only by the seed script; remove it afterwards
OPENAI_API_KEY=""               # any of the three keys you have
GEMINI_API_KEY=""
ANTHROPIC_API_KEY=""
```

If a provider key is missing, that model is shown as **Unavailable — API key not configured** and the server refuses requests for it (HTTP 503). Nothing is faked.

To change the admin PIN later: `npm run admin:set-pin` (prompts with hidden input). This also signs out every admin session.

### Using it

1. Open `/`, click the **7** in the worked example, then enter the admin PIN.
2. **Create user**: enter first/last name, credits per week, an optional initial balance, an optional expiry date and notes, then click **CREATE USER**. The 12-digit code is shown **once** (only its hash is stored), so copy it and give it to the user.
3. The user clicks the 7 (or opens `/workspace`), enters the code and lands in the chat.

---

## Architecture

```
src/
  app/
    (site)/                    public maths site (home, practice, topics/[slug])
    workspace/page.tsx         PIN screen
    workspace/chat/            AI workspace (server-gated)
    workspace/admin/           admin dashboard (layout gates on ADMIN session)
    api/
      auth/login|logout        PIN/code login → session cookie
      chat                     SSE streaming chat endpoint
      conversations[/id]       list / read / rename / delete (owner-scoped)
      memories[/id]            view / add / delete / forget all (owner-scoped)
      uploads[/id]             image upload, owner-only download, delete
      credits/history, me, providers
      admin/*                  stats, users, credits, codes, settings, activity (ADMIN only)
      cron/weekly-reset        bearer-protected maintenance endpoint
  lib/
    auth/        session.ts (DB sessions), credentials.ts (PIN/code verification, code issuance)
    security/    hash.ts (scrypt, HMAC), rate-limit.ts (Postgres counters), request.ts (CSRF, validation, errors)
    credits/     ledger.ts (atomic holds/settlement/admin ops), pricing.ts, schedule.ts
    ai/          types.ts, registry.ts, providers/{openai,gemini,anthropic,mock}.ts
    memory/      rules.ts (deterministic extractor), service.ts (store, retrieve, model extraction)
    uploads/     service.ts (sniff, re-encode, store outside web root)
    chat/        service.ts (context building, reservation, streaming, persistence)
    admin/       service.ts (user creation, listings, code lifecycle, statistics)
  middleware.ts  nonce-based CSP + cookie pre-check for private routes
prisma/          schema.prisma, migrations/, seed.ts
tests/           unit/, integration/ (real Postgres), e2e/ (Playwright)
```

### Database

Tables: `users`, `admin_accounts`, `access_codes`, `sessions`, `credit_balances`, `credit_transactions`, `weekly_allocations`, `conversations`, `messages`, `memories`, `uploaded_files`, `usage_logs`, `audit_logs`, `rate_limit_buckets`, `app_settings`. All user data cascades from `users.id`, and every query on user data filters by the session's `userId`. Extra constraints added in the migration SQL:

- `CHECK` that balances and allowances are never negative (enforced by Postgres even if application code had a bug),
- `CHECK` that session kind matches its credential (admin ↔ admin account, user ↔ access code),
- a GIN full-text index on memory content.

Admins also get a `users` row (`kind = ADMIN`) so conversations and memories work the same way for them. They are excluded from member statistics and have no credit balance.

### AI providers

`lib/ai/providers/*` wrap the official SDKs (`openai` chat completions, `@anthropic-ai/sdk` messages, `@google/genai` generateContentStream) behind one streaming interface. Images go as `image_url` data URLs, base64 `image` blocks and `inlineData` respectively, and real token usage is read from each stream. Model IDs are set with `OPENAI_MODEL`, `GEMINI_MODEL` and `ANTHROPIC_MODEL`. Keys are read only on the server; no key or privileged flag reaches the browser.

### Credit system

- Each member has a **weekly bucket** (refilled to the allowance at every reset; unused weekly credits expire) and an **extra bucket** (initial grant and admin top-ups; never expires). Spending draws from the weekly bucket first.
- Every request runs **reserve → stream → settle**:
  1. *Reserve*: in a transaction with `SELECT … FOR UPDATE` on the balance row, apply any due weekly reset, compute the worst-case cost (estimated input + max output tokens + images) and deduct it. If the user can't afford the full answer, the output-token limit is lowered to what they can afford. If even a short answer is unaffordable, the request is refused with **402** and the user sees "You've run out of credits".
  2. *Stream* the answer.
  3. *Settle*: with the real token usage, refund the unused part of the hold, write a `USAGE` ledger row linked to a `usage_logs` row, and update `totalUsed`. Failed requests are refunded in full; requests the user stops mid-stream pay only for what was generated.
- Many tabs, refreshes or direct API calls can't overspend, because reservations are serialised by the row lock and the database rejects negative balances. Tested with 25 parallel reservations against a balance of 10: exactly 10 succeed.
- **Weekly reset**: the day and hour (UTC) are configurable. Resets are applied lazily on the user's next request and in bulk by `/api/cron/weekly-reset` (or `npm run cron:weekly-reset`). Each period is recorded in `weekly_allocations`.
- **Pricing** is configured per provider in **Admin → Settings**: per request, per 1K input tokens, per 1K output tokens and per image, rounded up with a minimum of 1. Admin requests are logged but never charged.

### Memory system

1. **Rule-based extractor** (`memory/rules.ts`). It runs on every user message, is free and works without any API key. It recognises clear first-person statements (name, age, occupation, location, language, what they're learning, projects, preferences, "remember that …") and skips questions, hypotheticals and anything that looks like a secret.
2. **Model-assisted extractor** (`memory/service.ts`). For messages that look personal, a configured model (`MEMORY_PROVIDER`, otherwise the first available) gets the exchange plus existing memories and returns structured JSON (`category`, `content`, `importance`, `slot`, `forget`). The output is validated with zod and filtered for sensitive data. It runs after the response is sent (`after()`) and is not charged to the user.
3. **Storage**: structured rows (`IDENTITY | PREFERENCE | PROJECT | GOAL | FACT`, importance 1–5). Single-valued facts use a *slot*, so "call me Alexander" replaces "name is Alex" instead of duplicating it. Each user has a cap of 300 memories; the least important are dropped first.
4. **Retrieval**: before every model call, memories are scored by PostgreSQL full-text relevance to the message, plus importance, plus a core-identity boost and recency. The top N (configurable) go into the system prompt.
5. Users can view, add, delete or wipe their memories from the **Memory** panel. Memories are strictly per user.

### Images

Images can be uploaded with the file picker (on phones this offers camera or gallery), drag and drop, or paste, and are previewed before sending. On the server, each file is:

- size-checked (`MAX_UPLOAD_MB`),
- identified by **magic bytes** (PNG, JPEG, WebP or GIF),
- **re-encoded with sharp**, which strips EXIF/GPS data and neutralises polyglot files, and downscaled to 2048 px,
- stored outside the web root with a random name and `0600` permissions.

Files are served only to their owner, with `nosniff` and a sandbox CSP. Each user has a 500 MB quota, and unattached uploads are pruned after 24 h by the cron job.

---

## Security summary

| Concern | Implementation |
|---|---|
| Credential storage | Admin PIN and access codes are **scrypt**-hashed (N=2¹⁵, random salt). Codes also have an HMAC-SHA256 lookup hash keyed with `AUTH_SECRET`. Plain codes are shown once and never stored. |
| Sessions | 256-bit random token in an `HttpOnly`, `Secure` (production), `SameSite=Strict`, `__Host-` cookie. Only the token's SHA-256 is stored. Admin sessions: 8 h absolute, 1 h idle. User sessions: 30 days absolute, 7 days idle. |
| Revocation | Every request re-checks user status, code status and expiry, so disabling or revoking a code or suspending a user takes effect immediately (their sessions are also revoked). |
| Authorisation | Admin pages are gated in the server layout and admin APIs by `requireAdmin`. Ownership is checked on every conversation, memory and file query. |
| Brute force | Login is rate-limited per IP (10 per 15 min, 40 per day) with counters in Postgres. Failed attempts go to the audit log. Chat and uploads are rate-limited per user. |
| CSRF | `SameSite=Strict` cookies, plus an Origin/Referer check on every state-changing API. |
| XSS | React escaping, Markdown rendered **without raw HTML**, links restricted to http/https/mailto, a strict nonce-based CSP with `strict-dynamic`, and `frame-ancestors 'none'`. |
| SQL injection | Prisma's parameterised queries. The few raw queries use tagged templates (bound parameters), and full-text terms are reduced to `[a-z0-9]`. |
| Input validation | zod schemas on every API body and query, plus body-size limits. |
| Secrets | API keys only in server environment variables; nothing privileged is sent to the client. |
| Headers | HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP, and `noindex` / `no-store` on `/workspace`. |
| Backdoors | None. The secret number only navigates to the PIN page. |

---

## Testing

```bash
npm test             # unit + integration (needs a Postgres test DB, configured in .env.test)
npm run test:e2e     # Playwright browser flow against a running dev server (see below)
npm run lint         # TypeScript type-check
```

- **Unit**: pricing and reservation maths, reset schedule, memory rules, hashing, image sniffing.
- **Integration** (real PostgreSQL): authentication (admin, member, disabled, revoked, expired), no plain-text credentials, the concurrent double-spend test, settlement and refunds, lazy weekly reset, all admin credit operations, the DB-level negative-balance guard, memory isolation, relevance ranking and slot replacement.
- **Provider contract tests**: each official SDK runs against a local fake vendor API to check the request format (system prompt, image parts, token limit) and the parsing of streamed text and usage.
- **E2E** (20 steps): the public site has no AI branding, exercise feedback, the hidden 7 opens the PIN screen, a wrong PIN shows an error, admin login, user creation and code reveal, the users table, member login, model availability, streaming chat with credit deduction, memory carried into a new conversation, the memory panel, image upload and analysis, regenerate, persistence across reloads, the 403/401 checks and CSRF rejection, parallel direct-API calls stopping at 402 with no negative balance, the mobile layout, and disabling a code signing the user out immediately.

The E2E run needs the dev-only **Mock (dev)** provider (`ENABLE_MOCK_PROVIDER=true`, ignored when `NODE_ENV=production`). It is clearly labelled and exists so the credit, memory and upload pipelines can be tested without paid API keys:

```bash
# terminal 1 (disposable DB!)
DATABASE_URL=… AUTH_SECRET=… ENABLE_MOCK_PROVIDER=true APP_ORIGIN=http://localhost:3100 npx next dev -p 3100
# terminal 2
E2E_BASE_URL=http://localhost:3100 E2E_ADMIN_PIN=<pin> npm run test:e2e
```

See [DEPLOYMENT.md](./DEPLOYMENT.md) for production.
