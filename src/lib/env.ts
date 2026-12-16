import "server-only";

function str(name: string, fallback = ""): string {
  const v = process.env[name];
  return v === undefined || v === "" ? fallback : v;
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable ${name}`);
  return v;
}

export const env = {
  get isProd() {
    return process.env.NODE_ENV === "production";
  },
  get appOrigin() {
    // On Render, RENDER_EXTERNAL_URL is set automatically to the site's public URL.
    return str("APP_ORIGIN", str("RENDER_EXTERNAL_URL", "http://localhost:3000")).replace(/\/$/, "");
  },
  get authSecret() {
    const s = required("AUTH_SECRET");
    if (s.length < 32) throw new Error("AUTH_SECRET must be at least 32 characters");
    return s;
  },
  openai: {
    get apiKey() { return str("OPENAI_API_KEY"); },
    get model() { return str("OPENAI_MODEL", "gpt-4o"); },
  },
  gemini: {
    get apiKey() { return str("GEMINI_API_KEY"); },
    get model() { return str("GEMINI_MODEL", "gemini-2.5-flash"); },
  },
  anthropic: {
    get apiKey() { return str("ANTHROPIC_API_KEY"); },
    get model() { return str("ANTHROPIC_MODEL", "claude-sonnet-5-5"); },
  },
  get memoryProvider() { return str("MEMORY_PROVIDER").toLowerCase(); },
  /** Empty → images are stored in the database. */
  get uploadDir() { return str("UPLOAD_DIR"); },
  get maxUploadBytes() {
    const mb = Number(str("MAX_UPLOAD_MB", "8"));
    return Math.max(1, Math.min(25, Number.isFinite(mb) ? mb : 8)) * 1024 * 1024;
  },
  get cronSecret() { return str("CRON_SECRET"); },
  get mockProviderEnabled() {
    return process.env.NODE_ENV !== "production" && str("ENABLE_MOCK_PROVIDER") === "true";
  },
};
